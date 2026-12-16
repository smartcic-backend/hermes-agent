import fs from 'node:fs';
import { request, type APIRequestContext } from '@playwright/test';

/**
 * 直接打列表查詢 API（後端測試用，不開瀏覽器）。
 *
 * 認證：這套系統的 API 不只看 cookie，要帶 `authorization: Basic <JWT>` 和 `x-csrftoken`，
 * 兩個值都存在瀏覽器 localStorage（access_token、csrftoken）。tests/specs/auth.setup.ts
 * 存下的登入狀態檔本來就包含 localStorage，這裡直接從那個檔拿，不另外登入。
 * 回應格式：{ page: { size, totalPages, totalResources }, results: [...] }（2026-10-02 實測）。
 */
export class NotListShapeError extends Error {
  constructor(api: string, body: unknown) {
    const keys = body && typeof body === 'object' ? Object.keys(body).slice(0, 6).join(', ') : typeof body;
    super(`${api} 的回應不是 { page, results } 列表格式（實際：${Array.isArray(body) ? '陣列' : keys}）`);
  }
}

export class ListApi {
  private constructor(
    private ctx: APIRequestContext,
    private listApi: string,
    private statusParam?: string,
    private post?: { body: Record<string, unknown> },
  ) {}

  /**
   * listBody 有給＝POST 查詢頁（agg-query）：query 的 params 是「條件樣板 → 值」（例如 { "ip = '%{v}'": "10.0.0.1" }），
   * 會接在 listBody.filter_syntax 後面用 and 串起來送出；page／size 仍放網址參數（跟前端一樣）。
   */
  static async create(opts: { baseURL: string; storageStatePath: string; listApi: string; statusParam?: string; listBody?: Record<string, unknown> }) {
    const state = JSON.parse(fs.readFileSync(opts.storageStatePath, 'utf8'));
    const origin = new URL(opts.baseURL).origin;
    const ls: { name: string; value: string }[] = state.origins?.find((o: any) => o.origin === origin)?.localStorage ?? [];
    const get = (k: string) => ls.find((x) => x.name === k)?.value;
    const token = get('access_token');
    const csrf = get('csrftoken');
    if (!token || !csrf) throw new Error(`登入狀態檔 ${opts.storageStatePath} 裡找不到 access_token / csrftoken，請先跑 agents-setup`);
    const ctx = await request.newContext({
      baseURL: origin,
      extraHTTPHeaders: { authorization: token.startsWith('Basic ') ? token : `Basic ${token}`, 'x-csrftoken': csrf },
    });
    return new ListApi(ctx, opts.listApi, opts.statusParam, opts.listBody ? { body: opts.listBody } : undefined);
  }

  /**
   * 同一支 API、同一個登入，換一份 POST 請求內容（明細視窗的查詢：metadata「明細查詢」，資產CPE查詢 換 search_source、加 softwarematch_id 條件）。
   * 不用另外 dispose：跟原本的共用連線
   */
  withBody(body: Record<string, unknown>) {
    return new ListApi(this.ctx, this.listApi, undefined, { body });
  }

  /** 查一頁。size 傳 null＝不指定每頁筆數（注意：有些 API 不帶 size 會整張表回傳） */
  async query(params: Record<string, string>, page = 1, size: number | null = 1000) {
    const paging: Record<string, string> = { page: String(page) };
    if (size !== null) paging.size = String(size);
    // IPAM 有限流：429 時照回應說的秒數等（同 seed_ipam.mjs），最多 4 次（11-20 篩選畫面版 3 平行，IPAM 5 支 429）
    for (let attempt = 0; ; attempt++) {
      const r = await this.send(params, paging);
      if (r.status() === 429 && attempt < 4) {
        const wait = Number((await r.text()).match(/available in (\d+) seconds/)?.[1] ?? 30);
        await new Promise((res) => setTimeout(res, (Math.min(wait, 90) + 2) * 1000));
        continue;
      }
      return this.parse(r);
    }
  }

  private async send(params: Record<string, string>, paging: Record<string, string>) {
    if (this.post) {
      // 值裡有單引號會把條件字串弄壞（前端也沒有跳脫），呼叫端要避開這種值
      if (Object.values(params).some((v) => v.includes("'"))) throw new Error(`條件值不能含單引號：${JSON.stringify(params)}`);
      const base = String(this.post.body.filter_syntax || '');
      const clauses = Object.entries(params).map(([tpl, v]) => tpl.replace('{v}', v));
      const filter_syntax = [base, ...clauses].filter(Boolean).join(' and ');
      return this.ctx.post(this.listApi, { params: paging, data: { ...this.post.body, filter_syntax }, timeout: 180_000 });
    }
    return this.ctx.get(this.listApi, { params: { ...params, ...paging }, timeout: 180_000 });
  }

  private async parse(r: Awaited<ReturnType<ListApi['send']>>) {
    if (!r.ok()) throw new Error(`${this.listApi} 回 ${r.status()}：${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    // 有些 API（例如 nt-ip-status-tree 的樹狀結構）不是列表格式，這套檢查不適用
    if (!j || !Array.isArray(j.results) || typeof j.page?.totalResources !== 'number') throw new NotListShapeError(this.listApi, j);
    return j as { page: { size: number; totalPages: number; totalResources: number }; results: Record<string, unknown>[] };
  }

  /**
   * 只要筆數、不要資料：size=1 讓伺服器只回 1 筆，但 totalResources 仍是「符合條件的全部筆數」。
   * 資料再多都只要一個很小的請求——大表不能 fetchAll（會拖垮系統）時，用筆數之間的關係來驗。
   */
  async count(params: Record<string, string>) {
    return (await this.query(params, 1, 1)).page.totalResources;
  }

  /** 把所有分頁都抓回來；同時回傳伺服器宣稱的總筆數，用來檢查跟實際筆數一致 */
  async fetchAll(params: Record<string, string>) {
    const first = await this.query(params, 1);
    const rows = [...first.results];
    for (let p = 2; p <= first.page.totalPages; p++) rows.push(...(await this.query(params, p)).results);
    return { rows, total: first.page.totalResources };
  }

  async dispose() {
    await this.ctx.dispose();
  }
}
