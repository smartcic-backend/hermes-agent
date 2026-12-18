/**
 * 材料包（explore.mjs）：把受測系統每一頁「長什麼樣」記下來，給產生器（gen_pom）產測試用。
 * 取代五支分開的程式：crawl_all_aria、page_snapshot、crawl_hover、crawl_all_dialogs，以及
 * 一頁一頁呼叫 deep_explore 的那段（deep_explore 本身照舊，這裡用子行程呼叫它）。依據：專案管理/契約_材料包.md
 *
 * ⚠️ 前提：.89 要有「測試系統本身原有的大量資料」，不是種子資料（記憶 feedback_explore_needs_seed_data）。
 *    開跑前讀 state/env-check.json（沒有或超過 1 小時就先跑 env_check.mjs），判定不是「可以做」的模組不做
 *    （--force 跳過檢查）。契約：專案管理/契約_開跑前環境檢查.md
 * ⚠️ 最後一層（點進去送出）會改資料；做完要重置環境、建種子，才跑每輪測試。
 *
 * 每個模組依序做：
 *   1. 找頁：模組入口＋模組內選單／#/ 連結（會跨模組：入口表含 IPAM，模組切換選單沒有 IPAM），
 *      再加上 config/explore_pages.txt 的頁當起點；套 config/explore_exclude.txt。
 *   2. 唯讀幾層（同一條線的模組唯讀做完才做第 3 步；不同線互不等待，見 --parallel）：
 *      links、aria（整頁＋iframe）、hover（提示框、hover 下拉）、filters（篩選面板欄位種類、日期型態、標籤層數）、
 *      dialogs（「開視窗」類按鈕點開看欄位、按取消；核可／指派／重送／審核／開通這類會直接執行的一律不點）。
 *   3. 點進去送出：子行程跑 deep_explore.mjs --date-tag（會操作日期、標籤）。deep-skip 的頁不做；
 *      新頁（不在 explore_pages.txt）跟一般頁一樣做（使用者 10-30 改：原本新頁要點頭才做，--deep-new 拿掉）。
 *   4. API 文件：照各頁實際打過的 API 前綴抓 /<前綴>/schema/，內容相同的只存一份。
 *
 * 用法（專案根目錄）：
 *   node scripts/explore/explore.mjs [--module=assetsmanager,ipamFixed] [--only=網址片段] [--list-only]
 *                            [--rediscover] [--parallel=N] [--readonly] [--force] [--max=80] [--out=資料夾] [--headed]
 * 頁面清單：常駐在 state/materials/pages.json。第一次跑某個模組時沿連結找頁、存進去；之後直接用清單，
 *   只跑指定的模組／頁面（--module、--only），不重新找。大改版、新模組要重新找頁時加 --rediscover，
 *   會列出新增、消失的頁並更新清單。
 *   --rediscover 重新沿連結找頁（起點：模組入口＋舊清單＋explore_pages.txt），更新常駐清單
 *   --parallel=N 開 N 條線（預設 1）：一條線一組模組（同一把模組鎖的在同一條線，scripts/explore/explore_rules.mjs，目前只有
 *                IPAM 固網、行網同一組），每條線先做這組的唯讀、再做這組的點進去送出，線和線之間不互相等
 *   --list-only  只處理頁面清單（要找頁才會開瀏覽器），不做任何一層
 *   --readonly   只做唯讀幾層，不點進去送出
 *   --only       只處理網址含這段文字的頁（找頁照常，用來驗幾頁）
 *   --layer=readonly|deep|all  只做唯讀／只做點進去送出／兩層都做（預設 all）。補做送出不用重跑唯讀
 *   --redo=stale|failed|all    預設續跑：做完的頁跳過，只做還沒做、失敗的。stale＝只重跑過期的頁（同一包裡、
 *                程式改版前跑的）；failed＝只重跑失敗的；all＝全部重跑
 *   --no-pilot   不先試跑代表頁（scripts/explore/explore_rules.mjs 的 PILOTS）
 *   --no-lock    點進去送出、灌種子不自己拿環境鎖（呼叫端已經拿了，例如平台）
 *   --order-only 只印點進去送出的頁面順序就結束（同模組會互相影響的頁怎麼排，規則見 scripts/explore/explore_rules.mjs）
 *   --metadata-out=資料夾  收尾產頁面 metadata 的位置（預設 build_metadata.mjs 自己的 系統知識/頁面）
 *   --round-dir=資料夾  run_round 傳這輪的報告資料夾：結果.md／結果.json 另存一份到 <資料夾>/1E_探索即測試/
 *                （11-27：以前清單寫死 reports/<日期>/round/、結果只有 state/materials/<日期>/ 一份，同一天幾個模組一起跑會互蓋）
 *
 * 順跑（契約_材料包順跑.md）：每頁每層做完就寫進 <模組>/progress.json，斷了重下同一個指令接著做；
 *   點進去送出開始前先跑模組的代表頁，檢查篩選面板、日期、送出、沒點 Rapid7（匯出 11-04 起要點），沒過就停這個模組；
 *   每次結束自動收尾：重算 summary.json／index.json → build_metadata → 寫「還沒完成.md」。
 *
 * 輸出（預設 state/materials/<今天>/）：
 *   <模組>/<頁>.json      一頁一份：links、aria、frames、hover、filters、dialogs、load（開頁時的 API）、deep
 *   <模組>/progress.json  每頁每層的進度（做完／失敗、時間、程式版本）＋試跑結果；摘要都由它重算
 *   <模組>/summary.json   模組摘要：頁數、新頁、資料檢查、各層做完／失敗／還沒做／過期、找到的錯誤
 *   還沒完成.md           給人看：每個模組的試跑結果、還沒做／失敗／過期的頁
 *   _aria/<頁>.yaml       整頁 ARIA（檔名同 page_snapshot.mjs，diff_pages.mjs --snap-new 可以直接讀）
 *   _deep/<頁>.json＋截圖  deep_explore 原始輸出（diff_pages.mjs --explore-new 可以直接讀）
 *   _api-schema/          各 API 前綴的 OpenAPI 文件＋index.json
 *   pages.json            頁面清單：網址、頁名（選單文字）、版型（列表／圖表／卡片／內嵌／表單／拓樸／看不出來）、
 *                         狀態（清單內／新頁／只做唯讀／打不開）。產生器照這份決定要產生哪些頁、用哪一支產生
 *   index.json            整包摘要（同一天跑多次會合併：只換掉這次跑到的模組）
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { classify, loadLimits } from '../round/classify_findings.mjs';
import { seedWithLock, newPageCandidates, scopeProgress, todoModules, layerNote, dataChangedWarning, progressFiles, onlyProgressLines, envCheckProblem, wroteData } from './explore_scope.mjs';
import { pageDetail } from './explore_report.mjs';
import { loadEnv } from '../lib/env.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { liveView } from '../lib/live_view.cjs';
import { groupOf, ORDER_RULES, PILOTS, SPLIT } from './explore_rules.mjs';
import { 範圍外模組 } from './module_switcher.mjs';
import { 讀系統選單 } from './menu_api.mjs';
import { 模組更新 } from './nav_menu.mjs';
import { 模組們 } from '../lib/modules.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { 寫頁面區塊 } from '../lib/page_store.mjs';

loadEnv();

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const has = (name) => args.includes(`--${name}`);

const B = (process.env.TEST_BASE_URL || '').replace(/\/$/, '');
if (!B || !process.env.TEST_USERNAME || !process.env.TEST_PASSWORD) {
  console.error('請先在 .env 設定 TEST_BASE_URL / TEST_USERNAME / TEST_PASSWORD');
  process.exit(1);
}
const ONLY_MODULES = getArg('module', '').split(',').map((s) => s.trim()).filter(Boolean);
const ONLY = getArg('only', '').toLowerCase();
// --only 可以給好幾頁（逗號分隔，11-18 辦公室選多頁一次交給探索、點進去送出照 split 分線同時跑）；
// / 開頭的照結尾比（/confirm 不會連到 /confirmChart），其他照包含比（舊用法）
const ONLYS = ONLY.split(',').map((x) => x.trim()).filter(Boolean);
const onlyHit = (pg) => !ONLYS.length || ONLYS.some((o) => (o.startsWith('/') ? pg.toLowerCase().endsWith(o) : pg.toLowerCase().includes(o)));
const LIST_ONLY = has('list-only');
const REDISCOVER = has('rediscover');
const PARALLEL = Math.max(1, Number(getArg('parallel', '1')));
const READONLY = has('readonly');
const FORCE = has('force');
const MAX = getArg('max', '80');
const HEADLESS = !has('headed');
const OUT = getArg('out', '') ? path.resolve(getArg('out', '')) : paths.state('materials', new Date().toLocaleDateString('sv-SE'));
const ROUND_DIR = getArg('round-dir', '') ? path.resolve(getArg('round-dir', '')) : '';
// 順跑（契約_材料包順跑.md）：分層、續跑、試跑、自己拿鎖
const LAYER = READONLY ? 'readonly' : getArg('layer', 'all');
if (!['readonly', 'deep', 'all'].includes(LAYER)) {
  console.error('--layer 只能是 readonly、deep、all');
  process.exit(1);
}
const DO_READONLY = LAYER !== 'deep';
const DO_DEEP = LAYER !== 'readonly';
const REDO = getArg('redo', '');
if (REDO && !['stale', 'failed', 'all'].includes(REDO)) {
  console.error('--redo 只能是 stale、failed、all');
  process.exit(1);
}
const NO_PILOT = has('no-pilot');
const NO_LOCK = has('no-lock');
const METADATA_OUT = getArg('metadata-out', '');
const STARTED = new Date().toISOString();
// 程式版本＝程式檔內容的 hash：同一包裡，程式改過之後，之前跑的頁算「過期」
// 唯讀只看「瀏覽器＋唯讀幾層」那兩段（開頁、版型、hover、篩選、視窗）：改送出、排順序、收尾的程式不會讓唯讀過期
// （10-29 改了排順序，整包唯讀都變過期，太敏感）
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);
const section = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to));
const VERSION = {
  readonly: hash(section(fs.readFileSync('scripts/explore/explore.mjs', 'utf8'), '// ───────── 瀏覽器 ─────────', '// ───────── 主流程 ─────────')),
  deep: hash(fs.readFileSync('scripts/explore/deep_explore.mjs')),
};

// 模組入口＝頁面 metadata 有的模組（12-17 使用者：模組清單就是 metadata；以前寫死 8 個）∪ 模組切換選單（下面主流程讀）。
//   2026-10-22 模組切換選單裡沒有 IPAM，靠 metadata 那份補；人確認拿掉的模組不探索
const MODULE_ENTRIES = 模組們().filter((m) => m.狀態 !== '已拿掉').map((m) => m.代碼);
const MAX_PAGES_PER_MODULE = 120;
const HOVER_MAX = 60;
// 「開視窗」類按鈕：名字含這些字才點（同 crawl_all_dialogs.mjs），但拿掉點了可能直接執行的：
// 核可、指派、重送、審核、開通（契約_材料包.md 禁區）
// 匯出：10-28 實測 17 頁的匯出按鈕都是直接下載、沒開視窗，弱點管理 › 弱點查詢 的「匯出資料」還會
// POST /vmsapi/rapid7/ip-risk-scores/export/，所以整類不點；Rapid7 同理
const DIALOG_KEYWORDS = ['新增', '建立', '編輯', '設定', '進階', '自訂', '匯入', '詳細', '詳情', '檢視', '選擇', '變更', '申請', '綁定', '複製', '上傳', '參數', '通知', '歷程', '批次'];
const DIALOG_BLOCKED = ['刪除', '清空', '登出', '移除', '重設', '送審', '確定', '確認', 'Logout', '核可', '指派', '重送', '審核', '開通', '執行', '同步', '寄送', '發送', '修補', '回復', '還原', '全部', '退回', '抽單', '結案', '匯出', 'Rapid7', 'rapid7', 'RAPID7'];
const MODAL_SEL = 'div.panel, .el-dialog, .el-drawer, .ServicePopModal, .el-message-box, [role="dialog"]:not(.el-popper)';
const STD_OPENER = '.AdvanceFilter button.el-button.is-text.el-tooltip__trigger';

// ───────── 頁面清單與排除規則 ─────────
const listLines = fs.readFileSync('config/explore_pages.txt', 'utf8').split(/\r?\n/);
const LIST_ACTIVE = new Set(listLines.filter((l) => l.startsWith('/')).map((l) => l.split(/\s/)[0]));
const LIST_PAUSED = new Set(listLines.filter((l) => /^#\s*\//.test(l)).map((l) => l.replace(/^#\s*/, '').split(/\s/)[0]));
const RULES = fs.readFileSync('config/explore_exclude.txt', 'utf8').split(/\r?\n/)
  .map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  .map((l) => { const [kind, pattern, ...why] = l.split(/\s+/); return { kind, pattern, why: why.join(' ') }; });
const moduleOf = (p) => p.split('/').filter(Boolean)[0] || 'root';
// 平行分組、同模組頁面順序、分幾條線、試跑代表頁：scripts/explore/explore_rules.mjs（12-11 從 config/*.txt 搬進程式）
// 同時跑 n 條線：每條線從 items 拿下一個來做
async function pool(items, n, worker) {
  const q = [...items];
  await Promise.all(Array.from({ length: Math.min(n, q.length) }, async (_, lane) => {
    for (let it; (it = q.shift()) !== undefined; ) await worker(it, lane);
  }));
}
const ruleFor = (p) => RULES.find((r) => (r.pattern.startsWith('/') ? p.startsWith(r.pattern) : moduleOf(p) === r.pattern));

// 網址正規化成 /模組/#/路由（去掉 ?showMenu=true 之類）
function normalize(href, currentModule) {
  try {
    if (href.startsWith('#/')) return `/${currentModule}/${href.split('?')[0]}`;
    const u = new URL(href, B);
    if (u.origin !== new URL(B).origin) return null;
    const mod = u.pathname.split('/').filter(Boolean)[0];
    if (!mod || !u.hash.startsWith('#/')) return mod && !u.hash ? `/${mod}/#/` : null;
    return `/${mod}/${u.hash.split('?')[0]}`;
  } catch {
    return null;
  }
}
function fileName(p) {
  const u = new URL(B + p);
  const mod = u.pathname.split('/').filter(Boolean)[0] || 'root';
  const hash = (u.hash || '').replace(/^#\/?/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${mod}__${hash || 'index'}`;
}

// ───────── 瀏覽器 ─────────
// 登入逾時的診斷（12-09）：12-09 在本機容器 4 次裡 3 次卡在這個 goto，手動跑都正常，原因不明。
// 逾時時把「還沒回來的請求」和容器負載寫進記錄（explore_<模組>.log），下次失敗才有證據，不是猜。行為不變：照樣丟錯。
async function loginGoto(page) {
  const t0 = Date.now(), pending = new Map(), done = [];
  const onReq = (r) => pending.set(r, Date.now() - t0);
  const onEnd = (r) => { const s = pending.get(r); pending.delete(r); done.push(`${Date.now() - t0 - s}ms ${r.url().replace(B, '')}`); };
  page.on('request', onReq); page.on('requestfinished', onEnd); page.on('requestfailed', onEnd);
  // 對照組：每 2 秒從同一個程序（不經 Chromium）抓一次登入頁 HTML（約 1.4KB）。
  // 瀏覽器卡住時它也慢＝容器到 .89 的網路本身有問題；它很快＝問題在瀏覽器的連線行為
  const probes = [];
  const probe = setInterval(() => {
    const at = Math.round((Date.now() - t0) / 1000), s = Date.now();
    fetch(`${B}/login`, { signal: AbortSignal.timeout(15000) }).then((r) => r.arrayBuffer()).then(() => probes.push(`${at}s:${Date.now() - s}ms`)).catch(() => probes.push(`${at}s:失敗(${Date.now() - s}ms)`));
  }, 2000);
  try {
    await page.goto(`${B}/login`, { waitUntil: 'domcontentloaded' });
  } catch (e) {
    const load = await import('node:fs').then((f) => f.readFileSync('/proc/loadavg', 'utf8').trim()).catch(() => '（讀不到負載）');
    const wait = [...pending].map(([r, s]) => `  ${Date.now() - t0 - s}ms 還沒回來：${r.url().replace(B, '')}`);
    console.error(`[login 診斷] ${Date.now() - t0}ms 逾時｜容器負載 ${load}｜已完成 ${done.length} 個請求、沒回來 ${pending.size} 個\n${wait.slice(0, 20).join('\n') || (done.length ? '  （沒有進行中的請求：請求都已結束或失敗，頁面卻沒到 domcontentloaded）' : '  （連第一個請求都沒發出去）')}\n  最慢的已結束（含失敗）：${done.sort((a, b) => parseInt(b) - parseInt(a)).slice(0, 3).join('；') || '無'}\n  對照（Node 直接抓 /login，每 2 秒一次）：${probes.join('、') || '（沒有結果）'}`);
    throw e;
  } finally {
    clearInterval(probe);
    page.off('request', onReq); page.off('requestfinished', onEnd); page.off('requestfailed', onEnd);
  }
}

async function login(page) {
  await loginGoto(page);
  await page.getByRole('textbox', { name: /Account|帳號/i }).fill(process.env.TEST_USERNAME);
  await page.getByRole('textbox', { name: /Password|密碼/i }).fill(process.env.TEST_PASSWORD);
  await page.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).first().click();
  await page.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit', timeout: 30000 });
}

// hash 路由換頁 Chromium 不一定真的重新載入，先到 about:blank 保證乾淨
async function open(page, p) {
  await page.goto('about:blank');
  await page.goto(B + p, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  if (page.url().includes('/login')) {
    await login(page);
    await page.goto(B + p, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  }
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.locator('.el-loading-mask').filter({ visible: true }).first().waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1000);
  return unreachable(page);
}

// 被導到 404／403、或畫面寫「找不到這個頁面」：通常是帳號沒有這個模組的權限（2026-10-22 admin 開 IPAM 就是這樣）
async function unreachable(page) {
  const hash = new URL(page.url()).hash;
  if (/^#\/(404|403|401)/.test(hash)) return `被導到 ${hash.slice(2)}（可能沒有權限）`;
  const text = await page.evaluate(() => (document.body?.innerText || '').slice(0, 300)).catch(() => '');
  if (/找不到這個頁面|沒有權限|無權限|403 Forbidden/.test(text)) return `畫面顯示：${text.replace(/\s+/g, ' ').trim().slice(0, 30)}`;
  return null;
}

async function collectLinks(page, mod, names) {
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => [a.getAttribute('href'), (a.innerText || a.textContent || '').replace(/\s+/g, ' ').trim()]));
  const out = new Set();
  for (const [h, text] of links) {
    const n = normalize(h, mod);
    if (!n) continue;
    out.add(n);
    // 頁名：選單上的連結文字（第一次看到、而且不是空的那個）
    if (names && text && text.length <= 30 && !names.has(n)) names.set(n, text);
  }
  return [...out];
}

// 版型：產生器照這個決定用哪一支產生（列表 gen_pom、圖表 gen_chart_pom、卡片 CardPage…）
async function pageType(page) {
  return page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const main = document.querySelector('.mainContent, .main-content, .el-main, main') || document.body;
    const any = (sel) => [...main.querySelectorAll(sel)].some(vis);
    // 10-28 修：拓樸圖是 vue-flow；IP資產批次變更是自訂的 .tr 列；查詢與報表的 .tableSection 要先下條件才有表格（還是當列表頁）；
    // 資產分析的兩頁（assetsdashboard/osType、ostypeDep）要先選部門才畫圖，所以 dashboard 路由沒表格就當圖表頁
    const dashboardRoute = /dashboard/i.test(location.hash);
    const signs = {
      chart: any('.highcharts-container') || (dashboardRoute && !any('.el-table, table, iframe')),
      card: any('div.ipPool'),
      // .tableSection 表單頁也拿來當外框（申請逾期通知設定），沒有表單欄位才算列表
      table: any('.el-table, table') || (any('.tableSection') && !any('.el-form .el-form-item')) || main.querySelectorAll('.tr').length >= 3,
      pagination: any('.el-pagination'),
      iframe: any('iframe'),
      form: any('.el-form .el-form-item') && !any('.el-table'),
      topology: any('canvas, svg.topology, [class*="topology"], [class*="Topology"], .vue-flow'),
    };
    const type = signs.card ? '卡片頁' : signs.chart ? '圖表頁' : signs.table ? '列表頁' : signs.iframe ? '內嵌頁' : signs.topology ? '拓樸圖' : signs.form ? '表單頁' : '看不出來';
    return { type, signs };
  });
}

// 列表總筆數：Element 分頁器的「共 N 條／Total N」，或表格列數
async function dataSize(page) {
  return page.evaluate(() => {
    const totals = [...document.querySelectorAll('.el-pagination__total')].map((e) => Number((e.innerText.match(/\d[\d,]*/) || ['0'])[0].replace(/,/g, '')));
    const rows = Math.max(0, ...[...document.querySelectorAll('.el-table__body-wrapper tbody')].map((t) => t.querySelectorAll('tr').length));
    return { hasTable: totals.length > 0 || document.querySelector('.el-table') !== null, max: Math.max(rows, ...totals, 0) };
  });
}

// ───────── 唯讀幾層 ─────────
async function layerHover(page, net) {
  const { cands, titles } = await page.evaluate((max) => {
    const root = document.querySelector('.mainContent, .main-content, main, .el-main') || document.body;
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    document.querySelectorAll('[data-ex-h]').forEach((e) => e.removeAttribute('data-ex-h'));
    const seen = new Set();
    const cands = [];
    for (const e of root.querySelectorAll('.el-tooltip__trigger, .el-dropdown')) {
      if (!vis(e) || cands.length >= max) continue;
      if (e.closest('.el-pagination, [class*="pagination"], [class*="Pagination"]')) continue;
      const tr = e.closest('.el-table__body tr');
      let where = '頁面';
      if (tr) {
        if ([...tr.parentElement.children].indexOf(tr) > 0) continue;
        where = `表格第一列第 ${[...tr.children].indexOf(e.closest('td')) + 1} 欄`;
      } else if (e.closest('.el-table__header-wrapper')) where = '表頭';
      const icon = (e.querySelector('i, svg')?.getAttribute('class') || '').trim().slice(0, 80);
      const text = (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      const key = `${where}|${icon}|${text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      e.setAttribute('data-ex-h', String(cands.length));
      cands.push({ kind: e.classList.contains('el-dropdown') ? '下拉選單' : '提示框', where, icon, text });
    }
    const titles = [...root.querySelectorAll('[title]')].filter((e) => vis(e) && e.getAttribute('title').trim())
      .map((e) => ({ text: (e.innerText || '').trim().slice(0, 40), title: e.getAttribute('title').trim() }));
    return { cands, titles };
  }, HOVER_MAX);
  const TIP = '[role="tooltip"]:visible, .el-popper.is-dark:visible, .el-popper.is-light:visible';
  for (const [i, c] of cands.entries()) {
    try {
      await page.locator(`[data-ex-h="${i}"]`).hover({ timeout: 3000 });
      await page.waitForTimeout(500);
      if (c.kind === '下拉選單') {
        c.items = (await page.locator('.el-dropdown-menu:visible .el-dropdown-menu__item').allInnerTexts()).map((s) => s.trim());
        if (!c.items.length) c.note = '移上去沒展開，可能要點擊才會開';
      } else {
        c.tooltip = [...new Set((await page.locator(TIP).allInnerTexts()).map((s) => s.trim()).filter(Boolean))].join(' / ');
      }
    } catch {
      c.error = 'hover 失敗';
    }
    await page.mouse.move(0, 0);
    await page.locator(TIP).first().waitFor({ state: 'hidden', timeout: 1500 }).catch(() => {});
  }
  await page.waitForTimeout(800);
  return { items: cands, titles, writes: net.drainWrites() };
}

async function layerFilters(page, net) {
  const opener = page.locator(STD_OPENER);
  if ((await opener.count()) !== 1) return { opener: null, note: '沒有標準的篩選按鈕（.AdvanceFilter）' };
  await opener.click({ timeout: 5000 });
  const panel = page.getByRole('tooltip').filter({ has: page.getByRole('button', { name: '確認', exact: true }) });
  try {
    await panel.waitFor({ timeout: 8000 });
  } catch {
    return { opener: STD_OPENER, note: '按了篩選按鈕但沒看到篩選面板', writes: net.drainWrites() };
  }
  const fields = await panel.evaluate((root) =>
    [...root.querySelectorAll('.el-form-item')].map((fi, i) => {
      fi.setAttribute('data-ex-f', String(i));
      const label = (fi.querySelector('.el-form-item__label')?.textContent || '').trim();
      const ph = (sel) => (fi.querySelector(sel)?.getAttribute('placeholder') || '').trim();
      if (fi.querySelector('.el-cascader')) return { i, kind: 'tag', name: label || ph('.el-cascader input') };
      const de = fi.querySelector('.el-date-editor');
      if (de) {
        const inputs = de.querySelectorAll('input');
        const cls = de.className;
        const phs = [...inputs].map((x) => x.getAttribute('placeholder') || '').join(' ');
        const shape = /month/i.test(cls) || /月/.test(phs) ? '月份' : /year/i.test(cls) || /年/.test(phs) ? '年份' : inputs.length >= 2 || /range/i.test(cls) ? '起訖' : '單日';
        const withTime = /datetime/i.test(cls) || /時間/.test(phs);
        return { i, kind: 'date', name: label || phs, shape, withTime, placeholders: phs };
      }
      const sel = fi.querySelector('.el-select');
      if (sel) {
        const shown = (sel.querySelector('.el-select__placeholder')?.textContent || '').trim();
        const preset = !!sel.querySelector('.el-select__placeholder:not(.is-transparent)') && !!shown;
        return { i, kind: 'select', name: label || (preset ? '' : shown), preset: preset ? shown : null, multiple: !!sel.querySelector('.el-select__selection, .el-tag') || /multiple/.test(sel.className) };
      }
      const input = fi.querySelector('input:not([readonly]), textarea');
      if (input) return { i, kind: 'text', name: label || input.getAttribute('placeholder') || input.getAttribute('aria-label') || '' };
      return { i, kind: 'other', name: label };
    }),
  );
  // 標籤選單：打開看有幾層（只展開、不勾），看完 Escape
  for (const f of fields.filter((x) => x.kind === 'tag')) {
    try {
      await panel.locator(`[data-ex-f="${f.i}"] .el-cascader`).click({ timeout: 3000 });
      const menu = page.locator('.el-cascader__dropdown:visible, .el-cascader-panel:visible').last();
      const firstNodes = menu.locator('.el-cascader-menu').first().locator('.el-cascader-node');
      await firstNodes.first().waitFor({ timeout: 5000 });
      f.options = (await firstNodes.locator('.el-cascader-node__label').allInnerTexts()).map((s) => s.trim()).slice(0, 20);
      f.levels = 1;
      const parent = firstNodes.filter({ has: page.locator('.el-cascader-node__postfix') }).first();
      if (await parent.count()) {
        await parent.locator('.el-cascader-node__label').click({ timeout: 3000 });
        await page.waitForTimeout(400);
        f.levels = await menu.locator('.el-cascader-menu').count();
        f.secondLevelSample = { parent: (await parent.innerText()).trim(), children: (await menu.locator('.el-cascader-menu').nth(1).locator('.el-cascader-node__label').allInnerTexts()).map((s) => s.trim()).slice(0, 10) };
      }
      f.multiple = (await menu.locator('.el-checkbox').count()) > 0;
    } catch (e) {
      f.note = `打開標籤選單失敗：${String(e.message).split('\n')[0]}`;
    }
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);
  }
  const aria = await panel.ariaSnapshot({ timeout: 3000 }).catch(() => '');
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  if (await panel.isVisible().catch(() => false)) await opener.click({ timeout: 3000 }).catch(() => {});
  return { opener: STD_OPENER, fields, aria, writes: net.drainWrites() };
}

// 找「開視窗」類按鈕並標上 data-ex-d（重開頁面後用同一段再標一次，順序才對得上）
const DIALOG_SCAN = ({ keywords, blocked, opener }) => {
  const root = document.querySelector('.el-main, #app-main, .main-container, .content-container, main') || document.body;
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) !== 0; };
  document.querySelectorAll('[data-ex-d]').forEach((e) => e.removeAttribute('data-ex-d'));
  const out = [];
  const seen = new Set();
  for (const btn of root.querySelectorAll('button, .el-button, [role="button"]')) {
    if (btn.closest('.el-aside, .sidebar, .el-menu, nav, .menubar, .header, .navbar, .topbar, .el-header, .el-pagination, .el-table__header-wrapper')) continue;
    if (btn.matches(opener) || btn.closest('.AdvanceFilter')) continue;
    if (!vis(btn) || btn.disabled || btn.getAttribute('aria-disabled') === 'true') continue;
    const tr = btn.closest('.el-table__body tr, tbody tr');
    if (tr && [...tr.parentElement.children].indexOf(tr) > 0) continue; // 表格只看第一列
    let name = (btn.getAttribute('aria-label') || btn.getAttribute('title') || btn.innerText || '').trim().replace(/\s+/g, ' ');
    if (!name) {
      const cls = btn.querySelector('[class*="icon"]')?.getAttribute('class') || '';
      if (/edit/.test(cls)) name = '編輯(圖示)';
      else if (/plus|add/.test(cls)) name = '新增(圖示)';
      else if (/setting/.test(cls)) name = '設定(圖示)';
      else if (/view/.test(cls)) name = '檢視(圖示)';
    }
    if (!name || name.length > 35) continue;
    if (blocked.some((b) => name.includes(b))) continue;
    if (!keywords.some((k) => name.includes(k))) continue;
    const key = `${name}|${tr ? 'row' : 'page'}`;
    if (seen.has(key)) continue;
    seen.add(key);
    btn.setAttribute('data-ex-d', String(out.length));
    out.push({ name, inRow: !!tr });
  }
  return out;
};
const DIALOG_ARGS = { keywords: DIALOG_KEYWORDS, blocked: DIALOG_BLOCKED, opener: STD_OPENER };

async function layerDialogs(page, net, p) {
  const cands = await page.evaluate(DIALOG_SCAN, DIALOG_ARGS);

  const dialogs = [];
  for (const [i, c] of cands.entries()) {
    await page.evaluate((sel) => {
      document.querySelectorAll(sel).forEach((e) => e.setAttribute('data-ex-old', '1'));
      document.querySelectorAll('.el-form-item').forEach((e) => e.setAttribute('data-ex-old', '1'));
    }, MODAL_SEL);
    net.drainWrites();
    const btn = page.locator(`[data-ex-d="${i}"]`);
    if (!(await btn.count())) continue; // 上一個視窗關掉時頁面重整過，標記不在了
    // 上傳檔案的按鈕（弱點管理 › 滲透測試報告管理 的「新增報告」「批次新增」）點了只開選檔視窗，不是表單：標記、不點
    if (await btn.first().evaluate((e) => !!e.closest('.el-upload')).catch(() => false)) {
      dialogs.push({ trigger: c.name, inRow: c.inRow, opened: null, upload: true });
      continue;
    }
    await btn.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(900);
    const writes = net.drainWrites();
    const modal = await page.evaluate(({ sel, trigger }) => {
      const field = (fi) => ({
        label: (fi.querySelector('.el-form-item__label')?.textContent || '').trim(),
        required: fi.classList.contains('is-required'),
        kind: fi.querySelector('.el-cascader') ? 'tag' : fi.querySelector('.el-date-editor') ? 'date' : fi.querySelector('.el-select') ? 'select' : fi.querySelector('textarea') ? 'textarea' : fi.querySelector('input[type=file], .el-upload') ? 'file' : fi.querySelector('.el-switch') ? 'switch' : fi.querySelector('input') ? 'text' : 'other',
      });
      for (const el of document.querySelectorAll(sel)) {
        if (el.hasAttribute('data-ex-old')) continue;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        if (r.width > 200 && r.height > 100 && s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) !== 0) {
          el.setAttribute('data-ex-modal', '1');
          const title = (el.querySelector('.panel-title, .el-dialog__title, .el-drawer__header, .el-message-box__title')?.innerText || el.querySelector('h1, h2, h3, h4, .title')?.innerText || '').trim();
          return { title, kind: [...el.classList].find((x) => x.startsWith('el-')) || el.tagName.toLowerCase(), fields: [...el.querySelectorAll('.el-form-item')].map(field) };
        }
      }
      // 沒有彈出視窗、但同一頁多出表單欄位＝頁內表單（弱點管理 › 滲透測試報告管理 的「新增報告」，2026-10-29）
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const fresh = [...document.querySelectorAll('.el-form-item')].filter((fi) => !fi.hasAttribute('data-ex-old') && vis(fi) && !fi.closest('.el-popper, [role=tooltip], aside, .el-aside, header, .el-header'));
      if (fresh.length) return { title: `${trigger}（頁內表單）`, kind: 'inline-form', fields: fresh.map(field) };
      return null;
    }, { sel: MODAL_SEL, trigger: c.name });
    const rec = { trigger: c.name, inRow: c.inRow, opened: modal };
    if (writes.length) rec.writes = writes;
    if (modal) rec.aria = await page.locator('[data-ex-modal]').first().ariaSnapshot({ timeout: 3000 }).catch(() => '');
    dialogs.push(rec);
    // 關掉：取消／關閉鈕 → Escape；還關不掉就整頁重開
    if (modal) {
      const closeBtn = page.locator('[data-ex-modal] button, [data-ex-modal] [role=button]').filter({ hasText: /^\s*(取消|關閉|Cancel|Close)\s*$/ });
      if (await closeBtn.count()) await closeBtn.first().click({ timeout: 2000 }).catch(() => {});
      else await page.locator('[data-ex-modal] .el-dialog__headerbtn, [data-ex-modal] .el-drawer__close-btn').first().click({ timeout: 2000 }).catch(() => {});
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(400);
    } else {
      await page.keyboard.press('Escape').catch(() => {});
    }
    const leftover = await page.locator('[data-ex-modal]').filter({ visible: true }).count().catch(() => 0);
    const onPage = page.url().includes(p.split('#')[1] || '');
    // 頁內表單沒有「關掉」這回事：整頁重開回到原本的畫面
    if (leftover || !onPage || modal?.kind === 'inline-form') {
      await open(page, p);
      await page.evaluate(DIALOG_SCAN, DIALOG_ARGS);
      rec.reopenedPage = true;
    }
    if (writes.length) {
      rec.stopped = '點了之後送出了寫入請求，這頁其餘按鈕不點';
      break;
    }
  }
  return dialogs;
}

// 每頁的網路紀錄：開頁時的 API、錯誤、唯讀期間送出的非 GET
function watchNetwork(page) {
  const state = { loadApis: [], prefixes: new Set(), writes: [] };
  page.on('response', (r) => {
    const t = r.request().resourceType();
    if (t !== 'xhr' && t !== 'fetch') return;
    let u;
    try { u = new URL(r.url()); } catch { return; }
    if (u.origin !== new URL(B).origin) return;
    const prefix = u.pathname.split('/').filter(Boolean)[0];
    if (prefix) state.prefixes.add(prefix);
    // POST 查詢（agg-query 這類）的請求內容也記：列表的查詢條件在裡面（12-15：資產CPE查詢頁面物件沒有查詢條件，篩選測試問不到資料、整頁略過）
    let body;
    if (r.request().method() === 'POST') { try { const b = r.request().postDataJSON(); if (b && typeof b.filter_syntax === 'string') body = b; } catch { /* 不是 JSON */ } }
    state.loadApis.push({ method: r.request().method(), path: u.pathname, status: r.status(), ...(body ? { body, query: u.search } : {}) });
  });
  page.on('request', (r) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(r.method())) return;
    if (/\/login|auth\/login/.test(r.url())) return;
    // 查詢類 POST 不是寫入（資安查詢、軟體查詢這類用 agg-query 查列表）
    if (r.method() === 'POST' && /agg-query|query|search|filter/i.test(new URL(r.url()).pathname)) return;
    state.writes.push(`${r.method()} ${r.url().replace(B, '')}`);
  });
  return {
    state,
    reset() { state.loadApis = []; state.writes = []; },
    drainWrites() { const w = state.writes; state.writes = []; return w; },
  };
}

async function captureReadonly(page, net, p) {
  net.reset();
  const t0 = Date.now();
  const bad = await open(page, p);
  if (bad) throw new Error(`打不開：${bad}`);
  const load = { ms: Date.now() - t0, apis: net.state.loadApis.slice(), errors: net.state.loadApis.filter((a) => a.status >= 400).map((a) => `${a.status} ${a.method} ${a.path}`) };
  net.drainWrites(); // 開頁本身的查詢類 POST 不算
  const rec = { page: p, url: B + p, at: new Date().toISOString(), load };
  rec.links = await collectLinks(page, moduleOf(p));
  rec.layout = await pageType(page);
  rec.aria = await page.locator('body').ariaSnapshot({ timeout: 10000 }).catch((e) => `# 擷取失敗：${e.message}`);
  rec.frames = [];
  for (const f of page.frames()) {
    if (f === page.mainFrame()) continue;
    const y = await f.locator('body').ariaSnapshot({ timeout: 3000 }).catch(() => '');
    if (y) rec.frames.push({ url: f.url(), aria: y });
  }
  rec.size = await dataSize(page);
  rec.hover = await layerHover(page, net);
  rec.filters = await layerFilters(page, net).catch((e) => ({ error: String(e.message).split('\n')[0] }));
  await page.keyboard.press('Escape').catch(() => {});
  rec.dialogs = await layerDialogs(page, net, p).catch((e) => [{ error: String(e.message).split('\n')[0] }]);
  return rec;
}

// ───────── 主流程 ─────────
// 登入＋唯讀檢查一律不開畫面；「看畫面」只開點進去送出那個瀏覽器（11-18 使用者：開兩個視窗，登入的不用開）
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
const page = await context.newPage();
// 辦公室「即時畫面」（12-08）：有人在看才錄；之後同一個 context 開的頁也算
context.on('page', (p) => { liveView(p); });
await liveView(page);
page.on('dialog', (d) => d.dismiss().catch(() => {})); // 唯讀階段：原生 confirm 一律按取消
const net = watchNetwork(page);
await login(page);
// 登入狀態存檔給點進去送出的子行程（deep_explore）沿用：開畫面時不用再登入第二次（11-18 使用者）
const AUTH_FILE = path.join(OUT, '_auth.json');
await context.storageState({ path: AUTH_FILE }).catch(() => {});

// 模組：metadata 的模組 ∪ 模組切換選單
// 模組切換選單讀選單 API（跟 nav_order 同一份規則；12-17）；讀不到＝只用 metadata 的模組
const 切換 = await 讀系統選單({ base: process.env.TEST_BASE_URL, username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD }).then((r) => r.切換, (e) => { console.log(`選單 API 讀不到（${e.message}），模組只用 metadata 的`); return []; });
const switcher = 切換.map((x) => x.code);
// 選單上有、metadata 還沒有的模組：先建模組首頁 metadata（名稱＝選單上的字），build_metadata 收尾才對得到中文名（12-17）。
//   只補新模組，不動既有首頁的順序、狀態（那是 nav_order 讀完整選單後的事）；--metadata-out 寫到別處時不碰知識庫
if (!METADATA_OUT) {
  const 範圍外 = 範圍外模組(ROOT);
  const 新模組 = 模組更新(metaPages(), 切換, 範圍外).filter((u) => u.新頁);
  if (新模組.length) {
    寫頁面區塊(新模組, { 原因: `探索：模組切換選單上的新模組 ${新模組.map((u) => u.新頁.模組).join('、')}` });
    console.log(`新模組（建了首頁 metadata）：${新模組.map((u) => `${u.新頁.模組}（${u.url}）`).join('、')}`);
  }
}
let modules = [...new Set([...MODULE_ENTRIES, ...switcher])].filter((m) => !(ruleFor(`/${m}/#/`)?.kind === 'exclude' && ruleFor(`/${m}/#/`).pattern === m));
if (ONLY_MODULES.length) modules = modules.filter((m) => ONLY_MODULES.includes(m));
console.log(`模組：${modules.join('、')}${switcher.length ? `（模組切換選單有：${[...new Set(switcher)].join('、')}）` : ''}`);

fs.mkdirSync(OUT, { recursive: true });
const plan = {}; // 模組 → [{ page, status, source }]

// 1. 頁面清單：有清單就直接用；第一次跑這個模組、或加 --rediscover 才沿連結重新找頁
const MASTER = paths.state('materials', 'pages.json');
const master = fs.existsSync(MASTER) ? JSON.parse(fs.readFileSync(MASTER, 'utf8')) : { modules: {} };
master.modules ||= {};
const changes = {};
for (const m of modules) {
  const known = master.modules[m]?.pages || [];
  if (known.length && !REDISCOVER) {
    plan[m] = known.filter((x) => ruleFor(x.page)?.kind !== 'exclude').map((x) => ({ ...x, unreachable: undefined }));
    // 清單是上次找頁時的；之後 metadata 多出來的頁（nav_order 照選單建的「新頁面」）不在裡面——辦公室選它探索會什麼都沒做（12-17）。
    //   併進清單，跟一般頁一樣做；選單上已經沒有、人確認拿掉的不併
    const 補 = metaPages().filter((p) => p.code === m && !/#\/?$/.test(p.url.split('?')[0]) && !['選單沒有', '已拿掉'].includes(p.menu)
      && !known.some((x) => x.page.toLowerCase() === p.url.split('?')[0].toLowerCase()) && ruleFor(p.url)?.kind !== 'exclude');
    console.log(`\n[${m}] 用清單：${plan[m].length + 補.length} 頁（${master.modules[m].foundAt?.slice(0, 10) || ''} 找的；要重新找頁加 --rediscover）`);
    if (補.length) {
      const added = 補.map((p) => ({ page: p.url.split('?')[0], name: p.name, status: LIST_PAUSED.has(p.url) || ruleFor(p.url)?.kind === 'deep-skip' ? 'deep-skip' : 'new', linked: false }));
      plan[m].push(...added);
      master.modules[m] = { ...master.modules[m], pages: [...known, ...added] };
      changes[m] = { added: added.map((x) => x.page), removed: [] };
      for (const x of added) console.log(`  ＋ metadata 有、清單沒有：${x.name}（${x.page}）`);
    }
    continue;
  }
  // 起點：模組入口＋舊清單（連結連不到的頁靠它）＋人整理過的 explore_pages.txt
  const seeds = [`/${m}/#/`, ...known.map((x) => x.page), ...[...LIST_ACTIVE, ...LIST_PAUSED].filter((p) => moduleOf(p) === m)];
  const queue = [...new Set(seeds)];
  const seen = new Map(); // page → 打不開的原因（打得開是 null）
  const linkedSet = new Set();
  const names = new Map();
  while (queue.length && seen.size < MAX_PAGES_PER_MODULE) {
    const p = queue.shift();
    if (seen.has(p)) continue;
    const rule = ruleFor(p);
    if (rule?.kind === 'exclude') continue;
    const bad = await open(page, p);
    seen.set(p, bad);
    if (bad) continue;
    for (const l of await collectLinks(page, m, names)) {
      if (moduleOf(l) !== m) continue;
      linkedSet.add(l);
      if (!seen.has(l)) queue.push(l);
    }
  }
  const knownSet = new Set(known.map((x) => x.page));
  plan[m] = [...seen.keys()].map((p) => {
    const prev = known.find((x) => x.page === p);
    const rule = ruleFor(p);
    // 狀態是標記：之前清單就有的＝list；第一次出現的＝new（報告列給人看）。點進去送出除了 deep-skip 都做（canDeep）
    const status = LIST_PAUSED.has(p) || rule?.kind === 'deep-skip' ? 'deep-skip' : prev || LIST_ACTIVE.has(p) ? 'list' : 'new';
    return { page: p, name: names.get(p) || prev?.name || null, status, layout: prev?.layout, linked: linkedSet.has(p), rule: rule?.why, unreachable: seen.get(p) || undefined };
  });
  master.modules[m] = { foundAt: new Date().toISOString(), pages: plan[m] };
  const c = (s) => plan[m].filter((x) => x.status === s).length;
  console.log(`\n[${m}] 重新找頁：${plan[m].length} 頁（可點進去 ${c('list')}、只做唯讀 ${c('deep-skip')}、新頁 ${c('new')}）`);
  if (known.length) {
    changes[m] = { added: plan[m].filter((x) => !knownSet.has(x.page)).map((x) => x.page), removed: known.filter((x) => !seen.has(x.page)).map((x) => x.page) };
    for (const p of changes[m].added) console.log(`  ＋ 新增 ${p}`);
    for (const p of changes[m].removed) console.log(`  － 消失 ${p}`);
  }
  const bad = plan[m].filter((x) => x.unreachable);
  if (bad.length) console.log(`  ⛔ 打不開 ${bad.length} 頁：${bad[0].unreachable}${bad.length > 1 ? ' 等' : ''}`);
  if (!known.length) for (const x of plan[m].filter((x) => x.status === 'new' && !x.unreachable)) console.log(`  新頁 ${x.page}`);
}
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// 兩份頁面清單都只換掉這次跑到的模組：寫之前重讀磁碟上的版本。以前是把開跑時讀進來的整份寫回去，
// 同時跑兩包（例如資產管理＋其他四個模組）時，後寫的會把先寫的模組蓋掉或蓋回舊值（2026-10-28 發生）
const saveMaster = () => {
  fs.mkdirSync(path.dirname(MASTER), { recursive: true });
  const disk = readJson(MASTER) || { modules: {} };
  disk.modules ||= {};
  for (const m of modules) if (master.modules[m]) disk.modules[m] = master.modules[m];
  fs.writeFileSync(MASTER, JSON.stringify(disk, null, 2));
};
const saveDayPages = () => {
  const f = path.join(OUT, 'pages.json');
  const old = readJson(f) || {};
  const others = (o) => Object.fromEntries(Object.entries(o || {}).filter(([m]) => !modules.includes(m)));
  const missingNow = [...LIST_ACTIVE].filter((p) => !Object.values(plan).flat().some((x) => x.page === p) && (!ONLY_MODULES.length || ONLY_MODULES.includes(moduleOf(p))));
  fs.writeFileSync(f, JSON.stringify({
    at: new Date().toISOString(),
    plan: { ...others(old.plan), ...plan },
    missing: [...(old.missing || []).filter((p) => !modules.includes(moduleOf(p))), ...missingNow],
    changes: { ...others(old.changes), ...changes },
  }, null, 2));
};
saveMaster();
const missing = [...LIST_ACTIVE].filter((p) => !Object.values(plan).flat().some((x) => x.page === p) && (!ONLY_MODULES.length || ONLY_MODULES.includes(moduleOf(p))));
if (missing.length) console.log(`\nexplore_pages.txt 有、清單沒有：${missing.join('、')}`);
const ipam = Object.values(plan).flat().filter((x) => /^\/ipam/.test(x.page));
console.log(`IPAM 頁數：${ipam.length}（打不開 ${ipam.filter((x) => x.unreachable).length}）`);
const allBad = Object.values(plan).flat().filter((x) => x.unreachable);
if (allBad.length) console.log(`⛔ 共 ${allBad.length} 頁打不開，材料包會跳過這些頁；多半是帳號沒有那個模組的權限，請先確認 .env 的帳號有權限`);
saveDayPages();
if (LIST_ONLY) {
  await browser.close();
  console.log(`\n只找頁（--list-only），清單在 ${path.relative(ROOT, path.join(OUT, 'pages.json'))}`);
  process.exit(0);
}

// 2. 環境檢查＋唯讀幾層（--parallel=N：N 個模組同時做，唯讀不會互相影響）
// 環境檢查看 state/env-check.json；沒有、超過 1 小時、或缺這次要跑的模組，就先跑 env_check.mjs（只讀）
const ENV_CHECK = paths.state('env-check.json');
const readEnvCheck = () => { try { return JSON.parse(fs.readFileSync(ENV_CHECK, 'utf8')); } catch { return null; } };
// 可用＝同一個環境、1 小時內、這次的模組都有；env_check 跑失敗時舊檔不能拿來放行（10-28 Critic）
// 12-15：這次的模組有任何一個不是「可以做」就重查，不沿用（.89 修好後 1 小時內重跑，一直被舊的「資料不夠」擋）
const envCheckOk = (e) => !envCheckProblem(e, { base: B, modules });
let envCheck = null;
if (!FORCE) {
  envCheck = readEnvCheck();
  if (!envCheckOk(envCheck)) {
    // 「[代號] 名稱 開始 時:分」是辦公室「現在：…」認的格式（office_view.mjs STEP_RE）；檢查完要接一行「探索即測試 開始」，不然畫面會一直停在「環境檢查」
    const hm = () => new Date().toTimeString().slice(0, 5);
    console.log(`\n[1E] 環境檢查 開始 ${hm()}`);
    // 模組寫中文名（12-18：寫成 basicsetting）；名字跟各模組首頁在 master 裡的名稱一樣
    const nameOf = (m) => master.modules[m]?.pages?.find((x) => x.page === `/${m}/#/`)?.name || m;
    console.log(`先做環境檢查：${envCheckProblem(envCheck, { base: B, modules, nameOf })}`);
    const r = spawnSync(process.execPath, ['scripts/jobs/env_check.mjs', `--module=${modules.join(',')}`], { windowsHide: true, stdio: 'inherit' });
    console.log(`[1E] 探索即測試 開始 ${hm()}`);
    envCheck = readEnvCheck();
    if (r.status !== 0 || !envCheckOk(envCheck)) {
      console.log(`⛔ env_check.mjs 沒跑成功（結束碼 ${r.status}），這次的模組都不做`);
      envCheck = { modules: [] };
    }
  }
}
const prefixes = new Set();
const pageFile = (p) => path.join(OUT, moduleOf(p), `${fileName(p)}.json`);
// 點進去送出做哪些頁：除了 deep-skip（人標的只做唯讀）都做，新頁也做（使用者 10-30）。
// 各模組首頁（/<模組>/#/）是空的入口頁，只做唯讀（10-29 查過；10-30 資產管理 首頁卻跑了點進去送出）
const isHome = (p) => /^\/[^/]+\/#\/$/.test(p);
const canDeep = (x) => x.status !== 'deep-skip' && !isHome(x.page);
const deepFileOf = (p) => path.join(OUT, '_deep', `${p.replace(/^\//, '').replace(/[^a-zA-Z0-9_一-鿿-]/g, '_')}.json`);

// ───────── 每頁進度（<模組>/progress.json）：唯一來源，摘要都由它重算 ─────────
// 一個模組同一時間只有一個行程在寫（點進去送出有分模組鎖），所以一個模組一份檔就不會互相蓋
const progFile = (m) => path.join(OUT, m, 'progress.json');
const loadProg = (m) => readJson(progFile(m)) || { module: m, pages: {} };
function setProg(m, fn) {
  fs.mkdirSync(path.join(OUT, m), { recursive: true });
  const p = loadProg(m);
  fn(p);
  fs.writeFileSync(progFile(m), JSON.stringify(p, null, 2));
}
const markPage = (m, page, layer, rec) => setProg(m, (p) => {
  (p.pages[page] ||= {})[layer] = { ...rec, at: new Date().toISOString(), version: VERSION[layer] };
});
const isStale = (e, layer) => e?.status === 'done' && e.version !== VERSION[layer];
function shouldRun(m, page, layer) {
  const e = loadProg(m).pages[page]?.[layer];
  if (REDO === 'all') return true;
  if (REDO === 'stale') return isStale(e, layer);
  if (REDO === 'failed') return e?.status === 'failed';
  return e?.status !== 'done';
}

// 種子：空環境的模組資料全靠種子，點進去送出會把它刪光（10-30 資產組態與風險 範本、排程、機關都被刪，
// 後面的頁打開是空表格、續跑時 env_check 判空環境整個模組被擋）。使用者 10-30 選：每頁點進去送出前補一次種子
// （種子程式可重複跑：已經有的跳過、少了的補建）。有大量既有資料的模組不用（刪幾筆沒影響）
const SEEDS = { gcb: 'scripts/seed/seed_gcb.mjs', ipamFixed: 'scripts/seed/seed_ipam.mjs', ipamMobile: 'scripts/seed/seed_ipam.mjs' };
const seedSummary = (out) => {
  const made = Number(out.match(/建立 (\d+)/)?.[1] || 0);
  const failed = Number(out.match(/失敗 (\d+)/)?.[1] || 0);
  return { made, failed, line: out.trim().split(/\r?\n/).filter((l) => /建立 \d+/.test(l)).pop() || out.trim().split(/\r?\n/).pop() };
};
async function reseed(m) {
  if (!SEEDS[m]) return;
  const r = await runChild([SEEDS[m]], m, false);
  const s = seedSummary(r.lines.join('\n'));
  if (r.code !== 0 || s.failed) console.log(`  ⚠️ 補種子失敗（${SEEDS[m]}，結束碼 ${r.code}）：${s.line}`);
  else if (s.made) console.log(`  🌱 補種子：${s.line}`);
}

// 資料前提：照 env_check 的判定，不是「可以做」就不做（不自動放行，使用者 10-28 決定）
// 例外：判「還沒灌種子」、又有種子程式的模組，先灌再做（種子被前一輪點進去送出刪光時，續跑才不會整個模組被擋）
const allowed = {};
// 灌種子會寫資料：先拿這個模組的環境鎖（11-27 P8：以前直接灌，鎖要到點進去送出才拿）；--no-lock＝呼叫端已經拿了
async function envAllows(m) {
  if (FORCE) return true;
  if (m in allowed) return allowed[m];
  const c = envCheck?.modules?.find((x) => x.module === m);
  let skipped = c?.verdict === '可以做' ? null : c ? `環境檢查：${c.verdict}（${c.why}）` : '環境檢查：沒有這個模組的結果';
  if (skipped && SEEDS[m] && /種子/.test(c?.why || '')) {
    const g = await seedWithLock({
      noLock: NO_LOCK,
      acquire: async () => {
        const r = await runChild(['scripts/jobs/env_lock.mjs', 'acquire', `--purpose=材料包灌種子_${m}`, `--scope=${m}`, `--pid=${process.pid}`, '--wait-min=180'], m, false);
        return r.code === 0 ? r.lines.filter(Boolean).pop() || '' : '';
      },
      release: async (token) => { spawnSync(process.execPath, ['scripts/jobs/env_lock.mjs', 'release', `--token=${token}`], { windowsHide: true }); },
      seed: async () => spawnSync(process.execPath, [SEEDS[m]], { windowsHide: true, encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } }),
    });
    if (!g.locked) console.log(`\n[${m}] 🌱 ${skipped}：要先灌種子，但拿不到環境鎖，不灌`);
    else {
      const r = g.result;
      const s = seedSummary(`${r.stdout || ''}${r.stderr || ''}`);
      if (r.status === 0 && !s.failed) {
        console.log(`\n[${m}] 🌱 ${skipped} → 先灌種子：${s.line}，照常做`);
        skipped = null;
      } else console.log(`\n[${m}] 🌱 先灌種子失敗：${s.line}`);
    }
  }
  setProg(m, (p) => {
    p.dataCheck = c ? { at: c.checkedAt || envCheck.at, verdict: c.verdict, why: c.why, fix: c.fix } : { verdict: '沒有檢查結果' };
    p.skipped = skipped || undefined;
  });
  if (skipped) console.log(`\n[${m}] ⛔ ${skipped}，這個模組不做${c?.fix ? `。要處理：${c.fix}` : ''}（確定要做加 --force）`);
  return (allowed[m] = !skipped);
}

// onlyPage：只做這一頁（先試跑時，代表頁要先有唯讀結果才比對得了日期欄位）
async function readonlyModule(m, page, net, onlyPage) {
  fs.mkdirSync(path.join(OUT, m), { recursive: true });
  fs.mkdirSync(path.join(OUT, '_aria'), { recursive: true });
  if (!(await envAllows(m))) return;
  const all = plan[m].filter((x) => !x.unreachable && (onlyPage ? x.page === onlyPage : onlyHit(x.page)));
  const targets = all.filter((x) => shouldRun(m, x.page, 'readonly'));
  if (targets.length < all.length) console.log(`\n[${m}] 唯讀：跳過 ${all.length - targets.length} 頁（${REDO ? `--redo=${REDO}` : '已做完'}），這次做 ${targets.length} 頁`);
  for (const x of targets) {
    try {
      const rec = await captureReadonly(page, net, x.page);
      Object.assign(rec, { module: m, name: x.name, status: x.status, linked: x.linked });
      x.layout = rec.layout.type;
      for (const a of rec.load.apis) prefixes.add(a.path.split('/').filter(Boolean)[0]);
      // 重跑唯讀不能蓋掉之前點進去送出的結果
      const old = readJson(pageFile(x.page));
      if (old?.deep) rec.deep = old.deep;
      fs.writeFileSync(path.join(OUT, '_aria', `${fileName(x.page)}.yaml`), rec.aria, 'utf8');
      fs.writeFileSync(pageFile(x.page), JSON.stringify(rec, null, 2));
      markPage(m, x.page, 'readonly', { status: 'done' });
      const writes = [...(rec.hover.writes || []), ...(rec.filters?.writes || []), ...rec.dialogs.flatMap((d) => d.writes || [])];
      const f = rec.filters?.fields || [];
      console.log(`  ✅ ${x.page.padEnd(48)} hover ${rec.hover.items.length}、篩選欄位 ${f.length}（日期 ${f.filter((y) => y.kind === 'date').length}、標籤 ${f.filter((y) => y.kind === 'tag').length}）、視窗 ${rec.dialogs.filter((d) => d.opened).length}/${rec.dialogs.length}${rec.load.errors.length ? `、開頁 API 錯誤 ${rec.load.errors.length}` : ''}${writes.length ? `、⚠ 唯讀期間有寫入請求 ${writes.length}` : ''}`);
    } catch (e) {
      const msg = String(e.message).split('\n')[0];
      // 用清單跑（沒重新找頁）時，打不開要到這裡才知道；記下來，後面點進去送出就會跳過
      if (msg.startsWith('打不開')) x.unreachable = msg.replace(/^打不開：/, '');
      markPage(m, x.page, 'readonly', { status: 'failed', error: msg });
      console.log(`  ❌ ${x.page}：${msg}`);
    }
  }
}
// 頁面清單（給產生器用）：網址、頁名、版型、狀態。產生器照這份決定要產生哪些頁、用哪一支產生
// 這一包留一份，常駐清單 state/materials/pages.json 也更新（下次直接用）。每組唯讀做完就存一次
function savePageLists(ms) {
  for (const m of ms) if (master.modules[m]) master.modules[m].pages = plan[m];
  saveMaster();
  saveDayPages();
}

// 3. 點進去送出（子行程跑 deep_explore，會改資料）
//    --parallel=N：不同組的模組同時跑，同一組（同一把模組鎖）照順序，免得互相改到資料
function runChild(args, tag, echo = true) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { windowsHide: true, env: { ...process.env, MSYS_NO_PATHCONV: '1', ...(fs.existsSync(AUTH_FILE) ? { EXPLORE_AUTH: AUTH_FILE } : {}) } });
    let fails = 0;
    const lines = [];
    const pipe = (stream) => {
      let buf = '';
      stream.on('data', (d) => {
        buf += d;
        const ls = buf.split(/\r?\n/);
        buf = ls.pop();
        for (const l of ls) {
          lines.push(l);
          if (l.includes('點擊失敗')) fails++;
          if (echo) console.log(PARALLEL > 1 ? `[${tag}] ${l}` : l);
        }
      });
    };
    pipe(child.stdout);
    pipe(child.stderr);
    child.on('close', (code) => resolve({ code, fails, lines }));
  });
}

// 點進去送出每個模組自己拿分模組的環境鎖（契約_環境鎖.md），做完放掉；--no-lock＝呼叫端已經拿了
async function withModuleLock(m, fn) {
  if (NO_LOCK) return fn();
  const r = await runChild(['scripts/jobs/env_lock.mjs', 'acquire', `--purpose=材料包點進去送出_${m}`, `--scope=${m}`, `--pid=${process.pid}`, '--wait-min=180'], m, false);
  const token = r.lines.filter(Boolean).pop();
  if (r.code !== 0 || !token) {
    console.log(`\n[${m}] ⛔ 拿不到環境鎖，點進去送出不做：${r.lines.filter(Boolean).slice(-2).join(' ')}`);
    setProg(m, (p) => { p.deepBlocked = '拿不到環境鎖'; });
    return;
  }
  setProg(m, (p) => { delete p.deepBlocked; });
  try {
    return await fn();
  } finally {
    spawnSync(process.execPath, ['scripts/jobs/env_lock.mjs', 'release', `--token=${token}`], { windowsHide: true });
  }
}

// 這次真的跑了幾頁點進去送出（11-27：deep 0 頁時收尾不能說「改過資料」，結果要寫只做唯讀）
let deepRan = 0;
async function deepPage(m, x, tag = m) {
  console.log(`\n[${tag}] 點進去送出：${x.page}`);
  deepRan++;
  await reseed(m);
  const prev = loadProg(m).pages[x.page]?.deep;
  const r = await runChild(['scripts/explore/deep_explore.mjs', `--page=${x.page}`, `--out=${path.join(OUT, '_deep')}`, '--date-tag', `--max=${MAX}`, ...(HEADLESS ? [] : ['--headed'])], tag);
  const deepFile = deepFileOf(x.page);
  if (r.code !== 0 || !fs.existsSync(deepFile)) {
    markPage(m, x.page, 'deep', { status: 'failed', error: `deep_explore 結束碼 ${r.code}`, clickFailures: r.fails });
    return;
  }
  const deep = JSON.parse(fs.readFileSync(deepFile, 'utf8'));
  for (const s of deep.screens || []) for (const a of s.apis || []) prefixes.add(a.path.split('/').filter(Boolean)[0]);
  // 上次點得到東西、這次一顆都沒有：多半是同一包前面的點進去送出把資料用掉了（FW規則檢視 › 防火牆盤點統計，
  // 稽核事件被 防火牆稽核啟動 改掉，2026-10-29）。結果照存，但標起來，要重置環境後再重跑
  const dataGone = deep.actions || prev?.status !== 'done' ? undefined
    : prev.dataGone || (prev.actions > 0 ? `上次點了 ${prev.actions} 次、這次 0 次，資料可能被前面的點進去送出用掉了` : undefined);
  if (dataGone) console.log(`  ⚠️ ${dataGone}`);
  // 這頁曾經刪改過哪些資料：累積下來（重跑時資料已經被刪光、這次沒刪到，也不能忘記它會刪），給 orderPages 排順序
  const changed = (deep.screens || []).flatMap((s) => s.apis || []).filter((a) => /DELETE|PATCH|PUT/.test(a.method)).map((a) => collection(a.path));
  const changes = [...new Set([...(prev?.changes || []), ...changed])].sort();
  markPage(m, x.page, 'deep', { status: 'done', actions: deep.actions, hitActionLimit: deep.hitActionLimit, findings: deep.findings.length, clickFailures: r.fails, dataGone, changes });
  const rec = readJson(pageFile(x.page));
  if (rec) {
    rec.deep = { file: path.relative(OUT, deepFile).split(path.sep).join('/'), ...deep };
    fs.writeFileSync(pageFile(x.page), JSON.stringify(rec, null, 2));
  }
}

// 試跑：代表頁的結果要過這幾項，才開整個模組（PRD_材料包順跑.md 第二批）
const norm = (s) => String(s || '').replace(/[\s:：*]/g, '');
function pilotProblems(pilot) {
  const deep = readJson(deepFileOf(pilot.page));
  if (!deep) return ['沒有點進去送出的結果（deep_explore 失敗）'];
  const S = deep.screens || [];
  const last = (s) => s.path[s.path.length - 1] || '';
  const clicked = (s) => !/^(skip|close-button)/.test(s.result);
  const problems = [];
  // 匯出 11-04 起要點（deep_explore 查下載檔格式），只擋 Rapid7（連外）
  const exported = S.filter((s) => /Rapid7/i.test(last(s)) && clicked(s));
  if (exported.length) problems.push(`點到了 Rapid7：${exported.map(last).join('、')}`);
  if (pilot.checks.has('filter') && !S.some((s) => /el-popper/.test(s.result))) problems.push('沒進篩選面板');
  if (pilot.checks.has('date')) {
    const rec = readJson(pageFile(pilot.page));
    const dates = (rec?.filters?.fields || []).filter((f) => f.kind === 'date').map((f) => norm(f.name));
    const done = S.filter((s) => s.path.length >= 2 && clicked(s)).map((s) => norm(last(s)));
    const miss = dates.filter((d) => !done.some((x) => x && (x.includes(d) || d.includes(x))));
    if (!rec) problems.push('沒有唯讀結果，比對不了篩選面板有哪些日期欄位（先跑 --layer=readonly）');
    else if (!dates.length) problems.push('唯讀結果裡篩選面板沒有日期欄位，代表頁可能挑錯了');
    else if (miss.length) problems.push(`篩選面板的日期沒操作到：${miss.join('、')}`);
  }
  if (pilot.checks.has('submit') && !S.some((s) => s.wrote)) problems.push('沒有打到任何寫入 API（表單沒送出去）');
  // 點到上限就停，後面的可能根本還沒輪到（10-29 用 --max=5 驗證時兩個模組都誤判沒過）
  if (problems.length && deep.hitActionLimit) problems.push(`點到上限 ${deep.actions} 次就停了，可能還沒輪到；試跑要用夠大的 --max（預設 80）`);
  return problems;
}

// 同模組頁面順序：A 開頁就要讀的資料，B 點進去送出會刪改 → A 先跑（2026-10-29：FW規則檢視 › 防火牆Rule同步
// 刪稽核事件，防火牆盤點統計 重跑就沒資料）。自動規則看「A 唯讀時開頁的 GET」對「B 上次點進去送出的
// DELETE／PATCH／PUT」；第一次跑還沒有送出紀錄，靠 explore_rules.mjs 的 ORDER_RULES
// 刪改的路徑去掉 id 那段以後的部分＝哪一類資料：數字 id、單號（S20260424-00001）、IP
const collection = (p) => p.replace(/\/(\d+|[A-Z]\d{8}-\d{5}|\d{1,3}(\.\d{1,3}){3})\/.*$/, '/');
function orderPages(m, pages) {
  const shell = /^\/authcoreapi\/(role-menu|common_use|sys\/mail-feedback|user)\//; // 每頁都打的外框 API 不算
  const reads = new Map(pages.map((x) => [x.page, (readJson(pageFile(x.page))?.load?.apis || []).filter((a) => a.method === 'GET' && !shell.test(a.path)).map((a) => a.path)]));
  const prog = loadProg(m);
  // 這一包還沒送出紀錄（新的一天第一次跑）：往前找最近一包有這頁送出紀錄的（state/materials/<日期>/_deep/）
  const PKGS = paths.state('materials');
  const older = fs.existsSync(PKGS) ? fs.readdirSync(PKGS).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse() : [];
  const deepOf = (p) => readJson(deepFileOf(p)) || older.map((d) => readJson(path.join(PKGS, d, '_deep', path.basename(deepFileOf(p))))).find(Boolean);
  const writes = new Map(pages.map((x) => [x.page, [...new Set([...(prog.pages[x.page]?.deep?.changes || []), ...(deepOf(x.page)?.screens || [])
    .flatMap((s) => s.apis || []).filter((a) => /DELETE|PATCH|PUT/.test(a.method)).map((a) => collection(a.path))])]]));
  const edges = []; // { first, after, why }
  for (const a of pages) for (const b of pages) {
    if (a === b) continue;
    const hit = writes.get(b.page).find((w) => reads.get(a.page).some((r) => r.startsWith(w) || w.startsWith(r)));
    if (hit) edges.push({ first: a.page, after: b.page, why: `${b.name || b.page} 會改 ${hit}` });
  }
  for (const r of ORDER_RULES) if (pages.some((x) => x.page === r.first) && pages.some((x) => x.page === r.after)) edges.push(r);
  // 照原本順序，誰的「要先跑的頁」都排過了就輪到誰；有循環就照原本順序硬排（記下來）
  const left = [...pages];
  const out = [];
  while (left.length) {
    const i = left.findIndex((x) => !edges.some((e) => e.after === x.page && left.some((y) => y.page === e.first)));
    out.push(...left.splice(i < 0 ? 0 : i, 1));
    if (i < 0) console.log(`  [${m}] ⚠ 頁面順序有循環，照原本順序：${out.at(-1).page}`);
  }
  return { pages: out, edges };
}

// 分線（split 行）：有順序關係（orderPages 的邊）連在一起的頁放同一條線、線內照原本順序；
// 其他頁大的一串先放、每次放進目前頁數最少的線。同一個 Node 行程裡同時跑幾個 deep_explore 子行程，
// 進度檔是同步讀改寫、不會互蓋；整個模組照舊共用一把分模組鎖
function splitLanes(m, ordered) {
  const n = Math.min(SPLIT[m] || 1, ordered.pages.length);
  if (n <= 1) return [ordered.pages];
  const root = new Map(ordered.pages.map((x) => [x.page, x.page]));
  const find = (p) => (root.get(p) === p ? p : find(root.get(p)));
  for (const e of ordered.edges) if (root.has(e.first) && root.has(e.after)) root.set(find(e.first), find(e.after));
  const chains = new Map();
  for (const x of ordered.pages) (chains.get(find(x.page)) || chains.set(find(x.page), []).get(find(x.page))).push(x);
  const lanes = Array.from({ length: n }, () => []);
  for (const c of [...chains.values()].sort((a, b) => b.length - a.length)) lanes.reduce((a, b) => (b.length < a.length ? b : a)).push(...c);
  // 線內照 orderPages 排好的順序
  const idx = new Map(ordered.pages.map((x, i) => [x.page, i]));
  return lanes.filter((l) => l.length).map((l) => l.sort((a, b) => idx.get(a.page) - idx.get(b.page)));
}

const deepPagesOf = (m) => plan[m].filter((x) => !x.unreachable && canDeep(x) && (onlyHit(x.page)));
const pilotOf = (m) => (NO_PILOT ? null : PILOTS.find((x) => deepPagesOf(m).some((y) => y.page === x.page)));
// 試跑代表頁：回 true＝過了（或這個模組沒有代表頁）、false＝沒過（這個模組不做點進去送出）
// 同一包裡試跑過、而且程式沒改：續跑不用再試
// 這次執行裡每個模組只試跑一次（先試跑那一步跑過，deepModule 再問時直接回結果）；沒過的下次重下指令會再試
const pilotDone = {};
async function pilotModule(m) {
  if (m in pilotDone) return pilotDone[m];
  const pilot = pilotOf(m);
  if (!pilot || !(await envAllows(m))) return true;
  const prog = loadProg(m);
  const e = prog.pages[pilot.page]?.deep;
  const fresh = e?.status === 'done' && e.version === VERSION.deep;
  if (prog.pilot?.ok && prog.pilot.version === VERSION.deep && fresh) return (pilotDone[m] = true);
  const all = deepPagesOf(m);
  const ordered = orderPages(m, all);
  console.log(`\n[${m}] 試跑代表頁：${pilot.page}（檢查：${[...pilot.checks, '沒點 Rapid7'].join('、')}）`);
  const clash = [...new Set(ordered.edges.filter((x) => x.after === pilot.page).map((x) => `${x.first}：${x.why}`))];
  if (clash.length) console.log(`  ⚠ 代表頁會改到別頁要用的資料（${clash.join('；')}），那幾頁的結果可能變少；換一頁代表頁比較好（scripts/explore/explore_rules.mjs PILOTS）`);
  let problems = null;
  await withModuleLock(m, async () => {
    if (!fresh) await deepPage(m, all.find((y) => y.page === pilot.page));
    problems = pilotProblems(pilot);
  });
  if (!problems) return (pilotDone[m] = false); // 拿不到鎖（deepBlocked 已記）
  setProg(m, (p) => { p.pilot = { page: pilot.page, ok: !problems.length, problems, clash: clash.length ? clash : undefined, at: new Date().toISOString(), version: VERSION.deep }; });
  if (problems.length) console.log(`\n[${m}] ⛔ 試跑沒過：${problems.join('；')}。這個模組點進去送出不做（唯讀照做）；修好程式後重下同一個指令`);
  else console.log(`\n[${m}] ✅ 試跑通過`);
  return (pilotDone[m] = !problems.length);
}

async function deepModule(m) {
  if (!(await envAllows(m))) return;
  if (!(await pilotModule(m))) return;
  const all = deepPagesOf(m);
  // 代表頁剛試跑完就不用再跑一次（--redo=all 時 shouldRun 會說要跑）
  const pilotPage = pilotOf(m)?.page;
  const ordered = orderPages(m, all.filter((x) => shouldRun(m, x.page, 'deep') && !(x.page === pilotPage && loadProg(m).pilot?.at > STARTED)));
  const targets = ordered.pages;
  if (targets.length < all.length) console.log(`\n[${m}] 點進去送出：跳過 ${all.length - targets.length} 頁（${REDO ? `--redo=${REDO}` : '已做完'}），這次做 ${targets.length} 頁`);
  if (!targets.length) return;
  if (ordered.edges.length) console.log(`\n[${m}] 頁面順序（會互相影響）：${ordered.edges.map((e) => `${e.first} 先於 ${e.after}（${e.why}）`).join('；')}`);
  const lanes = splitLanes(m, ordered);
  if (lanes.length > 1) console.log(`\n[${m}] 點進去送出分 ${lanes.length} 條線：${lanes.map((l, i) => `#${i + 1} ${l.length} 頁`).join('、')}`);
  await withModuleLock(m, async () => {
    await Promise.all(lanes.map(async (l, i) => {
      for (const x of l) await deepPage(m, x, lanes.length > 1 ? `${m}#${i + 1}` : m);
    }));
  });
}
// --order-only：只印點進去送出的頁面順序（會互相影響的排法），不點任何東西
if (has('order-only')) {
  for (const m of modules) {
    const all = (plan[m] || []).filter((x) => !x.unreachable && canDeep(x));
    const o = orderPages(m, all);
    console.log(`\n[${m}] 點進去送出順序：${o.pages.map((x) => x.name || x.page).join(' → ')}`);
    for (const e of o.edges) console.log(`  ${e.first} 先於 ${e.after}：${e.why}`);
    const lanes = splitLanes(m, o);
    if (lanes.length > 1) lanes.forEach((l, i) => console.log(`  線 #${i + 1}（${l.length} 頁）：${l.map((x) => x.name || x.page).join(' → ')}`));
  }
  setTimeout(() => process.exit(0), 200);
  await new Promise(() => {});
}
// 2＋3. 一條線一組模組（同一把模組鎖的在同一條線，scripts/explore/explore_rules.mjs）：這組唯讀做完，接著做這組的點進去送出。
// 以前是全部模組唯讀做完才開始送出，最慢的（資產管理）唯讀拖住其他線；模組之間不互相影響，不用等（使用者 10-29 同意）。
// 同一組（IPAM 固網、行網共用資料）整組唯讀做完才送出，免得先送出的改到另一個還沒看的
const groups = {};
for (const m of modules) (groups[groupOf(m)] ||= []).push(m);
const laneCount = Math.max(1, Math.min(PARALLEL, Object.keys(groups).length));
const lanePages = [{ page, net }];
if (DO_READONLY) for (let i = 1; i < laneCount; i++) {
  const p = await context.newPage(); // 同一個 context，登入狀態共用
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  lanePages.push({ page: p, net: watchNetwork(p) });
}
if (PARALLEL > 1) console.log(`\n${laneCount} 條線同時跑：${Object.entries(groups).map(([g, ms]) => `${g}（${ms.join('→')}）`).join('、')}；每條線${DO_READONLY ? '先唯讀' : ''}${DO_READONLY && DO_DEEP ? '、再' : ''}${DO_DEEP ? '點進去送出' : ''}`);
// 即時進度（使用者 11-03：隨時看得到）：每 20 秒用 explore_status.mjs 把進度寫到 <包>/即時進度.md，VS Code 開著會自己更新
// 11-27 P13：有 --round-dir 另寫一份到這輪自己的資料夾（<包>/即時進度.md 同一天各輪共用會被蓋，辦公室讀那份所以照寫）；
// --only 只列選到的頁（explore_status.mjs 會列整個模組：「唯讀 1/13、還沒做 12」）
const PROGRESS_FILES = progressFiles({ out: OUT, roundDir: ROUND_DIR, join: path.join });
const putProgress = (done, body) => {
  for (const f of PROGRESS_FILES) {
    try {
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, `# 即時進度${done ? '（探索即測試跑完）' : '（每 20 秒更新）'}\n\n\`\`\`\n${body}\n\`\`\`\n`, 'utf8');
    } catch {}
  }
};
const writeProgress = (done = false) => {
  if (ONLYS.length) {
    const pages = modules.flatMap((m) => (plan[m] || []).filter((x) => !x.unreachable && onlyHit(x.page)).map((x) => ({ module: m, page: x.page, name: x.name, canDeep: canDeep(x) })));
    putProgress(done, [`探索進度　包：${path.relative(ROOT, OUT)}　現在：${new Date().toLocaleString('sv-SE')}`, '', ...onlyProgressLines(pages, loadProg)].join('\n'));
    return;
  }
  const c = spawn(process.execPath, ['scripts/explore/explore_status.mjs', `--out=${OUT}`], { windowsHide: true });
  let txt = '';
  c.stdout.on('data', (d) => { txt += d; });
  c.on('close', () => putProgress(done, txt.split(/\r?\n/).filter((l) => !/^環境鎖|^　　　　/.test(l)).join('\n')));
};
writeProgress();
const progressTimer = setInterval(writeProgress, 20000);
// 12-15：探索不再重產頁面物件（改成測試跑到對不上才修，scripts/pom-gen/pom_mismatch.mjs）
progressTimer.unref();
await pool(Object.values(groups), laneCount, async (ms, lane) => {
  // 先試跑（契約_材料包加速.md）：只有一個模組的線，先做代表頁的唯讀＋點進去送出，幾分鐘內就知道程式行為對不對；
  // 再做其他頁的唯讀。沒過的模組唯讀照做（不改資料）、送出不做。
  // 同一組多個模組（IPAM 固網、行網共用資料）照舊：整組唯讀做完才送出（含試跑），免得先送出的改到另一個還沒看的
  if (DO_READONLY && DO_DEEP && ms.length === 1) {
    const pilot = pilotOf(ms[0]);
    if (pilot) {
      await readonlyModule(ms[0], lanePages[lane].page, lanePages[lane].net, pilot.page);
      await pilotModule(ms[0]);
    }
  }
  if (DO_READONLY) {
    for (const m of ms) await readonlyModule(m, lanePages[lane].page, lanePages[lane].net);
    savePageLists(ms);
  }
  if (DO_DEEP) for (const m of ms) {
    await deepModule(m);
  }
});
clearInterval(progressTimer);
writeProgress(true);
await browser.close();
savePageLists(modules);

// 4. API 文件：照實際打過的前綴抓，內容相同的只存一份
// 前綴要掃整包（11-03 業務流程 session：10-30、11-03 的 _api-schema 是空的）——以前只收「這次執行跑到的頁」，
// 續跑時做完的頁都跳過，一個前綴都沒有。改成整包每頁的開頁 API＋點進去送出打過的 API 都算
for (const m of fs.readdirSync(OUT).filter((d) => !d.startsWith('_') && fs.statSync(path.join(OUT, d)).isDirectory())) {
  for (const f of fs.readdirSync(path.join(OUT, m)).filter((x) => x.endsWith('.json') && !['progress.json', 'summary.json'].includes(x))) {
    for (const a of readJson(path.join(OUT, m, f))?.load?.apis || []) prefixes.add(a.path.split('/').filter(Boolean)[0]);
  }
}
if (fs.existsSync(path.join(OUT, '_deep'))) {
  for (const f of fs.readdirSync(path.join(OUT, '_deep')).filter((x) => x.endsWith('.json'))) {
    for (const s of readJson(path.join(OUT, '_deep', f))?.screens || []) for (const a of s.apis || []) prefixes.add(a.path.split('/').filter(Boolean)[0]);
  }
}
const schemaDir = path.join(OUT, '_api-schema');
fs.mkdirSync(schemaDir, { recursive: true });
const schemaIndex = {};
const byHash = {};
for (const prefix of [...prefixes].filter(Boolean).sort()) {
  try {
    const res = await fetch(`${B}/${prefix}/schema/`);
    const text = await res.text();
    if (!res.ok || !/^openapi:/m.test(text.slice(0, 200))) {
      schemaIndex[prefix] = { status: res.status, note: '沒有 OpenAPI 文件' };
      continue;
    }
    const hash = crypto.createHash('sha1').update(text).digest('hex');
    if (byHash[hash]) {
      schemaIndex[prefix] = { sameAs: byHash[hash] };
      continue;
    }
    byHash[hash] = prefix;
    fs.writeFileSync(path.join(schemaDir, `${prefix}.yaml`), text, 'utf8');
    schemaIndex[prefix] = { file: `${prefix}.yaml`, paths: (text.match(/^ {2}\/\S*:$/gm) || []).length };
  } catch (e) {
    schemaIndex[prefix] = { error: String(e.message) };
  }
}
// 同一天跑多次（先 A 模組、再 B 模組）要合併：讀舊的再寫回，只換掉這次跑到的模組
const oldSchema = readJson(path.join(schemaDir, 'index.json')) || {};
fs.writeFileSync(path.join(schemaDir, 'index.json'), JSON.stringify({ ...oldSchema, ...schemaIndex }, null, 2));

// 5. 收尾：摘要由各頁進度重算，永遠不整份覆寫（舊格式、沒有 progress.json 的模組保留原本的摘要）
const LAYOUTS = ['列表頁', '圖表頁', '卡片頁', '內嵌頁', '表單頁', '拓樸圖', '看不出來'];
function buildSummary(m) {
  const prog = loadProg(m);
  const pages = plan[m] || master.modules[m]?.pages || [];
  const recs = pages.map((x) => ({ x, rec: readJson(pageFile(x.page)), e: prog.pages[x.page] || {} }));
  const count = (layer, eligible) => {
    const rows = recs.filter(eligible);
    const of = (fn) => rows.filter(fn).map((r) => r.x.page);
    return {
      done: of((r) => r.e[layer]?.status === 'done' && !isStale(r.e[layer], layer)),
      stale: of((r) => isStale(r.e[layer], layer)),
      failed: of((r) => r.e[layer]?.status === 'failed'),
      todo: of((r) => !r.e[layer]),
      dataGone: of((r) => r.e[layer]?.dataGone),
    };
  };
  const ro = count('readonly', (r) => !r.x.unreachable);
  const dp = count('deep', (r) => !r.x.unreachable && (canDeep(r.x) || r.e.deep));
  const captured = ro.done.length + ro.stale.length;
  return {
    module: m,
    pages: pages.length,
    newPages: pages.filter((x) => x.status === 'new').map((x) => x.page),
    dataCheck: prog.dataCheck || null,
    skipped: !captured && prog.skipped ? prog.skipped : undefined,
    captured,
    loadErrors: recs.filter((r) => r.rec?.load?.errors?.length).map((r) => ({ page: r.x.page, errors: r.rec.load.errors })),
    readonlyWrites: recs.map((r) => ({ page: r.x.page, writes: r.rec ? [...(r.rec.hover?.writes || []), ...(r.rec.filters?.writes || []), ...(r.rec.dialogs || []).flatMap((d) => d.writes || [])] : [] })).filter((r) => r.writes.length),
    deep: recs.filter((r) => r.e.deep).map((r) => ({ page: r.x.page, ...(r.e.deep.status === 'failed' ? { error: r.e.deep.error } : { actions: r.e.deep.actions, hitActionLimit: r.e.deep.hitActionLimit, findings: r.e.deep.findings }), clickFailures: r.e.deep.clickFailures })),
    deepBlocked: prog.deepBlocked,
    pilot: prog.pilot,
    unreachable: pages.filter((x) => x.unreachable).map((x) => ({ page: x.page, why: x.unreachable })),
    layouts: Object.fromEntries(LAYOUTS.map((t) => [t, pages.filter((x) => x.layout === t).length])),
    progress: { readonly: ro, deep: dp },
  };
}
const oldIndex = readJson(path.join(OUT, 'index.json'));
const progModules = fs.readdirSync(OUT).filter((d) => fs.existsSync(progFile(d)));
const index = { base: B, at: new Date().toISOString(), out: OUT, modules: { ...(oldIndex?.modules || {}) } };
for (const m of progModules) {
  index.modules[m] = buildSummary(m);
  fs.writeFileSync(path.join(OUT, m, 'summary.json'), JSON.stringify(index.modules[m], null, 2));
}
index.apiSchema = { ...(oldIndex?.apiSchema || {}), ...schemaIndex };
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 2));

// 頁面 metadata（只寫本機檔案）＋檢查產出沒有資料值
// --only 只探索幾頁：帶 --partial，build_metadata 不清這個模組其他頁的舊檔（11-25：探索 部門資產統計 一頁，資產管理 另外 5 頁的檔被刪光）
const metaArgs = [`--pkg=${OUT}`, ...(METADATA_OUT ? [`--out=${METADATA_OUT}`] : []), ...(ONLY ? ['--partial'] : [])];
const meta = spawnSync(process.execPath, ['scripts/round/build_metadata.mjs', `--module=${modules.join(',')}`, ...metaArgs], { windowsHide: true, encoding: 'utf8' });
// metadata 更新了 → 頁面物件跟著重產（12-15：探索記到的列表查詢條件要進頁面物件，篩選測試才查得到資料）
if (!METADATA_OUT && meta.status === 0) spawnSync(process.execPath, ['scripts/pom-gen/build_pom.mjs'], { windowsHide: true, encoding: 'utf8' });
const metaCheck = spawnSync(process.execPath, ['scripts/round/build_metadata.mjs', '--check-no-data', ...(METADATA_OUT ? [`--out=${METADATA_OUT}`] : [])], { windowsHide: true, encoding: 'utf8' });

// 還沒完成.md：給人看的清單（每個有進度的模組，不只這次跑的）
const modName = (m) => master.modules[m]?.pages?.find((x) => x.page === `/${m}/#/`)?.name || m;
const pageName = (m, p) => `${modName(m)} › ${master.modules[m]?.pages?.find((x) => x.page === p)?.name || p}`;
const todoLines = [`# 材料包還沒完成的頁`, '', `包：${path.relative(ROOT, OUT)}　更新：${new Date().toLocaleString('sv-SE')}`, '',
  '續跑：重下同一個指令（做完的頁會跳過）；過期的頁要重跑加 `--redo=stale`，失敗的加 `--redo=failed`。', ''];
// --only 只列這次跑的模組、選到的頁（11-27：探索 1 頁，清單卻列整個模組「還沒做 12」）
if (ONLYS.length) todoLines.push(`只列這次選的頁（--only=${ONLY}）；整包狀況看 index.json 或不帶 --only 再跑一次收尾。`, '');
for (const m of todoModules(progModules, { runModules: modules, scoped: ONLYS.length > 0 })) {
  const s = { ...index.modules[m], progress: scopeProgress(index.modules[m].progress, onlyHit), deep: (index.modules[m].deep || []).filter((d) => onlyHit(d.page)) };
  todoLines.push(`## ${modName(m)}（${m}）`, '');
  if (s.skipped) todoLines.push(`- ⛔ 沒做：${s.skipped}`);
  if (s.pilot) todoLines.push(`- 試跑 ${pageName(m, s.pilot.page)}：${s.pilot.ok ? '✅ 通過' : `⛔ 沒過（${s.pilot.problems.join('；')}）`}`);
  if (s.deepBlocked) todoLines.push(`- ⛔ 點進去送出沒做：${s.deepBlocked}`);
  for (const [layer, label] of [['readonly', '唯讀'], ['deep', '點進去送出']]) {
    const c = s.progress[layer];
    const fails = layer === 'deep' ? s.deep.reduce((n, d) => n + (d.clickFailures || 0), 0) : 0;
    todoLines.push(`- ${label}：做完 ${c.done.length}、失敗 ${c.failed.length}、還沒做 ${c.todo.length}、過期 ${c.stale.length}${c.dataGone.length ? `、資料被用掉 ${c.dataGone.length}` : ''}${layer === 'deep' && s.deep.length ? `（點擊失敗共 ${fails} 次）` : ''}`);
    for (const [k, t] of [['failed', '失敗'], ['todo', '還沒做'], ['stale', '過期'], ['dataGone', '資料被用掉（重置環境後重跑）']]) for (const p of c[k]) todoLines.push(`  - ${t}：${pageName(m, p)}`);
  }
  todoLines.push('');
}
// 缺陷線索分類（契約_材料包加速.md）：環境限制、表單驗證擋下只給數字，「要看」逐筆列；原始線索不動
const clues = fs.existsSync(path.join(OUT, '_deep')) ? classify(path.join(OUT, '_deep')) : [];
fs.writeFileSync(path.join(OUT, '缺陷線索.json'), JSON.stringify(clues, null, 2));
const clueBy = (k) => clues.filter((r) => r.kind === k);
const clueRaw = clues.reduce((n, r) => n + r.count, 0);
todoLines.push('## 缺陷線索', '', `原始 ${clueRaw} 筆 → 合併 ${clues.length} 筆：環境限制 ${clueBy('環境限制').length}、已知缺陷 ${clueBy('已知缺陷').length}、表單驗證擋下 ${clueBy('表單驗證擋下').length}、**要看 ${clueBy('要看').length}**（先查 Notion Bug Tracker；確認是環境限制的加進 config/known_env_limits.txt、Notion 已有單的加進 config/known_defects.txt）`, '');
for (const r of clueBy('要看')) todoLines.push(`- ${pageName(moduleOf(r.page), r.page)}：${r.method ? `${r.method} ${r.api} → ` : ''}${r.status || '（沒有狀態碼）'} ×${r.count}（例：${r.paths[0]}${r.status ? '' : `；${r.sample}`}）`);
todoLines.push('');
fs.writeFileSync(path.join(OUT, '還沒完成.md'), todoLines.join('\n'), 'utf8');

// 6. 探索即測試：每頁判通過／失敗（設計_探索即測試.md 第 4 節）→ 結果.json、結果.md
//   失敗：開頁 API 4xx／5xx、點擊後的錯誤（缺陷線索「要看」那類）、規則查核不過（deep 的 checks ok:false）
//   不算失敗：已知環境限制（known_env_limits.txt）、Notion 已有單（known_defects.txt，列「要看」）、表單驗證擋下（400／422）、level:'warn' 的查核（列「要看」）
//   沒跑完：點進去送出沒做完／失敗／被擋——不判通過也不判失敗，獨立列出
const limits = loadLimits();
const limited = (page, api, status) => limits.some((l) => (l.page === '*' || l.page === page) && (l.api === '*' || api.includes(l.api)) && l.status === String(status));
const verdicts = [];
for (const m of modules) {
  const s = index.modules[m];
  if (!s || s.skipped) continue;
  const prog = loadProg(m);
  // 只探索幾頁（--only）只判那幾頁（11-18：測 1 頁，結果卻把整個模組沒跑的頁列成「沒跑完」）
  for (const x of (plan[m] || []).filter((x) => onlyHit(x.page))) {
    if (x.unreachable) { verdicts.push({ module: m, page: x.page, name: pageName(m, x.page), verdict: '失敗', fails: ['打不開（被導到 404，帳號沒權限或頁面不見）'], warns: [] }); continue; }
    const fails = [];
    const warns = [];
    for (const e of readJson(pageFile(x.page))?.load?.errors || []) {
      const [status, method, api] = e.split(' ');
      if (limited(x.page, api, status)) warns.push(`環境限制（不算失敗）：開頁 ${method} ${api} → ${status}`);
      else if (!['400', '422'].includes(status)) fails.push(`開頁 ${method} ${api} → ${status}`);
    }
    for (const c of clues.filter((r) => r.page === x.page && r.kind === '要看')) fails.push(`${c.method ? `${c.method} ${c.api} → ` : ''}${c.status || c.sample}（例：${c.paths[0]}）`);
    // Notion 已有單的（config/known_defects.txt）不判失敗，但列出來讓人知道還沒修
    // 已知環境限制（known_env_limits.txt）不判失敗，但一定列出來：測到 API 500 卻不寫，看不出有碰到（11-18 使用者）
    for (const c of clues.filter((r) => r.page === x.page && r.kind === '環境限制')) warns.push(`環境限制（不算失敗）：${c.method} ${c.api} → ${c.status} ×${c.count}：${c.why}`);
    for (const c of clues.filter((r) => r.page === x.page && r.kind === '已知缺陷')) warns.push(`已知（Notion 有單）：${c.why} ×${c.count}（${c.link}）`);
    const deep = canDeep(x) ? readJson(deepFileOf(x.page)) : null;
    for (const c of deep?.checks || []) {
      if (c.ok) continue;
      (c.level === 'warn' ? warns : fails).push(`${c.rule}：${c.detail}（${c.path.join(' → ')}）`);
    }
    const de = prog.pages[x.page]?.deep;
    const unfinished = canDeep(x) && (!de || de.status !== 'done' || de.version !== VERSION.deep || s.deepBlocked);
    const passed = (deep?.checks || []).filter((c) => c.ok).length;
    // 每條規則的結果（Notion 回寫用：Bug Tracker「對應測試」寫「探索即測試 › <頁> › <規則>」）；「錯誤」＝開頁／點擊後的錯誤
    const rules = {};
    const errored = fails.length > (deep?.checks || []).filter((c) => !c.ok && c.level !== 'warn').length;
    if (errored || !unfinished) rules['錯誤'] = errored ? 'failed' : 'passed';
    for (const c of deep?.checks || []) if (c.level !== 'warn') rules[c.rule] = !c.ok || rules[c.rule] === 'failed' ? 'failed' : 'passed';
    verdicts.push({ module: m, page: x.page, name: pageName(m, x.page), verdict: fails.length ? '失敗' : unfinished ? '沒跑完' : '通過', fails, warns, rules, passedChecks: passed, hitActionLimit: deep?.hitActionLimit || undefined });
  }
}
// 要注意（12-17 #10：以前只印在 log，卡片和報告都看不到）。card：true＝工單卡片上也要寫（跟這次測的頁有關）；
// 資料值檢查是 QA 自己的知識檔混到實際資料（IP、單號），跟這次測的頁無關，只放報告
// 改過資料：看每頁實際有沒有成功的寫入請求（wroteData），不是看跑了哪一層
const wrotePages = verdicts.filter((v) => wroteData(readJson(deepFileOf(v.page)))).map((v) => v.name.split(' › ').pop());
const notes = [
  wrotePages.length && { card: true, text: `這次有實際送出、改了受測系統的資料（${wrotePages.join('、')}）；下一輪正式測試前要重置環境、建種子` },
  meta.status !== 0 && { card: false, text: `頁面 metadata 沒產生成功：${(meta.stderr || meta.stdout || '').trim().split('\n').pop()}` },
  metaCheck.status !== 0 && { card: false, text: `系統知識檔裡混到實際資料值，要清掉：${(metaCheck.stdout || metaCheck.stderr || '').trim().split('\n').slice(-2).join(' ')}` },
].filter(Boolean);
fs.writeFileSync(path.join(OUT, '結果.json'), JSON.stringify({ at: new Date().toISOString(), verdicts, notes }, null, 2));
const vBy = (k) => verdicts.filter((v) => v.verdict === k);
// 做了哪一層寫在粗體那行裡（11-27：deep 0 頁工單只寫「✓ 全部通過」，看不出只做了唯讀；batch2／round_result_card 抄的是粗體那段）
const deepSkipped = modules.flatMap((m) => (plan[m] || []).filter((x) => !x.unreachable && onlyHit(x.page) && !canDeep(x)).map((x) => pageName(m, x.page)));
const LAYER_NOTE = layerNote({ doReadonly: DO_READONLY, doDeep: DO_DEEP, deepRan, deepSkipped: deepSkipped.slice(0, 5).concat(deepSkipped.length > 5 ? [`等 ${deepSkipped.length} 頁`] : []) });
const resLines = ['# 探索即測試結果', '', `包：${path.relative(ROOT, OUT)}　時間：${new Date().toLocaleString('sv-SE')}`, '',
  `**通過 ${vBy('通過').length}、失敗 ${vBy('失敗').length}、沒跑完 ${vBy('沒跑完').length}；${LAYER_NOTE}**（要看 ${verdicts.filter((v) => v.warns.length).length} 頁）`, '',
  ...(notes.length ? ['## 要注意', '', ...notes.map((n) => `- ⚠ ${n.text}`), ''] : [])];
for (const m of modules) {
  const vs = verdicts.filter((v) => v.module === m);
  if (!vs.length) continue;
  resLines.push(`## ${modName(m)}（通過 ${vs.filter((v) => v.verdict === '通過').length}／${vs.length}）`, '');
  for (const v of vs.filter((y) => y.verdict !== '通過' || y.warns.length)) {
    resLines.push(`- ${v.verdict === '失敗' ? '❌' : v.verdict === '沒跑完' ? '⏸' : '⚠'} ${v.name}：${v.verdict}`);
    for (const f of v.fails) resLines.push(`  - ${f}`);
    for (const w of v.warns) resLines.push(`  - 要看：${w}`);
  }
  resLines.push('');
}
// 每頁做了什麼（12-15 使用者：報告只有「通過 1」，點了什麼、結果怎樣只在 log 裡，看不懂）→ explore_report.mjs
const detail = verdicts.filter((v) => !(v.verdict === '失敗' && !v.rules)).flatMap((v) => pageDetail(v, { rec: readJson(pageFile(v.page)) || {}, deep: readJson(deepFileOf(v.page)), clues: clues.filter((r) => r.page === v.page) }));
if (detail.length) resLines.push('## 每頁做了什麼', '', ...detail);
fs.writeFileSync(path.join(OUT, '結果.md'), resLines.join('\n'), 'utf8');
// 這輪自己的一份（--round-dir）：state/materials/<日期>/ 同一天各模組共用，誰最後跑完就蓋掉，run_round 事後再複製可能拿到別的模組的
if (ROUND_DIR) {
  const rd = path.join(ROUND_DIR, '1E_探索即測試');
  fs.mkdirSync(rd, { recursive: true });
  fs.copyFileSync(path.join(OUT, '結果.json'), path.join(rd, '結果.json'));
  fs.writeFileSync(path.join(rd, '結果.md'), resLines.join('\n'), 'utf8');
}

console.log(`\n完成：${path.relative(ROOT, OUT)}（這次跑：${modules.join('、')}，層：${LAYER}${REDO ? `，--redo=${REDO}` : ''}）`);
for (const m of modules) {
  const s = index.modules[m];
  if (!s) continue;
  if (s.skipped) { console.log(`  ${m}：⛔ 沒做（${s.skipped}）`); continue; }
  const p = scopeProgress(s.progress, onlyHit);
  const line = (c) => `${c.done.length} 頁${c.failed.length ? `、失敗 ${c.failed.length}` : ''}${c.todo.length ? `、還沒做 ${c.todo.length}` : ''}${c.stale.length ? `、過期 ${c.stale.length}` : ''}${c.dataGone.length ? `、⚠ 資料被用掉 ${c.dataGone.length}` : ''}`;
  const pilot = s.pilot ? (s.pilot.ok ? '、試跑✅' : '、試跑⛔') : '';
  const extra = [s.unreachable.length && `打不開 ${s.unreachable.length} 頁`, s.newPages.length && `新頁 ${s.newPages.length}`, s.loadErrors.length && `開頁 API 錯誤 ${s.loadErrors.length} 頁`, s.readonlyWrites.length && `⚠ 唯讀期間有寫入請求 ${s.readonlyWrites.length} 頁`].filter(Boolean);
  console.log(`  ${m}：唯讀 ${line(p.readonly)}／點進去送出 ${line(p.deep)}${pilot}${extra.length ? `（${extra.join('、')}）` : ''}`);
}
console.log(`  API 文件：${Object.entries(schemaIndex).map(([k, v]) => `${k}${v.file ? `（${v.paths} 支）` : v.sameAs ? `＝${v.sameAs}` : '（無）'}`).join('、') || '（這次沒抓）'}`);
console.log(`  頁面 metadata：${meta.status === 0 ? '✅' : `❌ 結束碼 ${meta.status}：${(meta.stderr || meta.stdout || '').trim().split('\n').pop()}`}；資料值檢查：${metaCheck.status === 0 ? '✅' : `❌ ${(metaCheck.stdout || metaCheck.stderr || '').trim().split('\n').slice(-2).join(' ')}`}`);
console.log(`  缺陷線索：原始 ${clueRaw} → 合併 ${clues.length}（環境限制 ${clueBy('環境限制').length}、已知缺陷 ${clueBy('已知缺陷').length}、表單驗證擋下 ${clueBy('表單驗證擋下').length}、要看 ${clueBy('要看').length}）`);
console.log(`  還沒完成的頁：${path.relative(ROOT, path.join(OUT, '還沒完成.md'))}`);
console.log(`  探索即測試：通過 ${vBy('通過').length}、失敗 ${vBy('失敗').length}、沒跑完 ${vBy('沒跑完').length} → ${path.relative(ROOT, path.join(OUT, '結果.md'))}`);
console.log(`  做了哪一層：${LAYER_NOTE}`);
if (dataChangedWarning(wrotePages.length)) console.log(`\n${dataChangedWarning(wrotePages.length)}`);
// 新頁通知（11-20 使用者）：導覽列有、但還沒有頁面物件的頁 → 開問題卡問要不要產頁面物件（寫業務流程畫面版要用）。
// 查重鍵＝模組＋頁清單，同一批沒回答前不重開；開卡失敗（沒 NOTION_TOKEN）只印一行
{
  const pomPages = new Set(fs.readdirSync(path.join('pom', 'models')).filter((f) => f.endsWith('.json')).map((f) => { try { return JSON.parse(fs.readFileSync(path.join('pom', 'models', f), 'utf8')).page; } catch { return null; } }));
  for (const m of modules) {
    const s = index.modules[m];
    // 只看這次 --only 的頁、模組首頁不算（11-27：探索 1 頁卻對 /gcb/#/ 開卡）
    const fresh = newPageCandidates(s?.newPages, { pomPages, onlyHit });
    if (!fresh.length) continue;
    const r = spawnSync(process.execPath, ['scripts/jobs/question_card.mjs', 'open', '--type=判斷', '--who=使用者', `--module=${m}`,
      `--question=${m} 有 ${fresh.length} 頁還沒有頁面物件：${fresh.join('、')}。要產頁面物件嗎？（寫業務流程畫面版會用到；探索即測試照常會測）`,
      '--why=探索發現導覽列有這些頁，但 pom/models 沒有；新頁可能是更版加的', '--blocks=這幾頁的業務流程畫面版測試',
      '--fallback=先不產；之後有人寫到這幾頁的流程時再產', '--options=產頁面物件|先不用（不是要測的頁）', `--key=新頁 ${m} ${fresh.join(',')}`], { windowsHide: true, encoding: 'utf8' });
    console.log(r.status ? `  ⚠ 新頁問題卡沒開成：${(r.stderr || r.stdout || '').trim().split('\n').pop()}` : `  新頁 ${fresh.length} 頁沒有頁面物件 → 已開問題卡`);
  }
}
// Node 24 在 Windows 上 stdout 沒寫完就結束會變結束碼 127（10-28 實測），留一點時間
setTimeout(() => process.exit(0), 200);
