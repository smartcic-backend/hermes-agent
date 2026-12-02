// 資料驅動：篩選功能（畫面版）。
// 自動讀 pom/models/*.json，對每一頁的「每個分頁 × 每個篩選欄位」各產生一個測試，不用 AI、不用逐支寫。
// 篩選值執行時從表格挑真實存在的值；斷言是規則型（不寫死筆數，換資料也成立）：
//   篩完至少 1 筆、筆數 ≤ 篩選前、每一列該欄位都包含篩選值、移除篩選後筆數恢復。
// 只讀：只操作篩選與分頁，不點任何會寫入的按鈕。
import { test as base, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ListPage } from '../../../pom/lib/ListPage';
import { loadPageModels, lookupOf, cellOf } from '../../../pom/lib/models';
import { ListApi } from '../../../pom/lib/ListApi';

const AUTH_FILE = path.resolve(__dirname, '../../../playwright/.auth/agents-admin.json');

// 整個檔案共用一個瀏覽器分頁（11-18 使用者：看畫面時每支測試各開一次瀏覽器，一頁 33 支就跳 33 個視窗）。
// 每支測試開頭都會 p.開啟() 重新進頁，所以共用分頁不會互相影響；登入狀態、網址跟 agents-trial project 同一份設定
// 看畫面（--headed）時：Playwright 每失敗一支就丟掉 worker、瀏覽器跟著重開（11-18 使用者：篩選開好多次瀏覽器）。
// 改成開一個常駐 Chrome（遠端除錯埠），每個 worker 接回同一個視窗；跑完由 run-flow-card 關掉（state/headed_chrome.pid）。
// 不看畫面照舊（Playwright 自己開、失敗留 trace）。看畫面時沒有 trace（接回的瀏覽器 Playwright 不會自動錄）
const CDP_PORT = 9339;
const HEADED_PID = path.resolve(__dirname, '../../../state/headed_chrome.pid');
async function headedPage(playwright: any, use: any, storage: string, baseURL: string) {
  const url = `http://127.0.0.1:${CDP_PORT}`;
  let b = await playwright.chromium.connectOverCDP(url).catch(() => null);
  if (!b) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-headed-'));
    const p = spawn(playwright.chromium.executablePath(), [`--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--window-size=1440,900', 'about:blank'], { detached: true, stdio: 'ignore' });
    p.unref();
    fs.mkdirSync(path.dirname(HEADED_PID), { recursive: true });
    fs.writeFileSync(HEADED_PID, String(p.pid));
    for (let i = 0; i < 40 && !b; i++) { await new Promise((r) => setTimeout(r, 500)); b = await playwright.chromium.connectOverCDP(url).catch(() => null); }
    if (!b) throw new Error('看畫面的瀏覽器開不起來');
  }
  const ctx = b.contexts()[0];
  // 登入狀態：cookie＋localStorage（auth.setup 存的那份）
  const st = JSON.parse(fs.readFileSync(storage, 'utf8'));
  if (st.cookies?.length) await ctx.addCookies(st.cookies);
  const pg = ctx.pages()[0] || (await ctx.newPage());
  // 接回的瀏覽器沒有 config 的 baseURL：相對網址（/vms/#/…）自己補
  const go = pg.goto.bind(pg);
  (pg as any).goto = (u: string, o?: any) => go(/^https?:/.test(u) ? u : new URL(u, baseURL).toString(), o);
  for (const o of st.origins || []) {
    if (!o.localStorage?.length) continue;
    await pg.goto(o.origin).catch(() => {});
    await pg.evaluate((items: any[]) => items.forEach((x) => localStorage.setItem(x.name, x.value)), o.localStorage).catch(() => {});
  }
  await use(pg);
  // 不關：下一個 worker 接回同一個視窗
}

const test = base.extend<{ page: Page }, { shared: Page }>({
  shared: [async ({ browser, playwright }, use, workerInfo) => {
    const u = workerInfo.project.use as any;
    if (u.headless === false && typeof u.storageState === 'string') return headedPage(playwright, use, u.storageState, u.baseURL);
    const ctx = await browser.newContext(u);
    const pg = await ctx.newPage();
    await use(pg);
    await ctx.close();
  }, { scope: 'worker' }],
  // trace：Playwright 自己會替 browser.newContext 開的視窗分段錄、失敗才留（11-18 實測失敗有附 trace.zip），不用自己做
  page: async ({ shared }, use) => { await use(shared); },
});

// 辦公室「篩選」頁籤（11-18）：跟後端版同樣吃 FILTER_MODULE（模組代碼）、FILTER_PAGES（頁名，、分隔）；都沒給＝全部
const FM = process.env.FILTER_MODULE;
const FP = (process.env.FILTER_PAGES || '').split(/[、,]/).map((s) => s.trim()).filter(Boolean);
// FILTER_IPAM=only／skip：IPAM 有限流，每輪把 IPAM 頁拆出來用 1 個 worker 跑（run_round.ps1 2_篩選檢查，11-20）
const ipamOk = (p: string) => (process.env.FILTER_IPAM === 'only' ? /^\/ipam/.test(p) : process.env.FILTER_IPAM === 'skip' ? !/^\/ipam/.test(p) : true);
// 種子標記、需要外部資料清單：跟後端版 篩選.api.spec.ts 同一套
const SEED_MARKS = ['QA-SEED', 'qa-seed', 'QA-IPAM', 'qa_', '10.99.1.', '203.0.113.', '198.51.100.', '192.0.2.', '2001:db8', 'CMGA01', 'SRMGA0', 'UPFA01'];  // 最後三個：IPAM PGW 種子（seed_ipam.mjs PGW_CONFIGS，名稱沒帶 QA 標記）
const SEED_RE = /QA-SEED|qa-seed|QA-IPAM|10.99.1.|203.0.113.|198.51.100.|192.0.2.|2001:db8|CMGA01|SRMGA0|UPFA01|"username":"qa_/i;
const EXTERNAL = (() => {
  try {
    return fs.readFileSync(path.resolve(__dirname, '../../../scripts/seed_external_pages.txt'), 'utf8').split(/\r?\n/).map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#')).map((l) => { const [pg, ...rest] = l.split(/\s+/); const s = rest.join(' '); const mm = s.match(/^(.*?)\s*需要外部資料[：:]\s*(.+)$/); return { page: pg, tab: mm?.[1]?.trim() || '', why: mm?.[2] || s }; });
  } catch { return []; }
})();
const externalReason = (page: string, tab: string) => EXTERNAL.find((e) => e.page === page && (!e.tab || e.tab === tab))?.why;
// 用後端找這頁籤的種子：任一「包含」類篩選參數打種子標記，結果再用 SEED_RE 過濾（同 篩選.api.spec.ts 的 findSeeds）
// 有記單號的種子（state/seed_asset.json，seed_asset.mjs 寫）：直接用單號查，不用拿標記去每個欄位猜（11-25 使用者：盡量用種子查）。
// 以前一律猜標記：IP配發申請 7 欄 × 11 標記 ≈ 70 次模糊查詢掃六千多筆，畫面停很久
const SEED_REC = path.resolve(__dirname, '../../../state/seed_asset.json');
async function recordedSeeds(api: ListApi, m: ReturnType<typeof loadPageModels>[number], base: Record<string, string>) {
  let rec: any;
  try { rec = JSON.parse(fs.readFileSync(SEED_REC, 'utf8')).單; } catch { return []; }
  const kind = Object.keys(rec || {}).find((k) => m.config.listApi?.replace(/\/$/, '').endsWith('/' + k));
  // 單號欄：參數名是 XxxCode 開頭的那個篩選欄位（ApplyCode__icontains）
  const codeParam = m.fields.map((f) => f.param).find((p) => p && /^\w*Code(__|$)/.test(p));
  if (!kind || !codeParam) return [];
  const st = m.config.statusParam ? base[m.config.statusParam] : '';
  const got: Record<string, unknown>[] = [];
  for (const [status, v] of Object.entries<any>(rec[kind])) {
    if (st && status !== st) continue;
    for (const r of (await api.query({ ...base, [codeParam]: v.單號 }, 1, 5)).results) if (String(cellOf(r, lookupOf(codeParam).field)) === v.單號) got.push(r);
  }
  return got;
}
async function findSeedsApi(api: ListApi, m: ReturnType<typeof loadPageModels>[number], base: Record<string, string>) {
  const rec = await recordedSeeds(api, m, base).catch(() => []);
  if (rec.length) return rec;
  const got = new Map<string, Record<string, unknown>>();
  for (const f of m.fields) {
    if (!f.param || (!lookupOf(f.param).lookup.includes('contains') && !/like|%/i.test(f.param))) continue;
    for (const mark of SEED_MARKS) {
      let n = 0;
      try { n = await api.count({ ...base, [f.param]: mark }); } catch (e) { test.info().annotations.push({ type: '找種子查詢失敗', description: `${f.param}=${mark}：${String(e).slice(0, 120)}` }); break; }
      if (!n || n > 300) continue;
      for (const r of (await api.query({ ...base, [f.param]: mark }, 1, n)).results) if (SEED_RE.test(JSON.stringify(r))) got.set(String(r.id ?? JSON.stringify(r)), r);
    }
  }
  if (!got.size) {
    const total = await api.count(base);
    if (total && total <= 3000) for (const r of (await api.query(base, 1, total)).results) if (SEED_RE.test(JSON.stringify(r))) got.set(String(r.id ?? JSON.stringify(r)), r);
  }
  return [...got.values()];
}

// 每個 worker 每頁籤只找一次種子（逐欄位測試共用）；找不到或查詢失敗回空陣列，測試退回表格第一列
const SEEDS = new Map<string, Promise<Record<string, unknown>[]>>();
function seedsOf(m: ReturnType<typeof loadPageModels>[number], tab: string, baseURL: string) {
  if (!m.config.listApi || !m.fields.some((f) => f.param)) return Promise.resolve([]);
  const key = `${m.config.path}|${tab}`;
  if (!SEEDS.has(key)) SEEDS.set(key, (async () => {
    const api = await ListApi.create({ baseURL, storageStatePath: AUTH_FILE, listApi: m.config.listApi!, statusParam: m.config.statusParam, listBody: m.listMethod === 'POST' ? m.listBody : undefined });
    try {
      const status = tab === '(本頁)' ? '' : String((m.config.tabs as any)?.[tab] ?? '');
      return await findSeedsApi(api, m, status && m.config.statusParam ? { [m.config.statusParam]: status } : {});
    } finally { await api.dispose(); }
  })().catch(() => []));
  return SEEDS.get(key)!;
}

// 篩選欄位 → 表格欄名：先比原名，再比拿掉「請輸入／請選擇」前綴的名稱（不分大小寫、忽略空白）；都對不上回 ''
function columnOf(heads: string[], label: string): string {
  if (heads.includes(label)) return label;
  const norm = (t: string) => t.replace(/\s+/g, '').toLowerCase();
  const bare = norm(label.replace(/^請(輸入|選擇)/, ''));
  return (bare && heads.find((h) => norm(h) === bare)) || '';
}

// 開跑前檢查（11-24 使用者：篩選也要像業務流程一樣先檢查環境）：每頁籤先用後端打一次列表 API，
// 回錯誤（例：資產弱點查詢的弱掃表 .89 不存在、回 500）或 0 筆就整組跳過並寫原因，不再每支開頁等 120 秒逾時。
// 每個 worker 每頁籤只查一次。查詢本身連不上（網路／登入）不跳過，照常跑讓真的錯浮出來。
// 需要外部資料的頁（scripts/seed_external_pages.txt，11-24 使用者）：一定先查有沒有資料——有資料照跑；
//   0 筆、查詢回任何錯誤（含頁面物件沒記 POST body 時的 405）、或頁面物件沒有列表 API 查不了 → 整組跳過，原因寫「需要外部資料」
//   （11-24 資產弱點查詢：表不存在，但檢查打出 405 沒被認成錯誤，11 支每支開頁等 120 秒，最後交 AI）
const PRE = new Map<string, Promise<string>>();
function precheck(m: ReturnType<typeof loadPageModels>[number], tab: string, baseURL: string): Promise<string> {
  const ext = externalReason(m.config.path, tab);
  if (!m.config.listApi) return Promise.resolve(ext ? `需要外部資料：${ext}（頁面物件沒有列表 API，查不了有沒有資料）` : '');
  const key = `${m.config.path}|${tab}`;
  if (!PRE.has(key)) PRE.set(key, (async () => {
    try {
      const api = await ListApi.create({ baseURL, storageStatePath: AUTH_FILE, listApi: m.config.listApi!, statusParam: m.config.statusParam, listBody: m.listMethod === 'POST' ? m.listBody : undefined });
      const status = tab === '(本頁)' ? '' : String((m.config.tabs as any)?.[tab] ?? '');
      const n = await api.count(status && m.config.statusParam ? { [m.config.statusParam]: status } : {});
      return n ? '' : ext ? `需要外部資料：${ext}（目前沒有資料）` : '目前沒有資料';
    } catch (e) {
      const msg = String(e);
      if (ext) return `需要外部資料：${ext}（目前查不到資料）`; // 原始錯誤不寫進原因：結果要給人看（11-24）
      if (!/回 5[0-9][0-9]|does not exist|不存在/i.test(msg)) return '';
      return `環境不支援：列表 API 回錯誤（${msg.slice(0, 100)}）${ext ? `；需要外部資料：${ext}` : ''}`;
    }
  })());
  return PRE.get(key)!;
}

// 有自己獨立 spec 的頁（tests/_agents_trial/_data/篩選畫面/<模組>/<頁名>.spec.ts，11-26 試點）：
// 逐欄位、不存在的值由那支測（欄位對應明寫，不猜）；這裡只留種子精確
const OWN = new Set((() => {
  const out: string[] = [];
  const walk = (d: string) => { if (fs.existsSync(d)) for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.spec.ts') && out.push(e.name.replace(/\.spec\.ts$/, '')); };
  walk(path.resolve(__dirname, '篩選畫面'));
  return out;
})());

for (const m of loadPageModels().filter((x) => (!FM || x.config.path.startsWith(`/${FM}/`)) && (!FP.length || FP.includes(x.name)) && ipamOk(x.config.path))) {
  // 沒有分頁籤的頁面 tabs 是空物件 {}（不是 undefined），要看長度，不然一個測試都不會產生
  // （後端版 篩選.api.spec.ts 早就這樣修了，畫面版漏改；2026-10-14 IPAM 9 頁全被漏掉才發現）
  const tabs = m.config.tabs && Object.keys(m.config.tabs).length ? Object.keys(m.config.tabs) : ['(本頁)'];
  // 沒有進階篩選面板的頁（網段管理、個人IP配發狀態查詢、納管網段配發狀態）畫面上無從篩起，只有後端版能驗；
  // 冒煙測試早就這樣跳過，畫面版漏了，每輪 8 支「這一頁沒有進階篩選」（2026-10-28）
  // 11-20 使用者：沒有進階篩選的頁還是可以測——有前端「關鍵字」框的就測關鍵字；連關鍵字框都沒有的，
  // 留一支跳過說明原因（不然選這頁會 0 支測試、Playwright 回 No tests found，流程誤判成失敗）
  if (!m.config.filterOpener) {
    const kw = m.keyword;
    test.describe(`${m.name}（畫面）`, () => {
      if (!kw) {
        test('沒有畫面篩選', () => { test.skip(true, '這頁畫面上沒有進階篩選、也沒有關鍵字框，只有後端版能驗'); });
        return;
      }
      // 搜尋框：頁面物件記的提示字，或改版後的「搜尋 <欄名>」（納管網段配發狀態 11-20 實測已改成「搜尋 Network Class」）
      // 是後端搜尋（例：tree/?network=10.0.5），所以等查詢回來再讀表格；樹狀表只檢查最底層列（上層 10.x.x.x 是彙總列）
      const search = async (page: Page, value: string) => {
        const names = [kw.placeholder, ...(kw.column ? [`搜尋 ${kw.column}`] : [])];
        const box = page.getByRole('textbox').filter({ visible: true }).and(page.locator(names.map((n) => `[placeholder="${n}"], [aria-label="${n}"]`).join(', '))).first();
        // 頁面物件沒錄到列表 API（listApi 是 null）時不能 split（11-24 12 支 null.split）：改等網路安靜
        const api = m.config.listApi?.split('?')[0];
        const done = api
          ? page.waitForResponse((r) => r.url().includes(api) && r.request().method() === m.listMethod, { timeout: 30_000 }).catch(() => null)
          : Promise.resolve().then(() => page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => null));
        await box.fill(value);
        await box.press('Enter');
        await done;
        await page.waitForTimeout(500);
      };
      const leafRows = (rows: string[][]) => rows.filter((r) => !/\.x(\.|\s|$)/i.test(r[0] ?? ''));
      test.beforeEach(async ({}, testInfo) => { const why = await precheck(m, '(本頁)', String(testInfo.project.use.baseURL)); test.skip(!!why, why); });
      test(`關鍵字 × 表格裡的值`, async ({ page }) => {
        const p = new ListPage(page, m.config);
        await p.開啟();
        const rows = await p.讀取資料列();
        test.skip(rows.length === 0, '目前沒有資料');
        const heads = await p.讀取表頭();
        const idx = kw.column ? Math.max(0, heads.indexOf(kw.column)) : 0;
        const value = leafRows(rows).map((r) => (r[idx] ?? '').trim().split(/\s+/)[0]).find(Boolean);
        test.skip(!value, '表格裡找不到可以拿來搜尋的值');
        await search(page, value!);
        const after = leafRows(await p.讀取資料列());
        expect(after.length, `用表格裡真實存在的值「${value}」搜尋，至少要有 1 筆`).toBeGreaterThanOrEqual(1);
        for (const r of after) expect((r[idx] ?? '').toLowerCase(), `每一列的「${kw.column ?? '第一欄'}」都要包含「${value}」`).toContain(value!.toLowerCase());
      });
      test(`關鍵字 × 不存在的值`, async ({ page }) => {
        const p = new ListPage(page, m.config);
        await p.開啟();
        test.skip((await p.讀取資料列()).length === 0, '目前沒有資料');
        await search(page, 'ZZ_不存在_9f3k2');
        expect(await p.讀取資料列(), '搜一個不存在的值應該是 0 筆').toHaveLength(0);
      });
    });
    continue;
  }

  test.describe(`${m.name}（畫面）`, () => {
    // 開跑前檢查套用到這頁所有測試（逐欄位、種子精確、不存在的值）：測試名稱開頭就是頁籤
    test.beforeEach(async ({}, testInfo) => {
      const tab = tabs.find((t) => testInfo.title.startsWith(`${t} ×`)) ?? '(本頁)';
      const why = await precheck(m, tab, String(testInfo.project.use.baseURL));
      test.skip(!!why, why);
    });
    for (const tab of tabs) {
      for (const f of OWN.has(m.name) ? [] : m.fields) {
        test(`${tab} × ${f.label}`, async ({ page }, testInfo) => {
          const p = new ListPage(page, m.config);
          await p.開啟();
          if (tab !== '(本頁)') await p.切換分頁(tab);

          const heads = await p.讀取表頭();
          // 篩選欄位名稱常是輸入框提示字（「請輸入 IP」），表格欄名是「IP」：拿掉「請輸入／請選擇」再對（11-24 使用者）
          const col = columnOf(heads, f.label);
          test.skip(!col, `「${tab}」的表格沒有「${f.label}」欄，畫面無法逐列檢查（後端版有驗）`);
          const before = await p.讀取總筆數();
          test.skip(before === 0, `「${tab}」目前沒有資料`);
          const column = (await p.讀取欄位值(col!)).map((s) => s.trim()).filter(Boolean);
          test.skip(column.length === 0, `「${col}」這一欄全是空的`);

          // 篩選值優先用種子的值（11-25 使用者：盡量用種子查），種子這欄是空的／這頁沒種子才退回表格第一列
          const seedVals = (await seedsOf(m, tab, String(testInfo.project.use.baseURL)))
            .map((r) => { const c = f.param ? cellOf(r, lookupOf(f.param).field) : undefined; return String((Array.isArray(c) ? c[0] : c) ?? '').trim(); })
            .filter(Boolean);
          test.info().annotations.push({ type: '篩選值來源', description: seedVals.length ? '種子' : '表格第一列（這頁籤沒有種子或種子這欄是空的）' });
          let value: string;
          if (f.kind === 'select') {
            const options = (await p.讀取下拉選項(f.label)).map((o) => o.replace(/\(.*\)$/, '').trim());
            const hit = [...seedVals, ...column].map((c) => c.replace(/\(.*\)$/, '').trim()).find((c) => options.includes(c));
            test.skip(!hit, `表格裡「${f.label}」的值都不在下拉選項中`);
            value = hit!;
            await p.篩選下拉(f.label, value);
          } else {
            value = seedVals[0] ?? column[0];
            await p.篩選文字(f.label, value);
          }

          const after = await p.讀取總筆數();
          expect(after, '用表格裡真實存在的值篩，至少要有 1 筆').toBeGreaterThanOrEqual(1);
          expect(after, '篩選後筆數不能比篩選前多').toBeLessThanOrEqual(before);
          for (const cell of await p.讀取欄位值(col!)) {
            expect(cell.toLowerCase(), `每一列的「${col}」都要包含「${value}」`).toContain(value.toLowerCase());
          }

          await p.移除全部篩選();
          expect(await p.讀取總筆數(), '移除篩選後筆數要恢復').toBe(before);
        });
      }

      // ── 種子精確（契約_篩選用種子精確檢查.md，11-20 使用者：畫面版也要）──
      // 種子由後端 API 找（跟後端版同一套標記）；畫面只負責「用種子的值篩」：畫面篩出的筆數＝後端同條件的筆數。
      // 該出現哪幾筆、別頁籤種子有沒有混進來，後端版已逐筆驗過；畫面版驗「畫面送出的篩選跟後端一致」。
      // 11-20 第一版改過：畫面只能在表格有的欄位打標記找種子，11 頁找不到、4 頁誤判混進來
      test(`${tab} × 種子精確`, async ({ page }, testInfo) => {
        const why = externalReason(m.config.path, tab);
        test.skip(!!why, `需要外部資料：${why}`);
        // IPAM 限流：平行跑時常要等 30～60 秒才放行，時間給 3 倍（11-20 整輪 4 支逾時）
        test.slow(/^\/ipam/.test(m.config.path));
        test.skip(!m.config.listApi || !m.fields.some((f) => f.param), '頁面物件沒有後端篩選欄位，種子精確不適用');
        const api = await ListApi.create({ baseURL: String(testInfo.project.use.baseURL), storageStatePath: AUTH_FILE, listApi: m.config.listApi!, statusParam: m.config.statusParam, listBody: m.listMethod === 'POST' ? m.listBody : undefined });
        try {
          const status = tab === '(本頁)' ? '' : String((m.config.tabs as any)?.[tab] ?? '');
          const base: Record<string, string> = status && m.config.statusParam ? { [m.config.statusParam]: status } : {};
          const seeds = await findSeedsApi(api, m, base);
          expect(seeds.length, `「${m.name} › ${tab}」後端找不到種子，也沒寫在 scripts/seed_external_pages.txt：要補種子，或寫「需要外部資料」的原因`).toBeGreaterThan(0);
          const p = new ListPage(page, m.config);
          await p.開啟();
          if (tab !== '(本頁)') await p.切換分頁(tab);
          let checked = 0;
          // 畫面最後一次查清單的請求：參數用 URL 物件取（只解一次碼；11-20 Critic：先 decode 再 URLSearchParams 會把 + 當空白），方法另外記
          let last: { method: string; params: URLSearchParams; body: string; text: string } | null = null;
          const onReq = (r: any) => {
            if (!r.url().includes(m.config.listApi!)) return;
            const u = new URL(r.url());
            last = { method: r.method(), params: u.searchParams, body: r.postData() || '', text: decodeURIComponent(u.pathname + u.search) + (r.postData() ? ' ' + String(r.postData()).slice(0, 300) : '') };
          };
          page.on('request', onReq);
          for (const f of m.fields) {
            if (!f.param) continue;
            const { field } = lookupOf(f.param);
            const cands = [...new Set(seeds.map((r) => { const c = cellOf(r, field); return String((Array.isArray(c) ? c[0] : c) ?? '').trim(); }).filter((x) => x && !x.includes("'")))].slice(0, 3);
            let options: string[] | null = null;
            let done = false;
            // 最多試 3 個種子值：畫面會自帶前提（只看已配發、選中的部門…），挑到不在範圍內的種子就換下一個（11-20 第三版 5 支假失敗）
            for (const v of cands) {
              if (f.kind === 'select') {
                options ??= (await p.讀取下拉選項(f.label)).map((o) => o.replace(/\(.*\)$/, '').trim());
                if (!options.includes(v)) continue; // 後端值是代碼、畫面是中文名稱的對不上，不猜
                await p.篩選下拉(f.label, v);
              } else await p.篩選文字(f.label, v);
              const req = last as typeof last;
              const sent = req?.text ?? '（沒攔到請求）';
              const post = req?.method === 'POST';
              // 後端用「畫面實際送的同一組條件」查：畫面會自帶這頁的前提（PGW 選中的那台、SD 的部門、盤點單、只看已配發…）
              const ctx: Record<string, string> = {};
              if (req && !post) for (const [k, val] of req.params) if (!['page', 'size', 'ordering'].includes(k) && val !== '') ctx[k] = val;
              // POST（agg-query）的條件在請求內容裡：只確認值有送出、後端照舊只拿篩選參數比
              const sentKey = post ? (req!.body.includes(v) ? f.param : undefined) : Object.keys(ctx).find((k) => ctx[k] === v);
              const backend = () => (post ? api.count({ ...base, [f.param!]: v }) : api.count(ctx));
              const want = await backend();
              if (!want && v !== cands.at(-1)) { await p.移除全部篩選(); continue; }
              if (sentKey && sentKey !== f.param) test.info().annotations.push({ type: '參數名不同', description: `${f.label}：畫面送 ${sentKey}，頁面物件寫 ${f.param}` });
              await test.step(`${f.label}=「${v}」：畫面筆數＝後端（${want} 筆）`, async () => {
                expect(sentKey, `畫面篩「${f.label}」=「${v}」，但送出的查詢裡沒有這個值：${sent}`).toBeTruthy();
                // 後端真的有吃畫面送的參數（11-20 Critic：參數名送錯、後端忽略時，畫面＝後端＝沒篩的總數，會恆真）：
                // 同前提下換成不存在的值，筆數要比沒篩的少；後端拒收（400 格式檢查）也算有吃
                if (!post && sentKey) {
                  const rest = Object.fromEntries(Object.entries(ctx).filter(([k]) => k !== sentKey));
                  const all = await api.count(rest);
                  const bogus = /ip|network|subnet|address/i.test(sentKey) ? '198.18.255.254' : 'ZZ_不存在_9f3k2';
                  // 驗收用：SEED_EXACT_SELFTEST=1 改成後端不認得的參數名，這條必須變紅
                  const key = process.env.SEED_EXACT_SELFTEST ? 'zz_selftest_ignored' : sentKey;
                  const none = await api.count({ ...rest, [key]: bogus }).catch(() => -1);
                  expect(none < all || all === 0, `後端好像沒套用畫面送的參數 ${sentKey}：沒篩 ${all} 筆、篩不存在的值還是 ${none} 筆`).toBe(true);
                }
                if (!want) { test.info().annotations.push({ type: '種子不在畫面範圍', description: `${f.label}：試了 ${cands.length} 個種子值，畫面預設條件下都是 0 筆（${sent}）` }); return; }
                // 畫面數字會晚一點更新、共用環境也可能有人剛好新增一筆：畫面減後端在 15 秒內等到 0（第三版 20≠1、2099≠2100）
                await expect.poll(async () => (await p.讀取總筆數()) - (await backend()), { timeout: 15000, message: `畫面篩「${f.label}」=「${v}」的筆數要跟後端同條件一樣；畫面送的是 ${sent}` }).toBe(0);
              });
              await p.移除全部篩選();
              done = true;
              break;
            }
            if (done) checked++;
          }
          page.off('request', onReq);
          // 一個欄位都沒比到：不能顯示綠（11-20 Critic）
          test.skip(checked === 0, `「${tab}」後端有 ${seeds.length} 筆種子，但沒有一個篩選欄位能用種子值比對（下拉值對不上、值含單引號…）`);
          test.info().annotations.push({ type: '種子', description: `「${tab}」後端找到 ${seeds.length} 筆種子，畫面比對 ${checked} 個欄位` });
        } finally { await api.dispose(); }
      });

      const firstText = m.fields.find((f) => f.kind === 'text');
      if (firstText && !OWN.has(m.name)) {
        test(`${tab} × 不存在的值`, async ({ page }) => {
          const p = new ListPage(page, m.config);
          await p.開啟();
          if (tab !== '(本頁)') await p.切換分頁(tab);
          // IP／網段類欄位後端會檢查格式（亂碼回 400，IPAM Loopback 2026-10-14），改用「格式正確但不存在」的 IP（保留給測試用的 198.18.0.0/15）
          const missing = /IP|網段|Address|Subnet/i.test(firstText.label) ? '198.18.255.254' : 'ZZ_不存在_9f3k2';
          await p.篩選文字(firstText.label, missing);
          expect(await p.讀取總筆數(), '篩一個不存在的值應該是 0 筆').toBe(0);
          expect(await p.讀取資料列()).toHaveLength(0);
        });
      }
    }
  });
}
