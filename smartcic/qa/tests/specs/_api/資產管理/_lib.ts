// 資產管理 › 業務流程後端 API 測試的共用工具（契約：專案管理/契約_資產管理後端API覆蓋.md）
//
// 為什麼 API 要在頁面裡用 fetch 打：trace 只有「頁面發出的請求」會連同請求／回應內容錄進 trace.network，
// 用 APIRequestContext 打的只有動作、沒有內容，出錯時當不了證據（2026-10-16 實測）。
// 為什麼登入用 Node 的 fetch：tests/fixtures.ts 會把頁面送出的 auth/login 帳密一律改寫成 .env 的 admin，
// 用頁面登入就換不了人，權限測試會變成全部用 admin 在跑。
//
// 請求格式來源：新版前端程式碼（10-12 build）逆推＋10-07 HAR＋10-16 實測，見 種子資料_資產管理.md 的「API 請求格式」。
// 資料：一律用文件網段 192.0.2.0/24（種子網段，不刪）、198.51.100.0/24（網段測試自己建自己刪）；說明一律 QA- 開頭。
import { expect, test, type Page, type TestInfo } from '@playwright/test';

export const BASE = (process.env.TEST_BASE_URL ?? '').replace(/\/$/, '');
export const ADMIN = process.env.TEST_USERNAME ?? 'admin';
const ADMIN_PW = process.env.TEST_PASSWORD ?? '';
// 測試帳號（scripts/_ipam_users.mjs 建的；qa_no_ipam 只有「員工」身分、沒有任何管理角色）
export const QA_PW = process.env.QA_PASSWORD ?? '';
export const EMP = 'qa_no_ipam';
export const OTHER = 'qa_ipam_mobile';

export const AM = '/assetsmanagerapi/assetsmanager/';
export const SEED_NET = '192.0.2';
export const mark = (tag: string) => `QA-API-${tag}-${Date.now().toString().slice(-6)}`;

// 前端每支 API 會帶的 Path 標頭（後端用它判斷頁面權限）
export const PATH = {
  配發申請: '/assetsManager/userIpAllotment/apply',
  配發許可: '/assetsManager/userIpAllotment/approve',
  回收申請: '/assetsManager/userIpRevoke/apply',
  回收許可: '/assetsManager/userIpRevoke/approve',
  變更申請: '/assetsManager/userIpChange/apply',
  變更核可: '/assetsManager/userIpChange/approve',
  指派回收: '/twmadmin/illegal',
  網段管理: '/twmadmin/network',
  明細變更: '/assetsManager/ipStatusChange',
  批次變更: '/assetsManager/multiStatusChange',
  盤點建立: '/confirmRequest',
  盤點確認: '/confirmCheck',
  盤點統計: '/confirmChart',
};

export type Res = { status: number; json: any; text: string };

const tokens = new Map<string, string>();
async function tokenOf(user: string): Promise<string> {
  if (!tokens.has(user)) {
    test.skip(user !== ADMIN && !QA_PW, `這台沒設 QA_PASSWORD，不能用測試帳號 ${user} 登入（本機寫 .env；伺服器在 Hermes 網頁 Keys 頁選 qa）`);
    const r = await fetch(`${BASE}/esmanageapi/auth/login/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: user, password: user === ADMIN ? ADMIN_PW : QA_PW, auth_type: 'local', ldap_set: null }),
    });
    const t = (await r.json().catch(() => ({}))).access_token;
    if (!t) throw new Error(`${user} 登入失敗（HTTP ${r.status}）`);
    tokens.set(user, t);
  }
  return tokens.get(user)!;
}

export class Api {
  private constructor(private page: Page, private tok: string, readonly user: string) {}

  /** 頁面要先在受測系統的網域上，fetch 才是同源、才會錄進 trace */
  static async as(page: Page, user = ADMIN): Promise<Api> {
    // 準備資料用的導頁：fixtures.ts 看畫面模式不因此把瀏覽器叫出來（11-20）
    if (!page.url().startsWith(BASE)) await page.goto('/assetsmanager/', { waitUntil: 'commit', qaPrep: true } as any);
    return new Api(page, await tokenOf(user), user);
  }

  /** app：App 標頭（其他模組的頁面，例 vpnaudit、basicsetting；11-13 批量刪除測試加） */
  async call(method: string, url: string, body?: unknown, path = '/', app = 'assetsmanager'): Promise<Res> {
    const r = await this.page.evaluate(
      async ({ method, url, body, path, tok, app }) => {
        const res = await fetch(url, {
          method,
          // X-QA-API-Test：tests/fixtures.ts 的 API 監控看到就跳過（狀態碼由測試自己斷言）
          headers: { Authorization: 'Basic ' + tok, 'content-type': 'application/json', Accept: 'application/json', App: app, Path: path, 'X-QA-API-Test': '1' },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        return { status: res.status, text: await res.text() };
      },
      { method, url, body, path, tok: this.tok, app },
    );
    let json: any = null;
    try { json = JSON.parse(r.text); } catch {}
    return { status: r.status, json, text: r.text.slice(0, 2000) };
  }
  get = (u: string, p?: string) => this.call('GET', u, undefined, p);
  post = (u: string, b: unknown, p?: string) => this.call('POST', u, b, p);

  // ── 查詢 ──
  async aggRows(search_source: string, filter_syntax: string, path = PATH.指派回收): Promise<any[]> {
    const r = await this.post(`${AM}assets-inspect-data/agg-query/`, { search_source, filter_syntax, sort: '', sort_by: 'asc', group_by: '', aggregation_syntax: '', aggregation_operate_columns: '' }, path);
    expect(r.status, `agg-query ${search_source} ${filter_syntax}\n${r.text}`).toBe(200);
    return Array.isArray(r.json) ? r.json : r.json?.results ?? [];
  }
  /** 一顆 IP 目前的狀態（network-ip-status 一列） */
  async ip(ip: string): Promise<any> {
    const rows = await this.aggRows('network-ip-status', `ip = '${ip}'`);
    expect(rows.length, `找不到 IP ${ip}`).toBe(1);
    return rows[0];
  }
  /** 種子網段裡「未配發、沒被鎖、沒有待審申請」的 IP，取 n 顆（從 .100 之後挑，避開種子用的小號） */
  async freeIps(n: number): Promise<string[]> {
    const rows = await this.aggRows('network-ip-status', `allotted = 'False' and ip = '%${SEED_NET}.'`);
    const ok = rows.filter((r) => !r.locked && Number(r.ip.split('.')[3]) >= 100 && Number(r.ip.split('.')[3]) < 250).map((r) => r.ip);
    ok.sort((a, b) => Number(a.split('.')[3]) - Number(b.split('.')[3]));
    expect(ok.length, '種子網段 192.0.2.0/24 的可用 IP 不夠（要先跑 網段 那支，或清掉殘留申請）').toBeGreaterThanOrEqual(n);
    // 隨機起點，連跑兩次不會撞到上一次還沒清掉的同一顆
    const start = Math.floor(Math.random() * Math.max(1, ok.length - n));
    return ok.slice(start, start + n);
  }
  async applyDoc(code: string) { return this.get(`${AM}ip-apply/${code}/`, PATH.配發申請); }
  async revokeDoc(code: string) { return this.get(`${AM}ip-revoke/${code}/`, PATH.回收申請); }
  async swapDoc(code: string) { return this.get(`${AM}ip-admin-swap/${code}/`, PATH.變更申請); }

  // ── 建資料（前置用）──
  /** hostname 不給就是 QA-HOST-<末碼>；畫面版要用 Hostname 篩出這幾顆時，給唯一字串（後面接末碼） */
  async allocate(ips: string[], admin = ADMIN, reason = mark('指派'), hostname = 'QA-HOST-', second = ''): Promise<Res> {
    const detail = ips.map((ip) => ({ IP: true, IPAddress: ip, Hostname: hostname + ip.split('.')[3], AdminName: admin, SecondAdminName: second, ApplyNotes: '管理者配發' }));
    return this.post(`${AM}allocate/easy-allocate/`, { detail, custom_reason: reason }, PATH.指派回收);
  }
  async easyRevoke(ips: string[], reason = mark('清理')): Promise<Res> {
    return this.post(`${AM}revoke/easy-revoke/`, { ips, custom_reason: reason }, PATH.指派回收);
  }
  async newApply(reason: string, hostname = 'QA-HOST-APPLY'): Promise<Res> {
    return this.post(`${AM}ip-apply/`, {
      details: [{ IP: true, Hostname: hostname, ApplyNotes: reason }],
      ApplyName: this.user, ApplyReason: reason, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '',
    }, PATH.配發申請);
  }
  async newRevoke(ips: string[], reason: string): Promise<Res> {
    return this.post(`${AM}ip-revoke/`, { RevokeReason: reason, ApplyBy: this.user, ApproveBy: '', RevokeIPs: ips, pre_revoke_mode: false }, PATH.回收申請);
  }
  async newSwap(ip: string, from: string, to: string, reason: string, role: 'first' | 'second' = 'first'): Promise<Res> {
    return this.post(`${AM}ip-admin-swap/`, { SwapReason: reason, ApplyBy: this.user, ApproveBy: '', SwapDetail: [{ SwapTarget: ip, SwapFrom: from, SwapTo: to, SwapRole: role }] }, PATH.變更申請);
  }
  /** 配發核可：前端送的是「整張單＋明細填好 IP、遮罩、閘道」。後端是背景配發（回 201 Allocating in the background），
   *  要用 waitAllotted 等 IP 真的變已配發。10/16 實測：不帶 Mask/Gateway 一樣回 201、單子標已配發，但 IP 沒配出去。 */
  async approveApply(code: string, ip: string, reason = 'QA-核可', withNet = true): Promise<Res> {
    const doc = (await this.applyDoc(code)).json;
    const now = new Date();
    const net = withNet ? { Mask: '255.255.255.0', Gateway: ip.split('.').slice(0, 3).join('.') + '.1' } : {};
    const details = doc.details.map((d: any) => ({ ...d, IPAddress: ip, AdminName: doc.ApplyName, ...net }));
    return this.post(`${AM}network-ip-status-update/allocate-ips/`, {
      ...doc, ApplyStatus: 'approve', AllocateTime: new Date(now.getTime() - 6e4 * now.getTimezoneOffset()), AllocateName: this.user,
      details, ApplyCode: code, approve_reason: reason,
    }, PATH.配發許可);
  }
  /** 等背景工作把 IP 變成指定的配發狀態，回傳最後讀到的那一列 */
  async waitAllotted(ip: string, want = true, timeout = 60_000): Promise<any> {
    let row: any;
    await expect.poll(async () => (row = await this.ip(ip)).allotted, { timeout, intervals: [1000, 2000, 3000] }).toBe(want);
    return row;
  }
  async approveRevoke(code: string, reason = 'QA-核可'): Promise<Res> {
    const doc = (await this.revokeDoc(code)).json;
    return this.post(`${AM}network-ip-status-update/revoke-ips/`, { ...doc, approve_reason: reason }, PATH.回收許可);
  }
  async approveSwap(code: string, reason = 'QA-核可'): Promise<Res> {
    return this.post(`${AM}network-ip-status-update/admin-swap-ips/`, { SwapCode: code, approve_reason: reason }, PATH.變更核可);
  }
  async cancel(code: string, reason = 'QA-退回', path = PATH.配發許可) { return this.post(`${AM}apply-update/cancel-apply/`, { code, reason }, path); }
  async draw(code: string, path = PATH.配發申請) { return this.post(`${AM}apply-update/draw-apply/`, { code }, path); }
}

/** 某張單現在在哪個狀態（列表 API 用狀態篩選，確認單子確實出現在那個分頁） */
export async function inTab(api: Api, kind: 'ip-apply' | 'ip-revoke' | 'ip-admin-swap', statusParam: string, status: string, code: string, path: string) {
  const r = await api.get(`${AM}${kind}/?${statusParam}=${status}&page=1&size=200`, path);
  expect(r.status).toBe(200);
  return (r.json?.results ?? []).some((d: any) => Object.values(d).includes(code));
}

/** 給背景工作時間：每秒看一次 done()，成立就提早結束，最多等 timeout。
 *  不用 expect.poll：等不到是正常情況（例如該被擋的單本來就不會變），expect 失敗即使 catch 掉也會被記成測試錯誤，
 *  還會讓標了 test.fail 的已知缺陷測試假綠（2026-11-04 07、08 踩到）。 */
export async function settle(done: () => Promise<boolean>, timeout = 15_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await done()) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

/** 規則還沒確認的行為：不寫成斷言，記在報告的 annotation 給人判斷 */
export function observe(info: TestInfo, title: string, r: Res, note = '') {
  info.annotations.push({ type: '待人判斷', description: `${title} → HTTP ${r.status} ${note} ${r.text.slice(0, 200)}` });
}

/** 寫入 API 少欄位、格式錯：應該回 4xx，不該 500（500 代表後端沒驗證，而且 .89 會吐 Django 除錯頁） */
export function expectNot500(r: Res, what: string) {
  expect.soft(r.status, `${what} 回 ${r.status}${/Django Version|Traceback/.test(r.text) ? '（Django 除錯頁）' : ''}：${r.text.slice(0, 200)}`).toBeLessThan(500);
}

// ── 掃描排程（F31b）：排程 API 與「紀錄」視窗的執行紀錄（11-20 probe：GET /authcoreapi/celery/task-exec-record/?task_id=<排程id>&periodic_task=<排程.task>）──
export const 排程 = {
  nmap: { api: '/esmanageapi/celery/nmap-result-stored/', path: '/scan/ScanTask' },
  snmp: { api: '/esmanageapi/celery/snmp-result-stored/', path: '/scan/snmpscan' },
} as const;

/** 這筆排程的執行紀錄筆數（畫面「紀錄」視窗的同一支 API） */
export async function 紀錄筆數(api: Api, kind: keyof typeof 排程, id: number): Promise<number> {
  const s = (await api.get(`${排程[kind].api}${id}/`, 排程[kind].path)).json;
  const r: Res = await api.get(`/authcoreapi/celery/task-exec-record/?task_id=${id}&periodic_task=${s.task}&page=1&size=1`, 排程[kind].path);
  expect(r.status, r.text).toBe(200);
  return r.json?.page?.totalResources ?? 0;
}


/** 觀察窗：量「這段時間內有沒有再多執行紀錄」用，不是等畫面同步（同步一律等元素／回應）。F31b 暫停後要真的放 2 分鐘才看得出來 */
export const 觀察 = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 這筆排程每次執行的開始時間（新到舊，最多 50 筆） */
export async function 紀錄開始時間(api: Api, kind: keyof typeof 排程, id: number): Promise<string[]> {
  const s = (await api.get(`${排程[kind].api}${id}/`, 排程[kind].path)).json;
  const r: Res = await api.get(`/authcoreapi/celery/task-exec-record/?task_id=${id}&periodic_task=${s.task}&page=1&size=50`, 排程[kind].path);
  return (r.json?.results ?? []).map((x: any) => x.start_time as string);
}
/** 暫停後「真的沒停」的判準：暫停 60 秒（一個週期）之後還有新開始的執行。60 秒內開始的是暫停前已經排進佇列的那一次（11-20 SNMP 暫停後多 1 筆） */
export const 暫停後才開始 = (starts: string[], pausedAt: number) => starts.filter((t) => Date.parse(t) > pausedAt + 60_000);
