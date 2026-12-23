// 每頁獨立的畫面版篩選測試（11-26 試點：IP配發申請、資產負責人核可、帳號管理）共用的「動作＋檢查」。
// 這裡不猜任何東西：篩哪個欄位、對表格哪一欄、用什麼值，都由每頁的 spec 明寫後傳進來。
// 共用模板 篩選.ui.spec.ts 的問題是用名稱猜欄位、猜不到就跳過（11-25：53 支跳過裡 6 支是猜錯）。
import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ListPage, type ListPageConfig } from '../../../../pom/lib/ListPage';
import { ListApi } from '../../../../pom/lib/ListApi';
import { cellOf, externalReason, lookupOf } from '../../../../pom/lib/models';
import { 明細檢查, type 明細欄位 } from './_明細';
import { 對不上 } from '../../../../pom/lib/對不上';
import { 名稱樣式 } from '../../../../pom/lib/同名';
import { 勾選切換檢查, 面板下拉檢查, 階層請求檢查 } from './_面板';

const AUTH_FILE = path.resolve(__dirname, '../../../../playwright/.auth/agents-admin.json');
const SEED_REC = path.resolve(__dirname, '../../../../state/seed_asset.json');

/** 一個篩選欄位的寫法：表格欄＝篩完要逐列比對的欄（可以多欄，任一欄包含就算）；null＝畫面上沒有，原因寫在「原因」 */
export type 欄位 =
  | { 種類: '文字' | '下拉'; 表格欄: string | string[]; 頁籤?: string[]; 說明?: string }
  | { 種類: '文字' | '下拉' | '勾選' | '日期' | '階層下拉'; 表格欄: null; 原因: string }
  /** 日期欄位：表格欄＝篩完每一列的日子要在範圍內的那欄（申請時間 → 建立時間 這種是實測對出來的）。見 日期檢查 */
  | { 種類: '日期'; 表格欄: string; 頁籤?: string[]; 說明?: string }
  /** 階層下拉（標籤）：表格沒有標籤欄，值從後端回應欄位（tags_list）挑；表格欄＝認那一列用的欄（IP），認列回應欄位＝它在回應裡的名字（ip）。見 階層檢查 */
  | 階層欄位
  /** 表格上沒有這欄、值只在明細（查詢申請IP）：篩種子這筆的值，結果要含種子的單號（表格欄＝單號那欄）。見 種子單檢查 */
  | 種子單欄位
  /** 面板上沒有標題、頁面物件也沒錄的下拉（狀態、一級維運…，畫面上只看到預設值）：用第幾格認，選完篩選標籤要出現「名稱：」。見 無標題下拉檢查 */
  | 無標題下拉欄位
  /** 面板勾選框（頁面物件沒錄的）：用第幾格認，切換後查詢要變、筆數往對的方向變、切回來恢復。見 勾選切換檢查 */
  | 勾選欄位
  /** 面板上頁面物件沒錄的下拉（名稱是畫面上的預設值）：執行時挑一個有資料的選項。見 面板下拉檢查 */
  | 面板下拉欄位
  /** 階層下拉、表格沒有欄可以認列（資產CPE查詢 部門樹）：找後端有資料的完整路徑，驗請求帶它、畫面筆數＝後端。見 階層請求檢查 */
  | 階層請求欄位
  /** 值在點某一格打開的明細視窗裡（資產CPE查詢的 IP）。見 _明細.ts */
  | 明細欄位;

export type 無標題下拉欄位 = {
  種類: '無標題下拉';
  /** 篩選面板裡第幾個 .el-form-item（從 0 數；11-27 實測）。選完會用篩選標籤的名稱確認沒點錯格 */
  第幾格: number;
  /** 要留下的選項（多選＝只留這些，其他取消；單選＝點第一個） */
  選: string[];
  /** 篩完每一列這欄要是「選」其中之一（開頭相同就算；表格沒有對應欄就不給，改靠 請求含） */
  表格欄?: string;
  /** 送出的列表請求（網址＋POST 內容）要包含的字（前端篩選頁不給） */
  請求含?: string;
  頁籤?: string[];
  說明?: string;
};

export type 階層欄位 = { 種類: '階層下拉'; 表格欄: string; 回應欄位: string; 認列回應欄位: string; 頁籤?: string[]; 說明?: string };
export type 種子單欄位 = { 種類: '種子單'; 參數: string; 單號參數: string; 表格欄: string; 頁籤?: string[]; 說明?: string };
/** 第幾格＝篩選面板裡第幾個 .el-form-item（從 0 數，實測 篩選對應.spec.ts 的面板順序） */
export type 勾選欄位 = { 種類: '勾選'; 第幾格: number; 表格欄?: undefined; 頁籤?: string[]; 說明?: string };
export type 面板下拉欄位 = { 種類: '面板下拉'; 第幾格: number; 表格欄?: undefined; 頁籤?: string[]; 說明?: string };
export type 階層請求欄位 = { 種類: '階層下拉'; 驗請求: true; 表格欄?: undefined; 頁籤?: string[]; 說明?: string };

export const 不存在的值 = 'ZZ_不存在_9f3k2';

/**
 * 辦公室「篩選」頁籤選了幾頁（FILTER_PAGES，頁名「、」分隔）：工單帶的是模組資料夾，這裡只讓選到的頁產生測試。
 * 沒給＝全部（每輪 run_round 跑整個 _data）。
 */
export function 要跑(頁名: string): boolean {
  const fp = (process.env.FILTER_PAGES || '').split(/[、,]/).map((s) => s.trim()).filter(Boolean);
  return !fp.length || fp.includes(頁名);
}

/**
 * 篩完等畫面穩定：「共 N 列」和表格列數連續兩次（間隔 400ms）一樣才往下，最多 6 秒。
 * POST 查詢頁（個人IP資產查詢 agg-query）的回應沒有 page.totalResources，ListPage 的「等總筆數跟上」不會等，
 * 〔實測 11-26〕篩二級維運後馬上讀到 0 列（其實 3 筆）
 */
export async function 等畫面穩定(p: ListPage) {
  const read = async () => `${await p.讀取總筆數().catch(() => -1)}|${(await p.讀取資料列().catch(() => [])).length}`;
  await p.page.waitForTimeout(600); // 剛篩完那一刻兩次讀到的可能都是舊畫面
  let last = await read();
  for (let i = 0; i < 15; i++) {
    await p.page.waitForTimeout(400);
    const now = await read();
    if (now === last) return;
    last = now;
  }
}

/**
 * 有記單號的種子（state/seed_asset.json，scripts/seed/seed_asset.mjs 寫）：用單號向後端拿整筆，給逐欄測試挑篩選值。
 * 找不到＝種子沒建／被重置：回 null，測試紅（要補種子），不退回拿表格第一列（那樣驗不到種子）。
 */
export async function 種子資料(cfg: ListPageConfig, 頁籤: string, 單號參數: string, baseURL: string): Promise<Record<string, unknown> | null> {
  let rec: any;
  try { rec = JSON.parse(fs.readFileSync(SEED_REC, 'utf8')).單; } catch { return null; }
  const kind = Object.keys(rec || {}).find((k) => cfg.listApi?.replace(/\/$/, '').endsWith('/' + k));
  const status = String((cfg.tabs as Record<string, string>)[頁籤] ?? '');
  const 單號 = kind && rec[kind][status]?.單號;
  if (!單號) return null;
  const api = await ListApi.create({ baseURL, storageStatePath: AUTH_FILE, listApi: cfg.listApi!, statusParam: cfg.statusParam ?? undefined });
  try {
    const rows = (await api.query({ [cfg.statusParam!]: status, [單號參數]: 單號 }, 1, 5)).results;
    return rows.find((r) => String(cellOf(r, lookupOf(單號參數).field)) === 單號) ?? null;
  } finally { await api.dispose(); }
}

/** 種子這筆、這個篩選參數對應的值（巢狀欄位、陣列取第一個） */
export function 種子值(row: Record<string, unknown>, 參數: string): string {
  const c = cellOf(row, lookupOf(參數).field);
  return String((Array.isArray(c) ? c[0] : c) ?? '').trim();
}

/**
 * 逐欄位檢查：用 值 篩 欄位 → 至少 1 筆、不比篩選前多、每一列的表格欄（任一欄）都包含值 → 移除篩選後筆數恢復。
 * 規則型斷言，不寫死筆數（測試分層策略：斷言不綁資料版本）。
 */
export async function 逐欄檢查(page: Page, cfg: ListPageConfig, o: { 頁籤?: string; 欄位: string; 種類: '文字' | '下拉'; 表格欄: string | string[]; 值: string }) {
  const p = new ListPage(page, cfg);
  await p.開啟();
  if (o.頁籤) await p.切換分頁(o.頁籤);
  const heads = await p.讀取表頭(o.表格欄);
  const cols = [o.表格欄].flat();
  // 表頭對不上＝頁面改版或缺陷：中斷、開卡問（12-16 篩選也邊跑邊修；回答改版會重新實測這頁、重產測試）
  for (const c of cols) if (heads.length && !heads.includes(c)) await 對不上(page, { page: cfg.path, where: '篩選', item: c, what: '表格欄' }, { heads });
  // 前端篩選頁（帳號管理）開頁時「共 N 列」先是 0、資料畫完才變：等到有數字再讀（11-26 試點讀到 0）
  await expect.poll(() => p.讀取總筆數(), { timeout: 15_000, message: `「${o.頁籤 ?? '本頁'}」要有資料（種子在才測得到）` }).toBeGreaterThan(0);
  const before = await p.讀取總筆數();
  const 篩選前列數 = (await p.讀取資料列()).length;

  if (o.種類 === '下拉') await p.篩選下拉(o.欄位, o.值);
  else await p.篩選文字(o.欄位, o.值);
  await 等畫面穩定(p);

  const after = await p.讀取總筆數();
  expect(after, `用種子的值「${o.值}」篩，至少要有 1 筆`).toBeGreaterThanOrEqual(1);
  expect(after, '篩選後筆數不能比篩選前多').toBeLessThanOrEqual(before);
  const idx = cols.map((c) => heads.indexOf(c));
  const want = o.值.toLowerCase();
  const rows = await p.讀取資料列();
  // 只看「共 N 列」不夠：帳號管理篩選面板壞掉時表格變空、總數還寫 477，逐列檢查 0 列等於沒查（11-26 試點假綠燈）
  expect(rows.length, `用種子的值「${o.值}」篩，表格至少要有 1 列（畫面寫共 ${after} 列）`).toBeGreaterThanOrEqual(1);
  // 篩選前是滿頁、篩完列數變少＝結果只有這一頁：「共 N 列」要等於表格列數。
  // 〔實測 11-26〕帳號管理篩選面板只篩畫面上那 30 列、總數不更新（第 2 頁的帳號篩不到）：跟資料無關地抓這種問題
  if (before > 篩選前列數 && rows.length < 篩選前列數) expect(after, `篩完表格只剩 ${rows.length} 列，「共 N 列」卻寫 ${after}：總數沒跟著篩選更新，或只篩了畫面上這一頁`).toBe(rows.length);
  for (const row of rows) {
    const cells = idx.map((i) => (row[i] ?? '').trim());
    expect(cells.some((c) => c.toLowerCase().includes(want)), `每一列的「${cols.join('／')}」${cols.length > 1 ? '任一欄' : ''}都要包含「${o.值}」：${cells.join('｜')}`).toBe(true);
  }

  await p.移除全部篩選();
  expect(await p.讀取總筆數(), '移除篩選後筆數要恢復').toBe(before);
}

/**
 * 表格上看不到值的欄位（查詢申請IP：IP 在單子明細裡）：拿這個頁籤的種子單、用它自己的值（RevokeIPs 第一個）篩 →
 * 前端送出的請求帶 參數=值、結果至少 1 筆、表格「單號那欄」有種子的單號；後端這頁籤筆數不多（≤1000）時，
 * 再跟後端不帶條件的全部資料比：畫面筆數＝含這個值的單數，畫面上每張單都真的含這個值 → 移除篩選後筆數恢復。
 * 〔實測 11-26〕IP回收申請 申請中 填 10.99.1.5 → GET ?revoke_ip=10.99.1.5，只剩 R20261120-00001
 */
export async function 種子單檢查(page: Page, cfg: ListPageConfig, o: { 頁籤?: string; 欄位: string } & Omit<種子單欄位, '種類'>, baseURL: string) {
  const seed = await 種子資料(cfg, o.頁籤 ?? '', o.單號參數, baseURL);
  expect(seed, `「${o.頁籤 ?? '本頁'}」的種子不見了：跑 node scripts/seed/seed_asset.mjs 補種子`).toBeTruthy();
  const 值 = 種子值(seed!, o.參數);
  const 單號 = 種子值(seed!, o.單號參數);
  expect(值, `「${o.頁籤 ?? '本頁'}」種子的「${o.欄位}」（${o.參數} → ${lookupOf(o.參數).field}）是空的：種子要補這欄，或頁面 metadata「補參數.回應欄位」寫錯`).not.toBe('');

  const p = new ListPage(page, cfg);
  await p.開啟();
  if (o.頁籤) await p.切換分頁(o.頁籤);
  const heads = await p.讀取表頭(o.表格欄);
  expect(heads, `表格要有「${o.表格欄}」欄（spec 寫的對應）；畫面表頭：${heads.join('、')}`).toContain(o.表格欄);
  const before = await p.讀取總筆數();

  const sent: URL[] = [];
  const onReq = (r: { url(): string }) => { if (r.url().includes(cfg.listApi)) sent.push(new URL(r.url())); };
  page.on('request', onReq);
  await p.篩選文字(o.欄位, 值);
  await 等畫面穩定(p);
  page.off('request', onReq);
  // 參數對不對由畫面實際送出的請求驗（頁面物件這欄參數是 null，篩選文字等的是任何一次列表查詢）
  expect(sent.some((u) => u.searchParams.get(o.參數) === 值), `篩「${值}」，前端送出的列表請求要帶 ${o.參數}=${值}；實際送出：${sent.map((u) => u.search).join(' ｜ ') || '（沒有）'}`).toBe(true);

  const after = await p.讀取總筆數();
  expect(after, `用種子的值「${值}」篩，至少要有 1 筆`).toBeGreaterThanOrEqual(1);
  expect(after, '篩選後筆數不能比篩選前多').toBeLessThanOrEqual(before);
  const codes = await p.讀取欄位值(o.表格欄);
  expect(codes.map((c) => c.trim()), `篩「${值}」，結果要有種子單 ${單號}`).toContain(單號);

  // 跟後端不帶條件的資料比（不拿同一個篩選參數驗自己）：筆數不多才整批抓
  const status = o.頁籤 ? String((cfg.tabs as Record<string, string>)[o.頁籤] ?? '') : '';
  const api = await ListApi.create({ baseURL, storageStatePath: AUTH_FILE, listApi: cfg.listApi!, statusParam: cfg.statusParam ?? undefined });
  try {
    const base = status && cfg.statusParam ? { [cfg.statusParam]: status } : {};
    const total = await api.count(base);
    if (total <= 1000) {
      const { field, matches } = lookupOf(o.參數);
      const codeField = lookupOf(o.單號參數).field;
      const all = (await api.query(base, 1, total)).results as Record<string, unknown>[];
      const want = new Set(all.filter((r) => matches(cellOf(r, field), 值)).map((r) => String(cellOf(r, codeField))));
      expect(after, `後端這頁籤含「${值}」的單有 ${want.size} 張（${[...want].slice(0, 5).join('、')}），畫面篩出 ${after} 筆`).toBe(want.size);
      const extra = codes.map((c) => c.trim()).filter((c) => !want.has(c));
      expect(extra, `這幾張單沒有「${值}」，不該篩出來`).toEqual([]);
    } else test.info().annotations.push({ type: '只驗種子', description: `「${o.頁籤}」有 ${total} 筆，沒整批跟後端比` });
  } finally { await api.dispose(); }

  await p.移除全部篩選();
  expect(await p.讀取總筆數(), '移除篩選後筆數要恢復').toBe(before);
}

/** 表格格子裡的日子 → YYYY-MM-DD（「2026/11/20 13:45」→ 2026-11-20）；不像日期回空字串 */
export function 日子(cell: string): string {
  const m = /(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/.exec(cell || '');
  return m ? `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}` : '';
}

/**
 * 日期欄位（契約_畫面版日期標籤篩選.md，Q1 使用者同意）：拿表格欄第一列（種子列優先）那天當起訖 →
 * 那一列要找得到、每一列的表格欄都是那天、前端送出的請求帶了含那天的參數（記在 annotation）→ 移除後筆數恢復。
 * 前端篩選頁（登入(出)紀錄）沒有請求可看，只驗畫面。這頁籤第一頁的表格欄都沒有日期＝沒資料可篩，跳過寫原因。
 * 〔實測 11-26〕協辨單管理選一天，前端同時送「只有 __gte」和「__gte＋__lte」兩個查詢，慢回來的蓋掉 → 畫面是整個月：這裡會紅
 */
export async function 日期檢查(page: Page, cfg: ListPageConfig, o: { 頁籤?: string; 欄位: string; 表格欄: string }) {
  const p = new ListPage(page, cfg);
  await p.開啟();
  if (o.頁籤) await p.切換分頁(o.頁籤);
  const heads = await p.讀取表頭(o.表格欄);
  expect(heads, `表格要有「${o.表格欄}」欄（spec 寫的對應）；畫面表頭：${heads.join('、')}`).toContain(o.表格欄);
  await expect.poll(() => p.讀取總筆數(), { timeout: 15_000, message: `「${o.頁籤 ?? '本頁'}」要有資料` }).toBeGreaterThan(0);
  const before = await p.讀取總筆數();
  const i = heads.indexOf(o.表格欄);
  const first = (await p.讀取資料列()).sort((a, b) => Number(SEED_RE.test(b.join(' '))) - Number(SEED_RE.test(a.join(' '))));
  const row = first.find((r) => 日子(r[i] ?? ''));
  test.skip(!row, `「${o.頁籤 ?? '本頁'}」第一頁的「${o.表格欄}」都沒有日期（這狀態的單還沒有這個時間），篩不了`);
  const day = 日子(row![i]!);
  // 認那一列用第一個有字、不是日期的欄（申請序號、表單編號…）
  const k = row!.findIndex((c, j) => j !== i && c.trim() && !日子(c) && !/^\d{1,3}$/.test(c.trim()));
  const id = k >= 0 ? row![k]!.trim() : '';

  const sent: URL[] = [];
  const onReq = (r: { url(): string }) => { if (cfg.listApi && r.url().includes(cfg.listApi)) sent.push(new URL(r.url())); };
  page.on('request', onReq);
  await p.篩選日期(o.欄位, day, day);
  await 等畫面穩定(p);
  page.off('request', onReq);

  const after = await p.讀取總筆數();
  const rows = await p.讀取資料列();
  expect(after, `選「${day}」當起訖（第一列的${o.表格欄}），至少要有 1 筆`).toBeGreaterThanOrEqual(1);
  expect(after, '篩選後筆數不能比篩選前多').toBeLessThanOrEqual(before);
  if (id) expect(rows.map((r) => r[k]!.trim()), `選「${day}」，拿來取日期的那一列（${heads[k]}＝${id}）要找得到`).toContain(id);
  const out = rows.map((r) => r[i] ?? '').filter((c) => 日子(c) !== day);
  expect(out, `選「${day}」當起訖，每一列的「${o.表格欄}」都要是 ${day}（畫面共 ${after} 筆）`).toEqual([]);
  if (cfg.listApi && !cfg.frontendFilter) {
    const ps = [...new Set(sent.flatMap((u) => [...u.searchParams].filter(([, v]) => v.includes(day)).map(([kk]) => kk)))];
    expect(ps, `前端送出的列表請求要帶含 ${day} 的日期參數；實際送出：${sent.map((u) => u.search).join(' ｜ ') || '（沒有）'}`).not.toEqual([]);
    test.info().annotations.push({ type: '日期參數', description: `${o.欄位}：${ps.join('、')}` });
  }

  await p.移除全部篩選();
  expect(await p.讀取總筆數(), '移除篩選後筆數要恢復').toBe(before);
}

/**
 * 無標題下拉（11-27）：面板上沒有標題、頁面物件沒錄的下拉（RAS Token管理 狀態、IPAM 狀態〔多選、預設勾兩個〕、IP資產指派/回收 使用狀態…）。
 * 用第幾格認 → 選好「選」（多選把其他勾掉）→ 按「確認」→ 篩選標籤要有「名稱：」（認錯格會紅）→
 * 請求要含「請求含」、每一列「表格欄」要是選的值。篩完 0 列＝這個狀態目前沒有資料，跳過寫原因（請求、標籤已經驗過）。
 */
export async function 無標題下拉檢查(page: Page, cfg: ListPageConfig, o: { 頁籤?: string; 名稱: string } & Omit<無標題下拉欄位, '種類'>) {
  const p = new ListPage(page, cfg);
  await p.開啟();
  if (o.頁籤) await p.切換分頁(o.頁籤);
  await 等畫面穩定(p);
  const heads = await p.讀取表頭(o.表格欄);
  if (o.表格欄) expect(heads, `表格要有「${o.表格欄}」欄；畫面表頭：${heads.join('、')}`).toContain(o.表格欄);
  const sent: string[] = [];
  const onReq = (r: { url(): string; postData(): string | null }) => { if (cfg.listApi && r.url().includes(cfg.listApi)) sent.push(decodeURIComponent(r.url()) + ' ' + (r.postData() ?? '')); };
  page.on('request', onReq);
  await p.打開篩選();
  const panel = page.getByRole('tooltip').filter({ visible: true }).filter({ has: page.getByRole('button', { name: '確認', exact: true }) }).first();
  const sel = panel.locator('.el-form-item').nth(o.第幾格).locator('.el-select').first();
  await sel.click();
  const dd = page.locator('.el-select-dropdown').filter({ visible: true }).last();
  await dd.waitFor();
  const multi = /is-multiple/.test((await dd.getAttribute('class')) || '') || (await dd.locator('.is-multiple').count()) > 0;
  const items = dd.locator('.el-select-dropdown__item');
  const texts = (await items.allInnerTexts()).map((t) => t.trim());
  for (const v of o.選) expect(texts, `第 ${o.第幾格} 格的下拉要有「${v}」；實際選項：${texts.join('、')}`).toContain(v);
  if (multi) {
    // 先勾要的、再取消不要的（全部取消時有的頁會自己補回預設）
    for (let i = 0; i < texts.length; i++) if (o.選.includes(texts[i]!) && !/is-selected/.test((await items.nth(i).getAttribute('class')) || '')) { await items.nth(i).click(); await page.waitForTimeout(400); }
    for (let i = 0; i < texts.length; i++) if (!o.選.includes(texts[i]!) && /is-selected/.test((await items.nth(i).getAttribute('class')) || '')) { await items.nth(i).click(); await page.waitForTimeout(400); }
    await page.keyboard.press('Escape');
  } else {
    await items.nth(texts.indexOf(o.選[0]!)).click();
  }
  const ok = page.getByRole('button', { name: '確認', exact: true }).filter({ visible: true }).first();
  for (let i = 0; i < 4 && (await panel.isVisible().catch(() => false)); i++) {
    if (await ok.isVisible().catch(() => false)) await ok.click({ timeout: 3000 }).catch(() => {});
    await panel.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
  }
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await 等畫面穩定(p);
  page.off('request', onReq);
  const tags = (await page.locator('.el-tag').allInnerTexts()).map((t) => t.replace(/\s+/g, ''));
  expect(tags.some((t) => new RegExp(`^${名稱樣式(o.名稱)}：`).test(t)), `選完要出現「${o.名稱}：…」篩選標籤（沒有＝第 ${o.第幾格} 格不是這個欄位）；實際標籤：${tags.join('、')}`).toBe(true);
  if (o.請求含) expect(sent.some((x) => x.includes(o.請求含!)), `送出的列表請求要含「${o.請求含}」；實際：${sent.map((x) => x.slice(0, 300)).join(' ｜ ') || '（沒有）'}`).toBe(true);
  const rows = await p.讀取資料列();
  if (o.表格欄) {
    const i = heads.indexOf(o.表格欄);
    test.skip(!rows.length, `「${o.選.join('、')}」目前沒有資料（請求、標籤已驗過）`);
    const bad = rows.map((r) => (r[i] ?? '').trim()).filter((c) => !o.選.some((v) => c.startsWith(v)));
    expect(bad, `選「${o.選.join('、')}」後，每一列的「${o.表格欄}」都要是它（畫面共 ${rows.length} 列）`).toEqual([]);
  }
}

/**
 * 面板勾選框（11-27，帳號管理 帳號類型：主管／員工／管理者）：勾「勾」→ 按「確認」→ 每一列「表格欄」要等於「預期」、筆數不比篩選前多。
 */
export async function 勾選檢查(page: Page, cfg: ListPageConfig, o: { 第幾格: number; 勾: string; 表格欄: string; 預期: string }) {
  const p = new ListPage(page, cfg);
  await p.開啟();
  await expect.poll(() => p.讀取總筆數(), { timeout: 15_000, message: '要有資料' }).toBeGreaterThan(0);
  const before = await p.讀取總筆數();
  const heads = await p.讀取表頭(o.表格欄);
  expect(heads, `表格要有「${o.表格欄}」欄`).toContain(o.表格欄);
  await p.打開篩選();
  const panel = page.getByRole('tooltip').filter({ visible: true }).filter({ has: page.getByRole('button', { name: '確認', exact: true }) }).first();
  await panel.locator('.el-form-item').nth(o.第幾格).locator('.el-checkbox').filter({ hasText: new RegExp(`^\s*${o.勾}\s*$`) }).first().click();
  const ok = page.getByRole('button', { name: '確認', exact: true }).filter({ visible: true }).first();
  for (let i = 0; i < 4 && (await panel.isVisible().catch(() => false)); i++) {
    if (await ok.isVisible().catch(() => false)) await ok.click({ timeout: 3000 }).catch(() => {});
    await panel.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
  }
  await 等畫面穩定(p);
  const after = await p.讀取總筆數();
  const rows = await p.讀取資料列();
  expect(after, `勾「${o.勾}」後至少要有 1 筆`).toBeGreaterThanOrEqual(1);
  expect(after, '篩選後筆數不能比篩選前多').toBeLessThanOrEqual(before);
  const i = heads.indexOf(o.表格欄);
  const bad = rows.map((r) => (r[i] ?? '').trim()).filter((c) => c !== o.預期);
  expect(bad, `勾「${o.勾}」後，每一列的「${o.表格欄}」都要是「${o.預期}」（畫面共 ${after} 筆）`).toEqual([]);
}

/**
 * 階層下拉（標籤，契約 Q2：測到第二層）：後端這頁資料（前 1000 筆）挑一筆有標籤的（兩層的優先）→ 畫面一層一層勾它的標籤 →
 * 前端送出的請求帶完整路徑（非DCN使用/主機內部使用）、篩出來至少 1 筆、那一筆（用 IP 認）在、
 * 列表回應的每一筆標籤都含這個路徑、篩選標籤顯示完整路徑 → 移除後筆數恢復。表格沒有標籤欄，逐列檢查用列表回應。
 * 後端前 1000 筆都沒有標籤（種子建不了標籤）：自己幫列表第一筆加一個（展開列「標籤：＋」→ 勾第一個可勾的標籤 → 儲存），
 * 加了就留著（12-16 使用者：不用拿掉，下次跑後端就挑得到有標籤的資料；不寫死哪一筆，用第一筆）。頁面沒有「標籤：＋」才跳過。
 */
const 展開資料列 = '.el-table__body-wrapper tbody tr:not(:has(> td.el-table__expanded-cell))';

/** 展開第一列 → 按「標籤：＋」開「編輯標籤」→ 打開標籤下拉；回 { 視窗, 列id }，頁面沒有標籤＋回 null */
async function 開編輯標籤(page: Page, p: ListPage, 表格欄: string) {
  const col = (await p.讀取表頭(表格欄)).indexOf(表格欄);
  const row = p.目前區塊().locator(展開資料列).first();
  const 列id = (await row.locator('td').nth(col).innerText()).trim();
  const arrow = row.locator('.el-table__expand-icon');
  if (!(await arrow.count())) return null;
  if (!(await arrow.evaluate((e) => e.classList.contains('el-table__expand-icon--expanded')))) await arrow.click();
  const plus = row.locator('xpath=following-sibling::tr[1]').locator('td.el-table__expanded-cell .tags button');
  if (!(await plus.count())) return null;
  await plus.click();
  // 頁面上還有別的（隱藏）視窗：認有「請選擇標籤」下拉的那個
  const box = page.getByPlaceholder('請選擇標籤').filter({ visible: true }).first();
  await box.locator('xpath=ancestor::div[contains(@class,"el-cascader")][1]').click({ timeout: 15_000 });
  await page.locator('.el-cascader-menu').filter({ visible: true }).first().waitFor({ timeout: 15_000 });
  return { 列id };
}

/** 標籤下拉從第一層往下找第一個可勾的節點，勾它；回路徑（各層名稱） */
async function 勾第一個標籤(page: Page): Promise<string[]> {
  const menus = page.locator('.el-cascader-menu').filter({ visible: true });
  const out: string[] = [];
  for (let lv = 0; lv < 5; lv++) {
    const nodes = menus.nth(lv).locator('.el-cascader-node');
    await nodes.first().waitFor();
    let node: Locator | null = null;
    for (let i = 0, n = await nodes.count(); i < n && !node; i++) {
      const x = nodes.nth(i);
      if (!(await x.locator('.el-checkbox.is-disabled').count()) || (await x.getAttribute('aria-haspopup')) === 'true') node = x;
    }
    out.push((await node!.locator('.el-cascader-node__label').innerText()).trim());
    const 可勾 = !(await node!.locator('.el-checkbox.is-disabled').count());
    if (可勾) { await node!.locator('.el-checkbox').click(); return out; }
    await node!.click(); // 有下一層：點開
  }
  throw new Error(`標籤下拉找不到可勾的節點：${out.join(' › ')}`);
}

/** 「編輯標籤」不是 el-dialog（自訂視窗，有縮小／放大鈕）：照畫面上的字找。點標題收下拉（Esc 會連視窗一起關掉）→ 儲存 → 視窗關掉 */
async function 存標籤(page: Page) {
  await page.getByText('編輯標籤', { exact: true }).filter({ visible: true }).last().click({ timeout: 15_000 });
  const 儲存 = page.getByRole('button', { name: '儲存' }).filter({ visible: true }).last();
  await 儲存.click({ timeout: 15_000 });
  await expect(page.getByText('編輯標籤', { exact: true }).filter({ visible: true })).toHaveCount(0, { timeout: 15_000 });
}

export async function 階層檢查(page: Page, cfg: ListPageConfig, o: { 頁籤?: string; 欄位: string } & Omit<階層欄位, '種類'>, baseURL: string) {
  const status = o.頁籤 ? String((cfg.tabs as Record<string, string>)[o.頁籤] ?? '') : '';
  const api = await ListApi.create({ baseURL, storageStatePath: AUTH_FILE, listApi: cfg.listApi!, statusParam: cfg.statusParam ?? undefined, listBody: listBodyOf(cfg) });
  let row: Record<string, unknown> | undefined;
  let 路徑 = '';
  try {
    const rows = (await api.query(status && cfg.statusParam ? { [cfg.statusParam]: status } : {}, 1, 1000)).results as Record<string, unknown>[];
    const tags = (r: Record<string, unknown>) => { const c = cellOf(r, o.回應欄位); return (Array.isArray(c) ? c : c ? [c] : []).map(String).filter(Boolean); };
    row = rows.find((r) => tags(r).some((t) => t.includes('/'))) ?? rows.find((r) => tags(r).length);
    if (row) 路徑 = tags(row).find((t) => t.includes('/')) ?? tags(row)[0]!;
  } finally { await api.dispose(); }
  let id = row ? String(cellOf(row, o.認列回應欄位) ?? '') : '';

  const p = new ListPage(page, cfg);
  const 開頁 = async () => { await p.開啟(); if (o.頁籤) await p.切換分頁(o.頁籤); };
  await 開頁();
  if (!row) {
    const ed = await 開編輯標籤(page, p, o.表格欄);
    test.skip(!ed, `後端這頁前 1000 筆都沒有標籤（${o.回應欄位}），頁面也沒有「標籤：＋」可以自己加`);
    const 勾的 = await 勾第一個標籤(page);
    await 存標籤(page);
    id = ed!.列id;
    路徑 = 勾的.join('/');
    test.info().annotations.push({ type: '自己加的標籤', description: `${o.表格欄}=${id} 加「${路徑}」（留著，下次直接用）` });
    await 開頁();
  }
  const heads = await p.讀取表頭(o.表格欄);
  expect(heads, `表格要有「${o.表格欄}」欄（認列用）；畫面表頭：${heads.join('、')}`).toContain(o.表格欄);
  const before = await p.讀取總筆數();

  const r = await p.篩選階層(o.欄位, 路徑.split('/'));
  await 等畫面穩定(p);
  const after = await p.讀取總筆數();
  expect(after, `勾「${路徑}」（${o.認列回應欄位}=${id} 的標籤），至少要有 1 筆`).toBeGreaterThanOrEqual(1);
  expect(after, '篩選後筆數不能比篩選前多').toBeLessThanOrEqual(before);
  expect((await p.讀取篩選標籤()).some((t) => t.includes(路徑)), `篩選標籤要顯示完整路徑「${路徑}」：${(await p.讀取篩選標籤()).join('、')}`).toBe(true);
  if (r) {
    // 請求內容裡帶標籤的那個鍵（實測是 tags_in）要是完整路徑
    let body: Record<string, unknown> = {};
    try { body = r.request().postDataJSON() ?? {}; } catch {}
    const q = Object.fromEntries(new URL(r.url()).searchParams);
    const sent = Object.entries({ ...q, ...body }).filter(([k]) => /tag/i.test(k));
    expect(sent.some(([, v]) => ([v].flat() as unknown[]).map(String).includes(路徑)), `前端送出的請求要帶完整路徑「${路徑}」；帶標籤的參數：${JSON.stringify(sent)}`).toBe(true);
    test.info().annotations.push({ type: '標籤參數', description: sent.map(([k, v]) => `${k}=${JSON.stringify(v)}`).join('、') });
    const got = ((await r.json().catch(() => null))?.results ?? []) as Record<string, unknown>[];
    const bad = got.filter((x) => { const c = cellOf(x, o.回應欄位); return !(Array.isArray(c) ? c : [c]).map(String).some((t) => t === 路徑 || t.startsWith(路徑 + '/')); });
    expect(bad.map((x) => `${cellOf(x, o.認列回應欄位)}：${JSON.stringify(cellOf(x, o.回應欄位))}`), `篩出來的每一筆標籤都要含「${路徑}」`).toEqual([]);
  }
  if (after <= 30) expect((await p.讀取欄位值(o.表格欄)).map((c) => c.trim()), `勾「${路徑}」，${o.表格欄}=${id} 那一筆要在`).toContain(id);

  await p.移除全部篩選();
  expect(await p.讀取總筆數(), '移除篩選後筆數要恢復').toBe(before);
}

/** 篩一個不存在的值：總筆數 0、表格沒有資料列 */
export async function 不存在檢查(page: Page, cfg: ListPageConfig, o: { 頁籤?: string; 欄位: string }) {
  const p = new ListPage(page, cfg);
  await p.開啟();
  if (o.頁籤) await p.切換分頁(o.頁籤);
  // IP／網段類欄位後端會檢查格式（亂碼回 400），改用格式正確但不存在的 IP（保留給測試用的 198.18.0.0/15）
  await p.篩選文字(o.欄位, /IP|網段|Address|Subnet/i.test(o.欄位) ? '198.18.255.254' : 不存在的值);
  await 等畫面穩定(p);
  expect(await p.讀取總筆數(), '篩一個不存在的值應該是 0 筆').toBe(0);
  expect(await p.讀取資料列()).toHaveLength(0);
}

const SEED_RE = /QA-SEED|qa-seed|QA-IPAM|qa_|10\.99\.1\.|203\.0\.113\.|198\.51\.100\.|192\.0\.2\.|2001:db8/i;

/** 表格第 i 欄挑一個能拿來篩的值：種子列優先；短的優先（長的多半是描述文字），整欄都長才用長的（12-16 資產CPE查詢 CPE 2.3：cpe:2.3:a:… 每格都超過 40 字） */
function 挑表格值(rows: string[][], i: number): string {
  const cells = [...rows].sort((a, b) => Number(SEED_RE.test(b.join(' '))) - Number(SEED_RE.test(a.join(' '))))
    .map((r) => (r[i] ?? '').trim().split(/\n/)[0]!.trim()).filter((x) => x && /[\p{L}\p{N}]/u.test(x) && !/^(是|否|—|-|N\/A)$/i.test(x));
  return cells.find((x) => x.length <= 40) ?? cells.find((x) => x.length <= 200) ?? '';
}

/**
 * 執行時挑篩選值（不寫死）：GET 列表頁用後端這個頁籤的資料（有種子標記的列優先）；
 * 前端篩選頁／POST 頁／沒參數的用表格這一欄的值（種子優先）。下拉欄位再換成下拉裡真的有的選項。
 */
export async function 取值(page: Page, cfg: ListPageConfig, 頁籤: string | undefined, 名稱: string, 種類: '文字' | '下拉', 表格欄: string | string[], baseURL: string): Promise<string> {
  const param = (cfg.textFields?.[名稱] ?? cfg.selectFields?.[名稱]) || null;
  let 值 = '';
  // 先用畫面表格這一欄看得到的值（種子優先）：頁面常自帶前提條件，後端不帶條件拿的值可能不在畫面範圍（11-26 實測）
  const p0 = new ListPage(page, cfg);
  await p0.開啟();
  if (頁籤) await p0.切換分頁(頁籤);
  await expect.poll(() => p0.讀取總筆數(), { timeout: 15_000 }).toBeGreaterThan(0);
  值 = 挑表格值(await p0.讀取資料列(), (await p0.讀取表頭(表格欄)).indexOf([表格欄].flat()[0]!));
  if (!值 && cfg.listApi && param && cfg.listMethod !== 'POST' && !/\{v\}/.test(param)) {
    const status = 頁籤 ? String((cfg.tabs as Record<string, string>)[頁籤] ?? '') : '';
    const api = await ListApi.create({ baseURL, storageStatePath: AUTH_FILE, listApi: cfg.listApi, statusParam: cfg.statusParam ?? undefined });
    try {
      const rows = (await api.query(status && cfg.statusParam ? { [cfg.statusParam]: status } : {}, 1, 200)).results as Record<string, unknown>[];
      const v = (r: Record<string, unknown>) => 種子值(r, param);
      值 = v(rows.find((r) => v(r) && SEED_RE.test(JSON.stringify(r))) ?? {}) || v(rows.find((r) => v(r)) ?? {});
    } finally { await api.dispose(); }
  }
  if (種類 === '下拉') {
    const opts = (await p0.讀取下拉選項(名稱)).map((o) => o.replace(/\(.*\)$/, '').trim()).filter(Boolean);
    // 表格顯示「帳號(顯示名稱)」：先比括號前的帳號（11-26：admin(danielhtlin) 用 includes 誤選到另一個叫 danielhtlin 的帳號）
    const base = 值.replace(/\(.*\)$/, '').trim();
    const heads = await p0.讀取表頭(表格欄);
    const i = heads.indexOf([表格欄].flat()[0]!);
    const colCells = (await p0.讀取資料列()).map((r) => r[i] ?? '');
    值 = opts.find((o) => o === base) ?? opts.find((o) => o === 值) ?? opts.find((o) => base && o.toLowerCase().startsWith(base.toLowerCase()))
      // 選項跟表格顯示格式不同（IPAM TWNIC Pool：選項是 pool、表格是配發網段）：挑表格這欄出現過的選項
      ?? opts.find((o) => colCells.some((c) => c.includes(o))) ?? '';
  }
  expect(值, `「${頁籤 ?? '本頁'} × ${名稱}」找不到可以拿來篩的真實值（後端／表格／下拉選項都對不上）`).not.toBe('');
  return 值;
}

/** 一頁的寫法：每個頁籤列出每個篩選欄位對哪一欄（或為什麼畫面測不了）；由 build_pom 照頁面 metadata「畫面篩選」產生（實測寫進 metadata：scripts/pom-gen/gen_filter_specs.mjs），要改就改 metadata */
export type 頁設定 = {
  頁籤: Record<string, Record<string, 欄位>>;
  /** 拿來測「不存在的值」的文字欄位（沒有文字欄位的頁不給） */
  不存在欄位?: string;
  /** 頁面物件沒有、但面板上有的欄位（日期、勾選…）：畫面版還沒測，原因寫這裡 */
  未測欄位?: Record<string, string>;
};

/**
 * 開跑前檢查（同共用模板 precheck）：這個頁籤後端 0 筆或列表 API 回錯誤 → 整組跳過寫原因，不每支開頁等逾時。
 * 前端篩選頁沒有列表 API 可查：照跑（逐欄檢查自己會等資料出來）。
 */
// POST 查詢頁（agg-query）的基本條件在頁面模型 pom/models/*.json 的 listBody：執行時讀，不寫進測試檔（裡面常有 IP，機械檢查會擋）
function listBodyOf(cfg: ListPageConfig): Record<string, unknown> | undefined {
  if (cfg.listMethod !== 'POST') return undefined;
  const dir = path.resolve(__dirname, '../../../../pom/models');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const m = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (m.page === cfg.path) return m.listBody;
  }
  return undefined;
}

const PRE = new Map<string, Promise<string>>();
function 開跑前檢查(cfg: ListPageConfig, 頁籤: string | undefined, baseURL: string, listBody?: Record<string, unknown>): Promise<string> {
  const ext = externalReason(cfg.path, 頁籤 ?? '(本頁)');
  if (!cfg.listApi) return Promise.resolve(ext ? `需要外部資料：${ext}（頁面物件沒有列表 API，查不了有沒有資料）` : '');
  const key = `${cfg.path}|${頁籤}`;
  if (!PRE.has(key)) PRE.set(key, (async () => {
    try {
      const api = await ListApi.create({ baseURL, storageStatePath: AUTH_FILE, listApi: cfg.listApi!, statusParam: cfg.statusParam ?? undefined, listBody });
      try {
        const status = 頁籤 ? String((cfg.tabs as Record<string, string>)[頁籤] ?? '') : '';
        const n = await api.count(status && cfg.statusParam ? { [cfg.statusParam]: status } : {});
        return n ? '' : ext ? `需要外部資料：${ext}（目前沒有資料）` : '目前沒有資料';
      } finally { await api.dispose(); }
    } catch (e) {
      if (ext) return `需要外部資料：${ext}（目前查不到資料）`;
      return /回 5[0-9][0-9]|does not exist|不存在/i.test(String(e)) ? `環境不支援：列表 API 回錯誤（${String(e).slice(0, 100)}）` : '';
    }
  })());
  return PRE.get(key)!;
}

export function 篩選頁測試(標題: string, cfg: ListPageConfig, 設定: 頁設定 & { listBody?: Record<string, unknown> }) {
  if (!要跑(標題.replace(/（畫面）$/, ''))) return;
  test.describe(標題, () => {
    test.beforeEach(async ({}, testInfo) => {
      if (/畫面版未測/.test(testInfo.title)) return;
      const 頁籤名 = Object.keys(設定.頁籤).find((t) => testInfo.title.startsWith(`${t} ×`));
      const why = await 開跑前檢查(cfg, 頁籤名 && 頁籤名 !== '(本頁)' ? 頁籤名 : undefined, String(testInfo.project.use.baseURL), 設定.listBody ?? listBodyOf(cfg));
      test.skip(!!why, why);
    });
    for (const [頁籤名, 欄們] of Object.entries(設定.頁籤)) {
      const 頁籤 = 頁籤名 === '(本頁)' ? undefined : 頁籤名;
      for (const [名稱, f] of Object.entries(欄們)) {
        if (f.種類 === '無標題下拉') {
          const { 種類: _, ...rest } = f;
          test(`${頁籤名} × ${名稱}`, async ({ page }) => { await 無標題下拉檢查(page, cfg, { 頁籤, 名稱, ...rest }); });
          continue;
        }
        // 面板上、頁面物件沒錄的勾選框／下拉／沒有欄可以認列的階層下拉（12-16，見 _面板.ts）
        if ('第幾格' in f && f.種類 === '勾選') {
          const 第幾格 = f.第幾格;
          test(`${頁籤名} × ${名稱}`, async ({ page }) => { await 勾選切換檢查(page, cfg, { 頁籤, 名稱, 第幾格 }); });
          continue;
        }
        if (f.種類 === '面板下拉') {
          const 第幾格 = f.第幾格;
          test(`${頁籤名} × ${名稱}`, async ({ page }, testInfo) => { await 面板下拉檢查(page, cfg, { 頁籤, 名稱, 第幾格 }, String(testInfo.project.use.baseURL)); });
          continue;
        }
        if ('驗請求' in f) {
          test(`${頁籤名} × ${名稱}`, async ({ page }, testInfo) => { await 階層請求檢查(page, cfg, { 頁籤, 欄位: 名稱 }, String(testInfo.project.use.baseURL)); });
          continue;
        }
        if (f.種類 === '明細') {
          const { 種類: _, ...rest } = f;
          test(`${頁籤名} × ${名稱}`, async ({ page }) => { await 明細檢查(page, cfg, { 種類: '明細', 頁籤, 欄位: 名稱, ...rest }); });
          continue;
        }
        if (f.表格欄 === null) {
          test(`${頁籤名} × ${名稱}`, () => { test.skip(true, f.原因); });
          continue;
        }
        if (f.種類 === '種子單') {
          const { 種類: _, ...rest } = f;
          test(`${頁籤名} × ${名稱}`, async ({ page }, testInfo) => { await 種子單檢查(page, cfg, { 頁籤, 欄位: 名稱, ...rest }, String(testInfo.project.use.baseURL)); });
          continue;
        }
        if (f.種類 === '階層下拉') {
          const { 種類: _, ...rest } = f;
          test(`${頁籤名} × ${名稱}`, async ({ page }, testInfo) => { await 階層檢查(page, cfg, { 頁籤, 欄位: 名稱, ...rest }, String(testInfo.project.use.baseURL)); });
          continue;
        }
        if (f.種類 === '日期') {
          const 表格欄 = f.表格欄;
          test(`${頁籤名} × ${名稱}`, async ({ page }) => { await 日期檢查(page, cfg, { 頁籤, 欄位: 名稱, 表格欄 }); });
          continue;
        }
        const 表格欄 = f.表格欄;
        const 種類 = f.種類 as '文字' | '下拉';
        test(`${頁籤名} × ${名稱}`, async ({ page }, testInfo) => {
          const 值 = await 取值(page, cfg, 頁籤, 名稱, 種類, 表格欄, String(testInfo.project.use.baseURL));
          await 逐欄檢查(page, cfg, { 頁籤, 欄位: 名稱, 種類, 表格欄, 值 });
        });
      }
      if (設定.不存在欄位) test(`${頁籤名} × 不存在的值`, async ({ page }) => { await 不存在檢查(page, cfg, { 頁籤, 欄位: 設定.不存在欄位! }); });
    }
    for (const [名稱, 原因] of Object.entries(設定.未測欄位 ?? {})) test(`${名稱} × 畫面版未測`, () => { test.skip(true, 原因); });
  });
}

/** 畫面上沒有對應欄的篩選欄位：各留一支跳過、原因由 spec 明寫（不是猜不到） */
export function 畫面沒有的欄位(欄位們: Record<string, 欄位>) {
  for (const [名稱, f] of Object.entries(欄位們)) {
    if (f.表格欄 !== null) continue;
    test(`${名稱} × 畫面無法逐列檢查`, () => { test.skip(true, f.原因); });
  }
}
