import type { Locator, Page, Response } from '@playwright/test';
import { 對不上, 讀視窗現場, 讀頁面現場 } from './對不上';
import { 名稱樣式 } from './同名';
import { 記叫法混用, 讀範圍文字 } from './叫法檢查';

/**
 * 「列表型頁面」共用的 Page Object 邏輯（分頁籤＋進階篩選＋表格＋列操作＋彈窗）。
 *
 * 分工：容易出錯的邏輯（等待、讀表格、篩選）只在這裡手寫一次、驗證一次；
 * 每一頁的差異（網址、API、分頁對應、欄位、列操作）由 scripts/pom-gen/gen_pom.mjs 產生成設定，
 * 放在 pom/pages/<頁名>.ts。這裡不放任何 expect——斷言只寫在測試裡。
 *
 * 2026-10-02 在 IP配發申請 頁實際觀察到、這裡依此實作的行為：
 *   - 每個分頁的區塊 id 是 `pane-<API 狀態值>`（例如 #pane-approve），用它鎖定「目前分頁」。
 *   - 表頭與資料是兩張分開的 <table>（.el-table__header-wrapper / .el-table__body-wrapper），
 *     用「找列再找格」的 role 寫法會抓到表頭那張，所以讀表格一律分開讀表頭與資料列。
 *   - 文字欄位：按「確認」才送查詢。
 *   - 下拉欄位：一選選項就立刻送查詢並出現篩選標籤，「確認」只是關閉面板、不會再查一次。
 *     兩者的等待點不同，寫錯會等一個永遠不會來的請求。
 *   - 關閉篩選標籤（「關閉此標籤」）會重新查詢。
 */

export type ListPageConfig = {
  /** 相對路徑（hash 路由），baseURL 由 .env 的 TEST_BASE_URL 決定 */
  path: string;
  /** 列表查詢 API 的路徑片段，用來等「資料真的回來了」 */
  listApi: string;
  /** 列表查詢的 HTTP 方法；POST＝agg-query 這類，篩選條件在請求內容的 filter_syntax，參數名稱是條件樣板（ip = '%{v}'） */
  listMethod?: 'GET' | 'POST';
  /** 分頁籤切換時帶在查詢 API 上的狀態參數名稱（例如 ApplyStatus） */
  statusParam?: string;
  /** 分頁籤文字 → 狀態值（同時也是 #pane-<值> 的 id 後綴）；第一個為預設分頁 */
  tabs?: Record<string, string>;
  /** 打開進階篩選面板的按鈕（純圖示按鈕，只能用結構定位） */
  filterOpener?: string;
  /** 文字篩選欄位（textbox 的名稱）→ 查詢 API 參數名稱；null 表示沒觀察到對應參數 */
  textFields?: Record<string, string | null>;
  /** 下拉篩選欄位（下拉框的提示字）→ 查詢 API 參數名稱 */
  selectFields?: Record<string, string | null>;
  /** 每個分頁籤底下，列操作名稱 → 按鈕裡圖示的 class */
  rowActions?: Record<string, Record<string, string>>;
  /** 頁面上方的文字按鈕（新增、匯入資料…），gen_pom 實測列出；按頁面按鈕() 用 */
  pageButtons?: string[];
  /**
   * 前端關鍵字搜尋框的提示字（W 類頁：一次載入全部、前端分頁篩選，搜尋不打 API）。
   * 〔實測 2026-10-06〕作業系統管理「請輸入關鍵字」、機房地點管理／Scan 類「關鍵字」，都在 .AdvanceFilter 裡。
   */
  keywordPlaceholder?: string;
  /**
   * 篩選面板的條件是前端自己過濾、不打 API（W 類頁的進階篩選）。true 時 篩選文字／篩選下拉 不等 API，
   * 改等「共 N 列」變化（最多 3 秒）。〔實測 2026-10-14〕IPAM行網 PGW管理：APN、啟用狀態篩選不打 API，等 API 等到 120 秒逾時。
   */
  frontendFilter?: boolean;
  /**
   * 列表上方的切換鈕（radio，不在篩選面板）：選項群組名（選項用「／」接）→ 列表 API 參數、每個選項送出的值。gen_pom 實測產生。
   * 〔11-12〕IPAM固網管理 › 變更歷程「網段配發／Pool管理」→ domain_type=public_ip_allocation／public_ip_pool
   */
  pageRadios?: Record<string, { param: string | null; values: Record<string, string | null> }>;
  /**
   * 列表上方的下拉（不在篩選面板）：名稱（剛開頁時顯示的字）→ 列表 API 參數、是頁面上方第幾個下拉（選了之後顯示的字會變，所以用順序定位）。
   * 〔11-12〕IPAM固網管理 › 變更歷程「全部操作類型」→ action_type
   */
  pageSelects?: Record<string, { param: string | null; index: number }>;
  /**
   * 視窗（新增／編輯表單、核可對話框）標題 → 探索走到時看到的欄位（role＋名稱）與按鈕。
   * 由 gen_pom.mjs 合併所有材料包產生（2026-11-03），給業務流程的畫面步驟用：填視窗／按視窗按鈕。
   */
  dialogs?: Record<string, {
    fields: { name: string; kind?: string; role?: string; ariaName?: string; required?: boolean; unlabeled?: boolean; tab?: string; inputs?: number }[];
    buttons: string[];
  }>;
};

const DATA_TIMEOUT = 120_000; // 這套系統某些查詢實測要 60 秒以上

// 名稱變比對樣式都走這裡：特殊字元跳脫，兩個版本的不同叫法（一級維運／負責人）都算對（./同名.ts）
const escapeRegExp = 名稱樣式;
/** 整段相同（叫法不同也算） */
const 整段 = (s: string) => new RegExp(`^\\s*${名稱樣式(s)}\\s*$`);
/** 含這一段（叫法不同也算） */
const 含 = (s: string) => new RegExp(名稱樣式(s));

export class ListPage {
  private currentTab?: string;
  /** 一打開就有的篩選標籤（例如個人IP資產查詢的「使用狀態：ALL」「一級維運：登入者」），不算使用者加的 */
  private 預設標籤: string[] = [];

  constructor(readonly page: Page, readonly cfg: ListPageConfig) {}

  // ───────── 頁面物件對不上（12-15）─────────
  // 容器（頁面、視窗）在、東西不在才算；容器沒出現可能只是慢，照一般錯誤（見 ./對不上.ts）

  /** 等 ms 內看得到回 true */
  protected 看得到(l: Locator, ms = 8_000): Promise<boolean> {
    return l.first().waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false);
  }

  /**
   * 兩個版本的叫法（一級維運／負責人）混在同一個視窗：記「叫法混用」標註，不讓測試失敗（./叫法檢查.ts）。
   * 視窗沒開著就不查（只是順手查，不等）
   */
  protected async 查視窗叫法(dlg: Locator, 標題: string) {
    if (await dlg.isVisible()) 記叫法混用(`「${標題.replace(/｜.*$/, '')}」視窗`, await 讀範圍文字(dlg));
  }

  /** 頁面上方對不上（分頁、按鈕、列操作）：頁面主體看得到才判定，否則丟 fallback */
  protected async 頁面對不上(item: string, what: '分頁' | '按鈕' | '列操作', fallback: string): Promise<never> {
    if (await this.看得到(this.page.locator('.mainContent'), 1_000)) await 對不上(this.page, { page: this.cfg.path, where: '頁面', item, what }, await 讀頁面現場(this.page));
    throw new Error(fallback);
  }

  /** 視窗對不上：where＝頁面物件裡的視窗標題；dlg 看得到才判定，否則丟 fallback */
  protected async 視窗對不上(dlg: Locator, where: string, item: string, what: '視窗' | '欄位' | '按鈕', fallback: string): Promise<never> {
    if (await this.看得到(dlg, 1_000)) await 對不上(this.page, { page: this.cfg.path, where, item, what }, await 讀視窗現場(dlg.last()));
    throw new Error(fallback);
  }

  /**
   * 篩選面板找不到這個欄位（12-16：篩選測試也邊跑邊修）：面板打開了、欄位不在＝對不上，開卡問改版還是缺陷；
   * 回答改版會重新實測這頁篩選、重產測試（scripts/pom-gen/pom_mismatch.mjs）。標籤、提示字、選取框提示字都算
   */
  protected async 篩選欄位要在(欄位: string) {
    const panel = this.篩選面板();
    const item = panel.locator('.el-form-item').filter({ hasText: 含(欄位) }).or(panel.getByPlaceholder(整段(欄位))).or(panel.getByRole('textbox', { name: 整段(欄位) }));
    if (await this.看得到(item, 3_000)) return;
    const live = await 讀視窗現場(panel);
    const 提示字 = await panel.locator('input[placeholder]').evaluateAll((xs) => xs.map((x) => x.getAttribute('placeholder') || '')).catch(() => [] as string[]);
    await 對不上(this.page, { page: this.cfg.path, where: '篩選', item: 欄位, what: '欄位' }, { ...live, fields: [...(live.fields || []), ...提示字.filter(Boolean).map((name) => ({ name, kind: 'text' }))] });
  }

  // ───────── 等待 ─────────

  /** 等列表查詢 API 回應；params 有給就要求那些查詢參數完全相符。一定要在觸發動作「之前」呼叫。 */
  protected waitForList(params?: Record<string, string>): Promise<Response> {
    // 沒有列表 API 的頁（前端篩選，例：系統設定 › 帳號管理、登入(出)紀錄）：篩選不會打列表 API，
    // 以前照等到 120 秒逾時（11-24 篩選畫面版 11 支）。改回傳「被 await 時才開始等」的 thenable：
    // 呼叫端是先呼叫、做完動作才 await，所以等的是動作之後網路安靜＋畫面重畫。拿到的是 null，不是 Response。
    if (!this.cfg.listApi) {
      const settle = () => this.page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {}).then(() => this.page.waitForTimeout(500)).then(() => null as unknown as Response);
      return { then: (ok: any, ng: any) => settle().then(ok, ng), catch: (ng: any) => settle().catch(ng), finally: (f: any) => settle().finally(f) } as unknown as Promise<Response>;
    }
    const method = this.cfg.listMethod || 'GET';
    // 等到回應之後再看狀態碼：4xx／5xx 直接報錯。以前只等「有回應」，API 回 500 時表格空著、
    // 表頭還在，讀表格的方法照樣成功，測試看不出後端壞了（2026-10-06）
    const checked = this.waitForListResponse(method, params).then((r) => {
      if (r.status() >= 400) throw new Error(`列表 API 回 ${r.status()}：${r.request().method()} ${new URL(r.url()).pathname}`);
      return r;
    });
    // 呼叫端是「先開始等、做完動作再 await」：動作還沒做完它就可能失敗，先掛一個空的 catch，
    // 免得被當成沒人處理的錯誤；呼叫端 await 時照樣拿到這個錯誤
    checked.catch(() => {});
    return checked;
  }

  private waitForListResponse(method: string, params?: Record<string, string>): Promise<Response> {
    return this.page.waitForResponse((r) => {
      if (r.request().method() !== method) return false;
      const u = new URL(r.url());
      if (!u.pathname.includes(this.cfg.listApi)) return false;
      if (!params) return true;
      if (method === 'POST') {
        // 條件在請求內容的 filter_syntax 裡：每個「樣板 → 值」換好後都要出現在條件字串中
        let fs = '';
        try {
          fs = String(r.request().postDataJSON()?.filter_syntax ?? '');
        } catch {}
        return Object.entries(params).every(([tpl, v]) => (tpl.includes('{v}') ? fs.includes(tpl.replace('{v}', v)) : u.searchParams.get(tpl) === v));
      }
      // 同一欄位換了比對方式也算：前端填完整 IP 會改送完全相同（ip=、ip__ip=），填其他字才送 ip__icontains
      // 〔實測 2026-10-27〕IP資產批次變更、資產盤點確認填 198.18.255.254，只認 ip__icontains 就等到 120 秒逾時
      return Object.entries(params).every(([k, v]) => {
        const base = k.replace(/__(icontains|contains|iexact|exact)$/, '');
        return [...u.searchParams].some(([key, val]) => val === v && (key === k || key === base || key.startsWith(base + '__')));
      });
    }, { timeout: DATA_TIMEOUT });
  }

  // ───────── 進入頁面、分頁籤 ─────────

  /**
   * 〔2026-11-03 業務流程 session 實測〕兩種開頁會等列表到逾時：
   * 1. 已經在同一頁再開：goto 同一個 hash 網址不會重新載入、列表 API 不會再打 → 改用 reload。
   * 2. 前一步剛 goto /assetsmanager/（waitUntil: commit，主程式還沒載完）就開功能頁：主程式啟動後把畫面導回使用者(主頁)
   *    → 先等前一頁載完；開完被導走（網址不再是這一頁）就再開一次。
   */
  async 開啟() {
    // IPAM 有限流：開頁的列表 API 回 429 就等 60 秒重開，最多 4 次（11-20 篩選畫面版：1 個 worker 等 3×30 秒仍 429）
    for (let i = 0; ; i++) {
      try { return await this.開啟一次(); } catch (e) {
        if (i >= 3 || !/回 429/.test(String(e))) throw e;
        await this.page.waitForTimeout(60_000);
      }
    }
  }

  private async 開啟一次() {
    await this.page.waitForLoadState('load', { timeout: 30_000 }).catch(() => {});
    const here = (u: string | URL) => String(u).includes(this.cfg.path);
    // 沒有列表 API 的頁（W 類：一次載入、前端篩選，例 機房地點管理、作業系統管理）等不到列表回應，
    // 改成導過去之後等表格畫出來（〔11-05 業務流程員〕F22 開機房地點管理等到 120 秒逾時）
    if (!this.cfg.listApi) {
      const table = this.page.locator('.mainContent .el-table__body-wrapper').first();
      for (let attempt = 1; attempt <= 2; attempt++) {
        if (here(this.page.url())) await this.page.reload();
        else await this.page.goto(this.cfg.path);
        // 跟下面一樣：主程式剛啟動會把畫面導回主頁，被導走就再開一次
        const away = this.page.waitForURL((u) => !here(u), { timeout: DATA_TIMEOUT, waitUntil: 'commit' }).then(() => 'away' as const, () => 'stay' as const);
        const r = await Promise.race([table.waitFor({ timeout: DATA_TIMEOUT }).then(() => 'table' as const), away]);
        if (r === 'table' && here(this.page.url())) break;
        if (attempt === 2) await table.waitFor({ timeout: DATA_TIMEOUT });
      }
      this.currentTab = this.cfg.tabs ? Object.keys(this.cfg.tabs)[0] : undefined;
      this.預設標籤 = await this.等標籤穩定();
      return;
    }
    for (let attempt = 1; ; attempt++) {
      const list = this.waitForList().then(() => 'list' as const);
      list.catch(() => {}); // 被導走重開時，這一次的等待不要變成未處理的錯誤
      if (here(this.page.url())) await this.page.reload();
      else await this.page.goto(this.cfg.path);
      const away = this.page.waitForURL((u) => !here(u), { timeout: DATA_TIMEOUT, waitUntil: 'commit' }).then(() => 'away' as const, () => 'stay' as const);
      const r = await Promise.race([list, away]);
      if (r === 'list') break;
      if (r === 'away' && attempt < 2) continue;
      await list; // 第二次還被導走，或一直沒導走也沒列表：照原本的逾時錯誤
      break;
    }
    this.currentTab = this.cfg.tabs ? Object.keys(this.cfg.tabs)[0] : undefined;
    this.預設標籤 = await this.等標籤穩定();
  }

  /**
   * 預設標籤是查詢回來之後才一個一個畫上去的，值也是後補的
   * 〔實測 2026-10-06〕個人IP資產查詢剛開時讀到「一級維運」，過一下才變成「一級維運：admin(danielhtlin)」。
   * 連續兩次讀到一樣（間隔 400ms）才算畫完，最多等 5 秒。
   */
  private async 等標籤穩定(): Promise<string[]> {
    let last = await this.讀取篩選標籤();
    for (let i = 0; i < 12; i++) {
      await this.page.waitForTimeout(400);
      const now = await this.讀取篩選標籤();
      if (now.join('|') === last.join('|') && now.every((t) => t.includes('：'))) return now;
      last = now;
    }
    return last;
  }

  /** 開啟時就有的篩選標籤（頁面預設條件） */
  讀取預設標籤(): string[] {
    return [...this.預設標籤];
  }

  /** 標籤的欄位名稱（「一級維運：admin(…)」→「一級維運」）；預設標籤用欄位名稱認，值可能後補或改寫 */
  static 標籤欄名(標籤: string): string {
    return 標籤.split('：')[0]!.trim();
  }

  async 切換分頁(名稱: string) {
    const value = this.cfg.tabs?.[名稱];
    const tab = this.page.getByRole('tab', { name: 名稱, exact: true });
    const live = await this.看得到(tab, value === undefined ? 1_000 : 8_000);
    // 頁面物件沒有、畫面也沒有＝測試寫錯；只有一邊有＝頁面物件跟畫面對不上
    if (value === undefined && !live) throw new Error(`這一頁沒有「${名稱}」分頁`);
    if (value === undefined || !live) await this.頁面對不上(名稱, '分頁', `這一頁沒有「${名稱}」分頁`);
    const done = this.waitForList(this.cfg.statusParam ? { [this.cfg.statusParam]: value } : undefined);
    await tab.click();
    const r = await done;
    this.currentTab = 名稱;
    // 〔實測 2026-11-25〕IP配發申請切到「已抽單」：API 回 68 筆，馬上讀畫面還是上一個頁籤的 6 筆，
    // 測試拿 6 當「篩選前」、移除篩選後讀到 68 判「沒恢復」。跟移除篩選一樣等畫面跟上
    await this.等總筆數跟上(r);
  }

  /** 目前分頁的內容區塊；沒有分頁籤的頁面就是整頁 */
  目前區塊(): Locator {
    if (this.cfg.tabs && this.currentTab) return this.page.locator(`#pane-${this.cfg.tabs[this.currentTab]}`);
    return this.page.locator('body');
  }

  // ───────── 進階篩選 ─────────

  protected 篩選面板(): Locator {
    return this.page.getByRole('tooltip').filter({ has: this.page.getByRole('button', { name: '確認', exact: true }) });
  }

  async 打開篩選() {
    if (!this.cfg.filterOpener) throw new Error('這一頁沒有進階篩選');
    if (await this.篩選面板().isVisible()) return;
    // 產頁面物件時只對到一顆、執行時對到兩顆（11-04 IP回收 已退回分頁多一顆 is-plain 的按鈕，strict mode 失敗）：
    // 跟 gen_pom 一樣，多顆時改用 el-tooltip__trigger 那顆（其他頁的篩選鈕都是它）
    let opener = this.page.locator(this.cfg.filterOpener);
    if ((await opener.count()) > 1 && !this.cfg.filterOpener.includes('el-tooltip__trigger')) opener = this.page.locator(`${this.cfg.filterOpener}.el-tooltip__trigger`);
    await opener.click();
    await this.篩選面板().waitFor();
    // 篩選面板、預設篩選標籤、表頭算同一個範圍（12-22 個人IP資產查詢：提示字「請選擇二級維運」、標籤「第二負責人：…」）
    記叫法混用('列表與篩選', [...(await 讀範圍文字(this.篩選面板())), ...(await this.讀取篩選標籤()), ...(await this.讀取表頭())]);
  }

  /** 文字欄位：填值 → 按確認 → 等查詢回來 */
  async 篩選文字(欄位: string, 值: string) {
    if (!this.cfg.textFields || !(欄位 in this.cfg.textFields)) throw new Error(`「${欄位}」不是文字篩選欄位`);
    await this.打開篩選();
    await this.篩選欄位要在(欄位);
    // 標籤沒綁到輸入框時（弱點描述管理「弱點中文名稱：」，11-20），用名稱找不到：改找含這個欄位名的表單列裡的輸入框
    const byName = this.篩選面板().getByRole('textbox', { name: 整段(欄位) });
    // 標籤全文比對（「名稱」不能對到「弱點中文名稱」，11-20 Critic）
    const exact = new RegExp(`^\\s*${名稱樣式(欄位)}\\s*[：:]?\\s*$`);
    const box = (await byName.count()) ? byName : this.篩選面板().locator('.el-form-item').filter({ has: this.page.locator('.el-form-item__label', { hasText: exact }) }).locator('input').first();
    await box.fill(值);
    const param = this.cfg.textFields[欄位];
    // 沒有列表 API 的頁也是前端篩選（帳號管理沒標 frontendFilter）：只等網路安靜 0.6 秒，
    // 〔實測 2026-11-25〕477 筆篩成 0 筆時「共 N 列」還沒重畫，讀到 477
    if (this.cfg.frontendFilter || !this.cfg.listApi) {
      const before = await this.讀取總筆數().catch(() => NaN);
      await this.篩選面板().getByRole('button', { name: '確認', exact: true }).click();
      await this.等總筆數變化(before);
      return;
    }
    const done = this.waitForList(param ? { [param]: 值 } : undefined);
    await this.篩選面板().getByRole('button', { name: '確認', exact: true }).click();
    // 〔實測 2026-11-25〕IP回收許可篩不存在的值：API 回 0 筆，馬上讀畫面還是 1 筆
    await this.等總筆數跟上(await done);
  }

  /** 前端篩選沒有請求可等：等「共 N 列」跟 before 不同；值剛好全部都符合時不會變，最多等 3 秒 */
  /**
   * 列表 API 回來了，畫面上的「共 N 列」還要再等 Vue 重畫。
   * 〔實測 2026-10-28〕IP配發申請移除篩選：API 回 6851 筆，馬上讀畫面還是篩選後的 11 筆，測試判「筆數沒恢復」。
   * 回應裡有總數（GET 列表的 page.totalResources）就等畫面變成那個數，最多 5 秒；讀不到總數就不等。
   */
  private async 等總筆數跟上(r: Response) {
    const total = r ? (await r.json().catch(() => null))?.page?.totalResources : undefined; // 前端篩選頁 r 是 null
    if (typeof total !== 'number') return;
    for (let i = 0; i < 20; i++) {
      if ((await this.讀取總筆數().catch(() => NaN)) === total) return;
      await this.page.waitForTimeout(250);
    }
  }

  private async 等總筆數變化(before: number) {
    for (let i = 0; i < 12; i++) {
      await this.page.waitForTimeout(250);
      if ((await this.讀取總筆數().catch(() => before)) !== before) return;
    }
  }

  /**
   * 下拉欄位：選項一點下去就會查詢，所以等待要在點選項之前開始；之後按確認只為了關閉面板。
   * 下拉框沒有可存取名稱，只能用提示字（＝欄位名稱）找；已經選過值時提示字會被蓋掉，
   * 所以先把同欄位的舊篩選標籤移除。選項文字格式是「帳號(中文名)」，這裡用帳號開頭比對。
   */
  async 篩選下拉(欄位: string, 帳號或選項: string) {
    if (!this.cfg.selectFields || !(欄位 in this.cfg.selectFields)) throw new Error(`「${欄位}」不是下拉篩選欄位`);
    // 預設標籤（關了不會重查）不動
    const 預設 = new Set(this.預設標籤.map(ListPage.標籤欄名));
    const 舊 = (await this.篩選標籤(欄位).allInnerTexts()).map((t) => t.trim());
    if (舊.some((t) => !預設.has(ListPage.標籤欄名(t)))) await this.移除篩選標籤(欄位);
    await this.打開篩選();
    await this.篩選欄位要在(欄位);
    await this.篩選面板().locator('.el-form-item').filter({ hasText: 含(欄位) }).locator('.el-select').click();
    const option = this.page.getByRole('option', { name: new RegExp(`^${escapeRegExp(帳號或選項)}(\\(|$)`) });
    const param = this.cfg.selectFields[欄位];
    if (this.cfg.frontendFilter || !this.cfg.listApi) {
      const before = await this.讀取總筆數().catch(() => NaN);
      await option.click();
      await this.等總筆數變化(before);
    } else {
      const done = this.waitForList(param ? { [param]: 帳號或選項 } : undefined);
      await option.click();
      await this.等總筆數跟上(await done);
    }
    await this.按篩選確認();
    await this.篩選面板().waitFor({ state: 'hidden' });
  }

  /**
   * 篩選面板還開著才按確認：有的頁點了選項面板就自己關了（IPAM固定網路配發 TWNIC Pool，11-20）；看得到的瞬間可能正在淡出，最多點 3 秒。
   * 複選下拉選完選單不會收，蓋住確認鈕（12-16 資產CPE查詢 CVSS風險等級，等面板關閉等到逾時）：先收選單
   */
  private async 按篩選確認() {
    if (await this.page.getByRole('option').filter({ visible: true }).count()) await this.篩選面板().locator('.el-form-item__label, .el-form-item').first().click({ position: { x: 2, y: 2 } }).catch(() => {});
    const ok = this.篩選面板().getByRole('button', { name: '確認', exact: true });
    if (await ok.isVisible()) await ok.click({ timeout: 3000 }).catch(() => {});
  }

  /**
   * 日期欄位（篩選面板裡的 el-date-editor）：起、訖給「YYYY-MM-DD」。回傳最後送出的那個列表請求網址（前端篩選頁回 null）。
   * 範圍型態（daterange／datetimerange）照人的操作：打開日曆、在左邊月曆點起日、再點訖日（跨月用「上個月／下個月」翻），
   * 按篩選面板的「確認」收起日曆，再等查詢。〔11-27 改〕以前是外框兩格打字＋Enter：打第一格就先送一次只有起日的查詢、
   * 單日範圍的訖日也沒被當成當天結束，造成兩個假缺陷（登入(出)紀錄同一天 0 筆、協辨單管理一天變整個月），使用者在日曆上點都正常。
   * 〔實測 11-27〕點完兩天不會送查詢，日曆收起來才送；datetimerange 外框是「起 00:00:00 至 訖 23:59:59」；
   * 協辨單管理會連送兩個（__gte、__gte＋__lte），所以等「1.5 秒內沒有新請求」後最後送出的那個回來。
   * 單日／月份型態沒實測過日曆點法，維持打字＋Enter（格式照日曆面板的 format 屬性）。週、年、多選日期直接丟錯，不猜。
   */
  async 篩選日期(欄位: string, 起: string, 訖: string): Promise<string | null> {
    await this.打開篩選();
    const item = this.日期欄(欄位);
    const editor = item.locator('.el-date-editor').first();
    const cls = (await editor.getAttribute('class')) || '';
    const type = /el-date-editor--(\w+)/.exec(cls)?.[1] ?? '';
    if (!/^(date|datetime|daterange|datetimerange|month|monthrange)$/.test(type)) throw new Error(`「${欄位}」的日期型態「${type || cls}」沒有實測過，不支援`);
    const ymd = (x: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x); if (!m) throw new Error(`日期要給 YYYY-MM-DD：「${x}」`); return m.slice(1).map(Number) as [number, number, number]; };
    const front = this.cfg.frontendFilter || !this.cfg.listApi;
    const before = front ? await this.讀取總筆數().catch(() => NaN) : NaN;
    // 按篩選面板的「確認」把日曆和面板收起來（〔實測 11-27〕範圍型態點完兩天不會送查詢，日曆收起來才送）。
    // 日曆還開著時日曆本身也是 tooltip，篩選面板() 會對到兩個（strict 錯）：直接找看得到的「確認」；
    // 日曆正在收起時點「確認」會被吃掉（11-26 操作紀錄面板一直開著到逾時）：點完等 3 秒沒關就再點，最多 4 次
    const 關面板 = async () => {
      const ok = this.page.getByRole('button', { name: '確認', exact: true }).filter({ visible: true }).first();
      const panelOpen = this.page.getByRole('tooltip').filter({ visible: true }).filter({ has: this.page.getByRole('button', { name: '確認', exact: true }) });
      for (let i = 0; i < 4 && (await panelOpen.count()); i++) {
        if (await ok.isVisible()) await ok.click({ timeout: 3000 }).catch(() => {});
        await panelOpen.first().waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
      }
      await panelOpen.first().waitFor({ state: 'hidden', timeout: 5000 });
    };
    let url: string | null = null;
    if (type === 'daterange' || type === 'datetimerange') {
      const [y1, m1, d1] = ymd(起), [y2, m2, d2] = ymd(訖);
      // 點起日、訖日時前端可能各送一次查詢（協辨單管理：先 __gte、再 __gte＋__lte），每頁參數長相也不同（單底線、只有一個…）：
      // 記下點選期間送出的列表請求，點完等到「最後送出的那個」回來、而且 1.5 秒內沒有新請求，用它
      const method = this.cfg.listMethod || 'GET';
      const sent: import('@playwright/test').Request[] = [];
      const onReq = (r: import('@playwright/test').Request) => { if (!front && r.method() === method && new URL(r.url()).pathname.includes(this.cfg.listApi!)) sent.push(r); };
      this.page.on('request', onReq);
      const got: Response[] = [];
      const onRes = (r: Response) => { if (!front && r.request().method() === method && new URL(r.url()).pathname.includes(this.cfg.listApi!)) got.push(r); };
      this.page.on('response', onRes);
      await editor.click();
      const panel = this.page.locator('.el-picker-panel.el-date-range-picker').filter({ visible: true }).first();
      const left = panel.locator('.el-date-range-picker__content.is-left');
      const pick = async (y: number, m: number, d: number) => {
        for (let k = 0; k < 240; k++) {
          const lab = (await left.locator('.el-date-range-picker__header').innerText()).replace(/\s/g, '');
          const mm = /(\d{4})年(\d{1,2})月/.exec(lab);
          if (!mm) throw new Error(`「${欄位}」日曆讀不到年月：「${lab}」`);
          const cur = +mm[1]! * 12 + +mm[2]!, want = y * 12 + m;
          if (cur === want) break;
          // 左邊月曆的「下個月」可能停用（右邊月曆不能超過現在）或根本沒有（兩個月曆連動時只有右邊有）：改點右邊的
          const btn = cur > want ? left.getByRole('button', { name: '上個月' }) : left.getByRole('button', { name: '下個月' });
          if (cur < want && (!(await btn.count()) || await btn.isDisabled())) await panel.locator('.el-date-range-picker__content.is-right').getByRole('button', { name: '下個月' }).click();
          else await btn.click({ timeout: 5000 });
        }
        await left.locator('td.available:not(.prev-month):not(.next-month)').filter({ hasText: new RegExp(`^\\s*${d}\\s*$`) }).first().click();
      };
      await pick(y1, m1, d1);
      await pick(y2, m2, d2);
      try {
        await 關面板();
        if (!front) {
          const t0 = Date.now();
          while (!sent.length && Date.now() - t0 < 25_000) await this.page.waitForTimeout(250);
          if (!sent.length) throw new Error(`「${欄位}」選完 ${起}～${訖} 25 秒沒有送出列表查詢`);
          let n = 0;
          while (n !== sent.length) { n = sent.length; await this.page.waitForTimeout(1500); }
          const last = sent[sent.length - 1]!;
          // 用路徑＋查詢字串對回應（fixtures 在網路層改寫請求，request.response() 可能拿到 null）；POST 再比請求內容
          const key = (x: { url(): string }) => { const u = new URL(x.url()); return u.pathname + u.search; };
          const same = (x: Response) => key(x) === key(last) && (method !== 'POST' || x.request().postData() === last.postData());
          const t1 = Date.now();
          let r: Response | undefined;
          while (!(r = [...got].reverse().find(same)) && Date.now() - t1 < DATA_TIMEOUT) await this.page.waitForTimeout(250);
          if (!r) throw new Error(`「${欄位}」列表查詢 ${DATA_TIMEOUT / 1000} 秒沒有回應：${key(last)}`);
          if (r.status() >= 400) throw new Error(`列表 API 回 ${r.status()}：${r.request().method()} ${new URL(r.url()).pathname}`);
          url = r.url();
          await this.等總筆數跟上(r);
        }
      } finally { this.page.off('request', onReq); this.page.off('response', onRes); }
    } else {
      const fmt0 = await item.locator('.el-picker-panel').first().getAttribute('format').catch(() => null);
      const fmt = fmt0 || (type.startsWith('datetime') ? 'YYYY-MM-DD HH:mm:ss' : type.startsWith('month') ? 'YYYY-MM' : 'YYYY-MM-DD');
      const [y, m, d] = ymd(起);
      const pad = (n: number) => String(n).padStart(2, '0');
      const val = fmt.replace('YYYY', String(y)).replace('MM', pad(m)).replace('DD', pad(d)).replace('HH', '00').replace('mm', '00').replace('ss', '00');
      const done = front ? null : this.waitForList();
      const input = editor.locator('input').first();
      await input.fill(val);
      await input.press('Enter');
      if (done) { const r = await done; url = r.url(); await this.等總筆數跟上(r); }
    }
    if (front) for (let i = 0; i < 12; i++) { await this.page.waitForTimeout(250); if ((await this.讀取總筆數().catch(() => before)) !== before) break; }
    await 關面板();
    return url;
  }

  /**
   * 階層下拉（篩選面板裡的 el-cascader，例：標籤「非DCN使用 › 主機內部使用」）：路徑一層一層點開，最後一層勾起來。
   * 〔實測 2026-11-26〕IP資產指派/回收、個人IP資產查詢 的「請輸入標籤」：兩層、可複選，每個節點前面有勾選框；
   * 點節點文字會被勾選框擋住（intercepts pointer events），展開要點節點右側；有子層的節點 aria-haspopup="true"。
   * 勾最後一層就立刻送查詢（agg-query 請求內容 tags_in: ["非DCN使用/主機內部使用"]，完整路徑），出現篩選標籤「標籤：非DCN使用/主機內部使用」。
   * 欄位＝cascader 的提示字或 label。回傳列表回應（前端篩選頁回 null）。
   */
  async 篩選階層(欄位: string, 路徑: string[]): Promise<Response | null> {
    if (!路徑.length) throw new Error('路徑至少要一層');
    await this.打開篩選();
    const exact = new RegExp(`^\\s*${escapeRegExp(欄位)}\\s*[：:]?\\s*$`);
    const cas = this.篩選面板().locator('.el-cascader').filter({ has: this.page.locator(`input[placeholder="${欄位.replace(/"/g, '\\"')}"]`) })
      .or(this.篩選面板().locator('.el-form-item').filter({ has: this.page.locator('.el-form-item__label', { hasText: exact }) }).locator('.el-cascader')).first();
    await cas.click();
    const menus = this.page.locator('.el-cascader-menu').filter({ visible: true });
    const node = (level: number, name: string) => menus.nth(level).locator('.el-cascader-node').filter({ has: this.page.locator('.el-cascader-node__label', { hasText: new RegExp(`^\\s*${escapeRegExp(name)}\\s*$`) }) }).first();
    for (let i = 0; i < 路徑.length - 1; i++) {
      const n = node(i, 路徑[i]!);
      await n.waitFor();
      if ((await n.getAttribute('aria-haspopup')) !== 'true') throw new Error(`「${路徑.slice(0, i + 1).join('/')}」沒有下一層`);
      const bb = await n.boundingBox();
      await n.click({ position: { x: (bb?.width ?? 20) - 8, y: (bb?.height ?? 20) / 2 } });
      await menus.nth(i + 1).waitFor();
    }
    const leaf = node(路徑.length - 1, 路徑[路徑.length - 1]!);
    await leaf.waitFor();
    const box = leaf.locator('.el-checkbox, .el-radio').first();
    const front = this.cfg.frontendFilter || !this.cfg.listApi;
    const before = front ? await this.讀取總筆數().catch(() => NaN) : NaN;
    const done = front ? null : this.waitForList();
    if (await box.count()) await box.click(); else await leaf.click();
    let r: Response | null = null;
    if (done) { r = await done; await this.等總筆數跟上(r); }
    else for (let i = 0; i < 12; i++) { await this.page.waitForTimeout(250); if ((await this.讀取總筆數().catch(() => before)) !== before) break; }
    // 選單收起來（Esc），篩選面板還開著就按確認關掉（不會再查）
    await this.page.keyboard.press('Escape');
    await menus.first().waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    const ok = this.篩選面板().getByRole('button', { name: '確認', exact: true });
    if (await ok.isVisible()) await ok.click({ timeout: 3000 }).catch(() => {});
    await this.篩選面板().waitFor({ state: 'hidden' });
    return r;
  }

  /** 篩選面板裡某個日期欄位那一格：label 全文比對（「申請時間 ：」帶冒號也算）；沒有 label 的用第一格的提示字（操作紀錄「開始日期」） */
  protected 日期欄(欄位: string): Locator {
    const exact = new RegExp(`^\\s*${escapeRegExp(欄位)}\\s*[：:]?\\s*$`);
    const items = this.篩選面板().locator('.el-form-item').filter({ has: this.page.locator('.el-date-editor') });
    return items.filter({ has: this.page.locator('.el-form-item__label', { hasText: exact }) })
      .or(items.filter({ has: this.page.locator(`.el-date-editor input[placeholder="${欄位.replace(/"/g, '\\"')}"]`) })).first();
  }

  /** 讀下拉欄位目前可選的選項文字（用來在執行時挑一個真實存在的值，不寫死） */
  async 讀取下拉選項(欄位: string): Promise<string[]> {
    await this.打開篩選();
    await this.篩選欄位要在(欄位);
    await this.篩選面板().locator('.el-form-item').filter({ hasText: 含(欄位) }).locator('.el-select').click();
    const opts = this.page.getByRole('option');
    await opts.first().waitFor();
    const texts = (await opts.allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    await this.page.keyboard.press('Escape');
    return texts;
  }

  /** 篩選標籤（例如「申請序號：A2026」）；不給欄位就是全部 */
  篩選標籤(欄位?: string): Locator {
    // 只算篩選列上看得到的標籤。〔實測 2026-10-06〕多選下拉（個人IP資產查詢的二級維運）選到的值也是 el-tag、
    // 關閉按鈕一樣叫「關閉此標籤」，藏在收起來的篩選面板裡，點不到，會一直等到逾時
    const tags = this.page
      .locator('.el-tag:not(.el-select .el-tag)')
      .filter({ visible: true })
      .filter({ has: this.page.getByRole('button', { name: '關閉此標籤' }) });
    return 欄位 ? tags.filter({ hasText: 含(`${欄位}：`) }) : tags;
  }

  async 讀取篩選標籤(): Promise<string[]> {
    return (await this.篩選標籤().allInnerTexts()).map((t) => t.trim());
  }

  async 移除篩選標籤(欄位: string) {
    const done = this.waitForList();
    await this.點關閉標籤(this.篩選標籤(欄位));
    await done;
    await this.等標籤消失(欄位);
  }

  /**
   * 點篩選標籤的 ✕。點上緣，不點正中間：
   * 〔實測 2026-12-22〕資產KBID查詢、資產弱點修補…標籤列是可左右捲的 el-scrollbar，它的橫向捲軸（10px 高、吃點擊）
   * 蓋住 ✕ 按鈕（24px 高）中線以下；點正中間被捲軸攔走，一直重試到逾時。上緣沒被蓋，照樣是真的滑鼠點擊。
   */
  private async 點關閉標籤(tag: Locator) {
    const btn = tag.first().getByRole('button', { name: '關閉此標籤' });
    const b = await btn.boundingBox();
    await btn.click(b ? { position: { x: b.width / 2, y: Math.max(1, b.height * 0.2) } } : undefined);
  }

  /**
   * el-tag 關掉後有淡出動畫，查詢回來時它還在畫面上。
   * 〔實測 2026-10-06〕不等它真的消失，下一輪會再讀到它、去點一個正在消失的標籤，等一個不會來的查詢到逾時。
   */
  private async 等標籤消失(欄名: string) {
    await this.篩選標籤(欄名).first().waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
  }

  /**
   * 移除自己加的篩選標籤，回到開啟時的樣子。開啟時就有的預設標籤不動：
   * 〔實測 2026-10-06〕個人IP資產查詢一進來就有「使用狀態：ALL」「一級維運：登入者」，
   * 關掉它們不會重新查詢，以前「關到一個都不剩」的寫法會等到逾時。
   */
  async 移除全部篩選() {
    const 預設 = new Set(this.預設標籤.map(ListPage.標籤欄名));
    for (let i = 0; i < 20; i++) {
      const texts = await this.讀取篩選標籤();
      const idx = texts.findIndex((t) => !預設.has(ListPage.標籤欄名(t)));
      if (idx < 0) return;
      const done = this.waitForList();
      await this.點關閉標籤(this.篩選標籤().nth(idx));
      await this.等總筆數跟上(await done);
      await this.等標籤消失(ListPage.標籤欄名(texts[idx]!));
    }
    throw new Error(`篩選標籤移不完：${(await this.讀取篩選標籤()).join('、')}`);
  }

  // ───────── 前端關鍵字搜尋（W 類）─────────

  protected 關鍵字框(): Locator {
    if (!this.cfg.keywordPlaceholder) throw new Error('這一頁沒有前端關鍵字搜尋');
    return this.目前區塊().locator('.AdvanceFilter').getByPlaceholder(this.cfg.keywordPlaceholder, { exact: true });
  }

  /**
   * 填關鍵字。前端篩選沒有請求可等，所以等「共 N 列」變了；值剛好全部都符合時總數不會變，最多等 3 秒。
   * 回傳搜尋後的總筆數。
   */
  async 關鍵字搜尋(值: string): Promise<number> {
    const before = await this.讀取總筆數();
    await this.關鍵字框().fill(值);
    await this.關鍵字框().press('Enter');
    return this.等總筆數變化(before);
  }

  /** 清掉關鍵字，回傳清掉後的總筆數 */
  async 清除關鍵字(): Promise<number> {
    const before = await this.讀取總筆數();
    await this.關鍵字框().fill('');
    await this.關鍵字框().press('Enter');
    return this.等總筆數變化(before);
  }

  private async 等總筆數變化(before: number): Promise<number> {
    let now = before;
    for (let i = 0; i < 15; i++) {
      await this.page.waitForTimeout(200);
      now = await this.讀取總筆數();
      if (now !== before) break;
    }
    return now;
  }

  // ───────── 讀表格（只讀值，不判斷對錯）─────────

  /** 分頁器上「1~30列 / 共6959列」的總筆數 */
  async 讀取總筆數(): Promise<number> {
    const text = (await this.目前區塊().getByRole('button', { name: /共\s*\d+\s*列/ }).textContent()) ?? '';
    const m = text.match(/共\s*(\d+)\s*列/);
    if (!m) throw new Error(`讀不到總筆數：「${text}」`);
    return Number(m[1]);
  }

  /**
   * 表頭文字。給了「照這些叫法」：畫面上叫法不同、其實同一欄的（一級維運／負責人，./同名.ts），換成給的叫法，
   * 呼叫端照 metadata／測試的名字 indexOf 就對得到
   */
  async 讀取表頭(...照這些叫法: (string | string[] | undefined)[]): Promise<string[]> {
    const live = (await this.目前區塊().locator('.el-table__header-wrapper th').allInnerTexts()).map((t) => t.trim());
    const heads = live.length ? live : (await this.自訂表格()).heads;
    const 叫法 = 照這些叫法.flat().filter((x): x is string => !!x);
    return heads.map((h) => 叫法.find((n) => 整段(n).test(h)) ?? h);
  }

  /** 目前這一頁顯示的所有資料列，每列是各欄位文字 */
  async 讀取資料列(): Promise<string[][]> {
    if (await this.目前區塊().locator('.el-table').count()) {
      return this.目前區塊()
        .locator('.el-table__body-wrapper tbody tr')
        .evaluateAll((trs) => trs.map((tr) => [...(tr as HTMLTableRowElement).cells].map((td) => (td as HTMLElement).innerText.trim())));
    }
    return (await this.自訂表格()).rows;
  }

  /**
   * 不是 el-table 的列表（11-27 實測 3 頁）：
   * - IP資產明細編輯(Excel)：`table.systable`（表頭在 span.table-col-header，thead 第二列是隱藏的欄篩選）
   * - 資產盤點確認：表格拆成左固定（勾選｜已確認｜IPaddress｜Hostname）、中間（左右固定欄在這裡是空白佔位）、右固定（功能）三張，照欄位置合併
   * - IP資產批次變更：div 排的表（.thead > .row、.tbody > .tr），Hostname 是輸入框（讀 value）
   * 都沒有就回空的。格子裡只有輸入框時讀輸入框的值。
   */
  private async 自訂表格(): Promise<{ heads: string[]; rows: string[][] }> {
    // 沒資料時有的表會留一列全空白的佔位列（資產盤點確認）：拿掉
    const t = await this.目前區塊().evaluate((root) => {
      const vis = (e: Element) => (e as HTMLElement).offsetParent !== null;
      const cell = (e: Element) => { const t = (e as HTMLElement).innerText.trim(); const inp = e.querySelector('input:not([type=checkbox])') as HTMLInputElement | null; return t || (inp ? inp.value.trim() : ''); };
      const sys = [...root.querySelectorAll('table.systable')].find(vis) as HTMLTableElement | undefined;
      if (sys) {
        const heads = [...sys.tHead!.rows[0]!.cells].map((c) => (c.querySelector('.table-col-header') as HTMLElement | null)?.innerText.trim() ?? (c as HTMLElement).innerText.trim());
        return { heads, rows: [...sys.tBodies].flatMap((b) => [...b.rows]).filter(vis).map((r) => [...r.cells].map(cell)) };
      }
      const wrap = [...root.querySelectorAll('.CheckTable')].find(vis);
      if (wrap) {
        const tables = [...wrap.querySelectorAll('table')].filter((t) => !t.classList.contains('el-date-table')) as HTMLTableElement[];
        const main = tables.find((t) => !/fixed/.test(t.className));
        if (main) {
          const left = tables.find((t) => /fixedLeft/.test(t.className)), right = tables.find((t) => /fixedRight/.test(t.className));
          const th = (t?: HTMLTableElement) => (t?.tHead ? [...t.tHead.rows[0]!.cells].map((c) => (c as HTMLElement).innerText.trim()) : []);
          const body = (t?: HTMLTableElement) => (t ? [...t.tBodies].flatMap((b) => [...b.rows]).map((r) => [...r.cells].map(cell)) : []);
          const mh = th(main), lh = th(left), rh = th(right), mb = body(main), lb = body(left), rb = body(right);
          const off = mh.length - rh.length;
          const pick = (i: number, m?: string, l?: string[], r?: string[]) => m || l?.[i] || (i >= off ? r?.[i - off] : '') || '';
          return { heads: mh.map((h, i) => pick(i, h, lh, rh)), rows: mb.map((row, k) => row.map((c, i) => pick(i, c, lb[k], rb[k]))) };
        }
      }
      const div = [...root.querySelectorAll('.table')].find((t) => vis(t) && t.querySelector(':scope > .thead') && t.querySelector(':scope > .tbody'));
      if (div) {
        return {
          heads: [...div.querySelectorAll(':scope > .thead > .row')].map((c) => (c as HTMLElement).innerText.trim().replace(/\s*全選$/, '')),
          rows: [...div.querySelectorAll(':scope > .tbody > .tr')].map((r) => [...r.children].map(cell)),
        };
      }
      return { heads: [], rows: [] };
    });
    return { heads: t.heads, rows: t.rows.filter((r) => r.some((c) => c !== '')) };
  }

  /** 依表頭名稱讀一整欄（目前這一頁） */
  async 讀取欄位值(欄名: string): Promise<string[]> {
    const heads = await this.讀取表頭();
    const idx = heads.indexOf(欄名);
    if (idx < 0) throw new Error(`表頭沒有「${欄名}」，目前表頭：${heads.join('、')}`);
    return (await this.讀取資料列()).map((r) => r[idx] ?? '');
  }

  // ───────── 列操作與彈窗 ─────────

  /** 用該列裡的文字（例如申請序號）找列，不用位置索引 */
  protected 資料列(含文字: string): Locator {
    return this.目前區塊().locator('.el-table__body-wrapper tbody tr').filter({ hasText: 含文字 });
  }

  /** 列操作設定的鍵：有分頁籤用分頁名稱；沒有分頁籤的頁（IP資產指派/回收、IP清除使用…）用「本頁」 */
  private get 列操作鍵(): string {
    return this.currentTab ?? '本頁';
  }

  /** 目前分頁可用的列操作名稱 */
  可用列操作(): string[] {
    return Object.keys(this.cfg.rowActions?.[this.列操作鍵] || {});
  }

  /** 點某一列的操作按鈕（例如「檢視」）；之後用 目前彈窗() 讀內容 */
  async 列操作(含文字: string, 動作: string) {
    const icon = this.cfg.rowActions?.[this.列操作鍵]?.[動作];
    if (!icon) throw new Error(`「${this.currentTab ?? '本頁'}」沒有「${動作}」這個列操作，可用：${this.可用列操作().join('、')}`);
    const btn = this.資料列(含文字).locator(`button:has(.${icon})`);
    // 列在、按鈕不在＝列操作的圖示換了
    if (!(await this.看得到(btn)) && (await this.看得到(this.資料列(含文字), 1_000))) await this.頁面對不上(動作, '列操作', `找不到「${動作}」列操作按鈕`);
    await btn.click();
    await this.目前彈窗().waitFor();
  }

  /** 畫面最上層、看得到的彈窗（自製 div.panel 視窗、el-dialog、確認框） */
  目前彈窗(): Locator {
    return this.page.locator('div.panel, .el-dialog, .el-message-box').filter({ visible: true }).last();
  }

  async 讀取彈窗標題(): Promise<string> {
    const t = this.目前彈窗().locator('.panel-title, .el-dialog__title, .el-message-box__title').first();
    return ((await t.textContent()) ?? '').trim();
  }

  /** 用「取消」或「關閉」關掉最上層彈窗，並確認真的關掉了 */
  async 關閉彈窗() {
    const dlg = this.目前彈窗();
    await dlg.getByRole('button', { name: /^(取消|關閉)$/ }).first().click();
    await dlg.waitFor({ state: 'hidden' });
  }

  /**
   * 某個種類的視窗（要已經打開）；標題用 cfg.dialogs 的鍵。鍵裡的 <單號>、<IP> 是產生器拿掉的資料，
   * 比對時當萬用字元（「編輯IP配發申請表」也對得到「編輯IP配發申請表 - A20261103-00005」）
   */
  視窗(標題: string): Locator {
    // 收據有兩份同名：一份是 PdfDownload 的隱藏複本（pointer-events:none、有大小，看起來「可見」），.last() 拿到它就點到逾時
    // （〔11-03 業務流程 session〕F06 第 2 輪）。它本身或祖先帶 pointer-events:none 的不算
    const usable = this.page.locator(':not(.PdfDownload):not(.PdfDownload *):not([style*="pointer-events: none"]):not([style*="pointer-events: none"] *)');
    const all = this.page.locator('div.panel, .el-dialog, .el-drawer, .el-message-box').filter({ visible: true }).and(usable);
    // 「提醒｜確認核可」：｜後面是產生器用來區分「怎麼打開的」，畫面上的標題只有「提醒」；「（無標題）｜…」＝最上層那個視窗
    const shown = 標題.replace(/｜.*$/, '');
    if (shown === '（無標題）') return all.last();
    const re = new RegExp(shown.split(/<單號>|<IP>/).map(escapeRegExp).join('.+'));
    return all.filter({ has: this.page.locator('.panel-title, .el-dialog__title, .el-drawer__title, .el-message-box__title').filter({ hasText: re }) }).last();
  }

  /**
   * 填視窗欄位：鍵是欄位名稱（cfg.dialogs 裡探索看到的 label 文字）。用 label 找到那一格 el-form-item：
   * 文字／多行直接填；下拉打開後選文字相符的選項；日期填值按 Enter；單選選文字相符的那個；勾選／開關給 'true' 就點。
   * label 找不到、但探索有記 role 的，退回用 role＋名稱。名稱不在 cfg.dialogs 裡直接丟錯，不猜。
   */
  async 填視窗(標題: string, 值: Record<string, string>) {
    const d = this.cfg.dialogs?.[標題];
    // 頁面物件沒有這個視窗，但畫面上開著一個＝頁面物件少了它
    if (!d) await this.視窗對不上(this.目前彈窗(), 標題, 標題, '視窗', `沒有「${標題}」這個視窗，可用：${Object.keys(this.cfg.dialogs ?? {}).join('、') || '（無）'}`);
    const dlg = this.視窗(標題);
    // 標題對得到的視窗沒出現、卻有別的視窗開著＝視窗標題換了
    // 只有「別的視窗開著」才算；什麼都沒開可能只是慢，照舊交給後面的動作等
    if (!(await this.看得到(dlg)) && (await this.看得到(this.目前彈窗(), 1_000))) await this.視窗對不上(this.目前彈窗(), 標題, 標題, '視窗', `「${標題}」視窗沒有出現`);
    await this.查視窗叫法(dlg, 標題);
    for (const [名稱, v] of Object.entries(值)) {
      const f = d!.fields.find((x) => x.name === 名稱);
      if (!f) {
        const miss = `「${標題}」沒有「${名稱}」欄位，可用：${d!.fields.map((x) => x.name).join('、')}`;
        const shown = dlg.locator('.el-form-item__label', { hasText: new RegExp(`^\\s*\\*?\\s*${escapeRegExp(名稱)}\\s*[:：]?\\s*$`) });
        // 畫面上有這個欄位＝頁面物件少記了；畫面也沒有＝測試寫錯
        if (await this.看得到(shown, 1_000)) await this.視窗對不上(dlg, 標題, 名稱, '欄位', miss);
        throw new Error(miss);
      }
      // 頁籤裡的同名欄位（名稱是「頁籤›欄位」）：先切到那個頁籤，只在看得到的那一頁找
      let scope: Locator = dlg;
      let label = 名稱;
      if (f.tab) {
        await dlg.locator('.el-tabs__item').filter({ hasText: f.tab }).first().click();
        scope = dlg.locator('.el-tab-pane').filter({ visible: true }).first();
        label = 名稱.slice(f.tab.length + 1);
      }
      // 沒有 label 的欄位（名稱是提示字）：用提示字找；兩格的用「 ~ 」分開
      if (f.unlabeled) {
        const phs = 名稱.split(' ~ ');
        const vs = v.split(/\s*~\s*/);
        for (let i = 0; i < phs.length; i++) {
          const input = scope.getByPlaceholder(phs[i], { exact: true }).first();
          if (f.kind === 'select') { await input.click(); await this.page.locator('.el-select-dropdown__item').filter({ visible: true }).filter({ hasText: vs[i] ?? v }).first().click(); }
          else { await input.fill(vs[i] ?? v); if (f.kind === 'date') await input.press('Enter'); }
        }
        continue;
      }
      // label 後面常帶冒號（「申請人員 ：」「* 標題 ：」，12-16 數過 85 欄只差這個）：前面的星號、後面的冒號都不算
      const item = scope.locator('.el-form-item').filter({ has: this.page.locator('.el-form-item__label', { hasText: new RegExp(`^\\s*\\*?\\s*${escapeRegExp(label)}\\s*[:：]?\\s*$`) }) }).first();
      // 一個欄位只用一種找法（12-16 使用者：不要再多一個備用名字要維護）：有 label 的（kind 有值）只用 label 找；
      // 畫面上沒有 label、只從無障礙樹錄到的（gen_pom 只記 role）才用 role 找。找不到＝欄位改名或拿掉了，開卡問改版還是缺陷。
      // 以前有 label 的找不到會改用 role 再找，role 也沒有就直接 click 乾等到整支測試逾時（.112 IP配發申請「一級維運」改「負責人」卡 5 分鐘、不開卡）
      const 只有role = !f.kind && !!f.role;
      const found = !只有role && (await this.看得到(item, 8_000));
      if (!found && !只有role) await this.視窗對不上(dlg, 標題, 名稱, '欄位', `「${標題}」找不到「${名稱}」欄位`);
      if (只有role) {
        const el = dlg.getByRole(f.role as Parameters<Locator['getByRole']>[0], { name: f.ariaName ?? 名稱, exact: true });
        if (!(await this.看得到(el, 8_000))) await this.視窗對不上(dlg, 標題, 名稱, '欄位', `「${標題}」找不到「${名稱}」欄位`);
        if (f.role === 'combobox') { await el.click(); await this.page.locator('.el-select-dropdown__item').filter({ visible: true }).filter({ hasText: v }).first().click(); }
        else if (['radio', 'checkbox', 'switch'].includes(f.role)) { if (v === 'true') await el.click(); }
        else await el.fill(v);
        continue;
      }
      switch (f.kind) {
        case 'select':
          await item.locator('.el-select').first().click();
          await this.page.locator('.el-select-dropdown__item').filter({ visible: true }).filter({ hasText: v }).first().click();
          break;
        case 'date': {
          // 起訖兩格（inputs: 2）：值寫「開始 ~ 結束」
          const vs = (f.inputs ?? 1) > 1 ? v.split(/\s*~\s*/) : [v];
          const inputs = item.locator('input');
          for (let i = 0; i < vs.length; i++) await inputs.nth(i).fill(vs[i]);
          await inputs.nth(vs.length - 1).press('Enter');
          break;
        }
        case 'editor':
          await item.locator('.ql-editor, .w-e-text, [contenteditable="true"], textarea').first().fill(v);
          break;
        case 'radio':
          await item.locator('.el-radio, .el-radio-button').filter({ hasText: v }).first().click();
          break;
        case 'checkbox':
        case 'switch':
          if (v === 'true') await item.locator('.el-checkbox, .el-switch').first().click();
          break;
        default:
          await item.locator('input:not([type=checkbox]):not([type=radio]), textarea').first().fill(v);
      }
    }
  }

  /**
   * 頁面上方（不在篩選面板、不在視窗裡）的下拉：例如資產盤點確認的「選盤點」。用提示字或旁邊的文字找，選文字相符的選項，等列表重新載入。
   * 〔11-03 業務流程 session〕資產盤點確認要先切換盤點、再移除預設的「一級維運」標籤（用 移除篩選標籤）
   */
  async 選頁面下拉(提示字或標籤: string, 選項: string) {
    const known = this.cfg.pageSelects?.[提示字或標籤];
    if (known) {
      // gen_pom 實測過的列表上方下拉：用順序定位，選文字完全相同的選項；已經是這個選項就不點（不會送查詢，等了會逾時）
      const s = this.頁面上方('el-select').nth(known.index);
      const shown = ((await s.locator('.el-select__placeholder').first().textContent()) || '').trim();
      if (shown === 選項) return;
      const done = this.waitForList();
      await s.click();
      await this.page.locator('.el-select-dropdown__item').filter({ visible: true }).filter({ hasText: new RegExp(`^\\s*${escapeRegExp(選項)}\\s*$`) }).first().click();
      await done;
      return;
    }
    const sel = this.page.locator('.el-select').filter({ visible: true })
      .filter({ hasNot: this.page.locator('.el-dialog .el-select, div.panel .el-select, .el-popper .el-select') })
      .filter({ has: this.page.locator(`input[placeholder*="${提示字或標籤}"], .el-select__placeholder:text-is("${提示字或標籤}")`) })
      .first();
    const target = (await sel.count()) ? sel : this.page.locator('div, label, span').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(提示字或標籤)}\\s*[:：]?\\s*$`) }).locator('xpath=following::div[contains(@class,"el-select")][1]').first();
    const done = this.page.waitForResponse((r) => r.url().includes(this.cfg.listApi), { timeout: DATA_TIMEOUT }).catch(() => null);
    await target.click();
    await this.page.locator('.el-select-dropdown__item').filter({ visible: true }).filter({ hasText: 選項 }).first().click();
    await done;
  }

  /** 列表上方（.mainContent 裡、不在視窗／浮層／表格／分頁列）的元件；跟 scripts/pom-gen/gen_pom.mjs 的 topXpath 同一條，順序才對得上 */
  protected 頁面上方(cls: string): Locator {
    const has = (c: string) => `contains(concat(' ',normalize-space(@class),' '),' ${c} ')`;
    return this.page.locator(`xpath=//*[${has(cls)} and ancestor::*[${has('mainContent')}] and not(ancestor::*[contains(@class,'el-dialog') or contains(@class,'el-popper') or contains(@class,'el-table') or contains(@class,'el-pagination') or contains(@class,'el-overlay')])]`).filter({ visible: true });
  }

  /** 列表上方下拉的所有選項（打開讀完按 Esc 關掉，不選） */
  async 讀取頁面下拉選項(名稱: string): Promise<string[]> {
    const known = this.cfg.pageSelects?.[名稱];
    if (!known) throw new Error(`沒有列表上方的下拉「${名稱}」，可用：${Object.keys(this.cfg.pageSelects || {}).join('、') || '（無）'}`);
    await this.頁面上方('el-select').nth(known.index).click();
    const items = this.page.locator('.el-select-dropdown__item').filter({ visible: true });
    await items.first().waitFor();
    const opts = (await items.allInnerTexts()).map((t) => t.trim());
    await this.page.keyboard.press('Escape');
    await items.first().waitFor({ state: 'hidden' }).catch(() => {});
    return opts;
  }

  /**
   * 點列表上方切換鈕（radio）的某個選項，等列表重新查詢（有實測到參數就要求參數相符）。已經選著就不點。
   * 〔11-12〕IPAM固網管理 › 變更歷程「網段配發／Pool管理」
   */
  async 切換頁面選項(選項: string) {
    const g = Object.values(this.cfg.pageRadios || {}).find((x) => 選項 in x.values);
    const radio = this.頁面上方('el-radio-group').locator('.el-radio, .el-radio-button')
      .filter({ hasText: new RegExp(`^\\s*${escapeRegExp(選項)}\\s*$`) }).first();
    if (/\bis-(checked|active)\b/.test((await radio.getAttribute('class')) || '')) return;
    const v = g?.param ? g.values[選項] : null;
    const done = this.waitForList(g?.param && v != null ? { [g.param]: v } : undefined);
    await radio.click();
    await done;
  }

  /**
   * 頁面上方的文字按鈕（不在列上、不在視窗裡）：例如「新增」「匯入資料」。按完等視窗出現。
   * 〔11-03 業務流程 session〕gen_pom 沒把頁面按鈕產成方法，畫面版要開「新增」視窗只能靠這個
   */
  async 按頁面按鈕(名稱: string) {
    // 按鈕名稱前面有圖示字元（〔實測 11-03〕資產負責人變更的「新增」可存取名稱是「 新增」），只比文字本身
    const name = new RegExp(`^[^\\p{L}\\p{N}]*${escapeRegExp(名稱)}\\s*$`, 'u');
    const btn = this.page.locator('.mainContent').getByRole('button', { name }).filter({ visible: true }).first();
    if (!(await this.看得到(btn, 15_000))) await this.頁面對不上(名稱, '按鈕', `頁面上方找不到「${名稱}」按鈕`);
    await btn.click();
    await this.目前彈窗().waitFor();
  }

  /** 按視窗裡的按鈕（例如「儲存」「核可」）；名稱不在 cfg.dialogs 裡直接丟錯 */
  async 按視窗按鈕(標題: string, 按鈕: string) {
    const d = this.cfg.dialogs?.[標題];
    // 名稱前的圖示字元不算（〔11-03 業務流程 session〕「新增IP配發申請表」明細的「新增」記成「 新增」，傳「新增」找不到）
    const bare = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '').trim();
    const miss = `「${標題}」沒有「${按鈕}」按鈕，可用：${d?.buttons.map(bare).join('、') ?? '（無）'}`;
    if (!d) await this.視窗對不上(this.目前彈窗(), 標題, 標題, '視窗', miss);
    const dlg = this.視窗(標題);
    // 只有「別的視窗開著」才算；什麼都沒開可能只是慢，照舊交給後面的動作等
    if (!(await this.看得到(dlg)) && (await this.看得到(this.目前彈窗(), 1_000))) await this.視窗對不上(this.目前彈窗(), 標題, 標題, '視窗', `「${標題}」視窗沒有出現`);
    await this.查視窗叫法(dlg, 標題);
    const btn = dlg.getByRole('button', { name: new RegExp(`^[^\\p{L}\\p{N}]*${escapeRegExp(bare(按鈕))}\\s*$`, 'u') }).first();
    const known = d!.buttons.some((b) => bare(b) === bare(按鈕));
    const live = await this.看得到(btn, known ? 8_000 : 1_000);
    // 頁面物件沒有、畫面也沒有＝測試寫錯；只有一邊有＝對不上
    if (!known && !live) throw new Error(miss);
    if (!known || !live) await this.視窗對不上(dlg, 標題, 按鈕, '按鈕', miss);
    await btn.click();
  }
}
