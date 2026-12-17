/**
 * 開跑前環境檢查（只讀，不寫任何資料）—— 專案管理/契約_開跑前環境檢查.md
 *
 * 逐模組看三件事，存成 state/env-check.json，同時印在畫面上：
 *   打得開：抽清單內的頁，看會不會被導到 404（帳號沒權限）
 *   資料量：抽幾個列表的總筆數；畫面上看得到的列全是種子（備註 QA-／AUTO_）就不算
 *   代碼表：/assetsmanagerapi/syscodes/ 有沒有載入；IPAM 要有 ipam_subnet 的 SOURCE_FIXED
 * 判定只有三種：可以做／資料不夠／代碼表沒載入。IPAM 固網／行網、資產組態與風險一開始都是空環境
 * （使用者 10-28；之後會問開發能不能補既有資料），改看「種子已灌好」（IPAM 還要代碼表有載入）。
 *
 * 環境只會整理成兩種（使用者 10-28）：有既有資料（上面三個除外）、全空。兩種都不像就列出
 * 「請你手動處理」清單，由人調整環境，程式不自動放行。
 *
 * 用法：node scripts/jobs/env_check.mjs [--module=assetsmanager,gcb] [--selftest]
 *   --selftest：用假資料測判定邏輯，不連 .89
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from '../lib/env.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { metaPages } from '../lib/page_meta.mjs';
loadEnv();

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const OUT = paths.state('env-check.json');
const IPAM = ['ipamFixed', 'ipamMobile'];
// 一開始就是空環境、探索要先灌種子的模組（使用者 10-28）
const SEED_MODS = [...IPAM, 'gcb'];
const DATA_MIN = 20; // 列表最多不到這麼多筆＝沒有既有資料（同 explore.mjs 以前的門檻）
const PAGES_PER_MODULE = 6;
const SEED_MARK = /QA-|AUTO_/;

// ───────── 判定（純函式，--selftest 測這段）─────────
// mod：{ module, unreachable: [頁], sizes: [{ page, total, seedOnly }], ipam?: { syscode, seeded } }
export function judgeModule(mod, syscodeLoaded) {
  // 新模組（12-17）：metadata 只有模組首頁、還沒讀它的左邊選單，沒頁可抽；不是資料不夠
  if (!mod.checked && !IPAM.includes(mod.module) && !SEED_MODS.includes(mod.module)) return { verdict: '沒有頁可以抽', why: '頁面 metadata 只有這個模組的首頁，還沒讀它的左邊選單', fix: '辦公室打開「要測哪幾頁」或按選單的刷新，讀完選單再探索' };
  if (mod.unreachable.length && mod.unreachable.length >= mod.checked) return { verdict: '打不開', why: `抽的 ${mod.checked} 頁都打不開（${mod.unreachable[0].why}），帳號可能沒有這個模組的權限`, fix: '給 .env 的帳號這個模組的權限' };
  if (IPAM.includes(mod.module)) {
    if (!syscodeLoaded || !mod.ipam?.syscode) return { verdict: '代碼表沒載入', why: 'ipam_subnet 沒有 SOURCE_FIXED（業務部門下拉是空的）', fix: 'node scripts/seed/seed_syscode.mjs --apply（照 .90 的代碼表補；或請開發跑 load_syscode --sync）' };
    if (!mod.ipam.seeded) return { verdict: '資料不夠', why: '還沒灌 IPAM 種子', fix: 'node scripts/seed/seed_ipam.mjs' };
    return { verdict: '可以做', why: '代碼表有、種子已灌' };
  }
  // 資產組態與風險：直接查種子特有的資料（QA-SEED 範本）；沒查到結果（mod.seed 沒設）才退回看畫面上的種子列
  if (SEED_MODS.includes(mod.module)) {
    const seeded = mod.seed ? mod.seed.seeded : mod.sizes.some((s) => s.seedOnly && s.total > 0);
    if (!seeded) return { verdict: '資料不夠', why: '空環境，還沒灌種子', fix: 'node scripts/seed/seed_gcb.mjs' };
    return { verdict: '可以做', why: '種子已灌' };
  }
  // 頁都打得開、卻一個表格都沒看到：不知道有多少資料，不能說「資料不夠」（12-15 實測：.89 剛更版時 6 頁都沒畫出列表，被判資料不夠、叫人倒資料）
  if (mod.checked && !mod.sizes.length) return { verdict: '讀不到列表', why: `打開 ${mod.checked} 頁都沒看到列表`, fix: '.89 畫面可能還沒好，或抽到的不是列表頁；不用補資料，確認 .89 正常後重跑' };
  const real = mod.sizes.filter((s) => !s.seedOnly).map((s) => s.total);
  const max = Math.max(0, ...real);
  if (max <= DATA_MIN) return { verdict: '資料不夠', why: `抽了 ${mod.sizes.length} 個列表，扣掉種子最多 ${max} 筆`, fix: '倒這個模組的既有資料', max };
  return { verdict: '可以做', why: `列表最多 ${max} 筆`, max };
}

// 環境是哪一種：有既有資料（種子模組以外都可以做）／全空（種子模組以外都只有種子）／兩種都不像
export function judgeEnv(results) {
  const others = results.filter((r) => !SEED_MODS.includes(r.module));
  const ipam = results.filter((r) => SEED_MODS.includes(r.module));
  const todo = results.filter((r) => r.verdict === '打不開' || r.verdict === '代碼表沒載入' || (SEED_MODS.includes(r.module) && r.verdict !== '可以做'));
  const hasData = others.filter((r) => r.verdict === '可以做');
  const noData = others.filter((r) => r.verdict === '資料不夠');
  let kind;
  if (others.length && hasData.length === others.length) kind = '有既有資料';
  else if (others.length && noData.length === others.length) kind = '全空';
  else {
    kind = '兩種都不像';
    // 少數派就是要調整的：多數有資料就補資料，多數沒資料就列出有資料的（要清掉或確認）
    const odd = hasData.length >= noData.length ? noData : hasData;
    for (const r of odd) if (!todo.includes(r)) todo.push(r);
  }
  return { kind, ready: todo.length === 0 && kind !== '兩種都不像' && ipam.every((r) => r.verdict === '可以做'), todo };
}

function selftest() {
  const mk = (module, verdict) => ({ module, verdict });
  const cases = [
    ['全部有資料、種子模組灌好種子', [mk('assetsmanager', '可以做'), mk('vms', '可以做'), mk('gcb', '可以做'), mk('ipamFixed', '可以做'), mk('ipamMobile', '可以做')], '有既有資料', 0],
    ['全部只有種子', [mk('assetsmanager', '資料不夠'), mk('vms', '資料不夠'), mk('gcb', '可以做'), mk('ipamFixed', '可以做'), mk('ipamMobile', '可以做')], '全空', 0],
    ['混合（10-28 現況）', [mk('assetsmanager', '可以做'), mk('gcb', '資料不夠'), mk('vms', '資料不夠'), mk('fwaudit', '可以做'), mk('ipamFixed', '代碼表沒載入'), mk('ipamMobile', '代碼表沒載入')], '兩種都不像', 4],
    ['gcb 沒灌種子要列進手動處理', [mk('assetsmanager', '可以做'), mk('gcb', '資料不夠'), mk('ipamFixed', '可以做'), mk('ipamMobile', '可以做')], '有既有資料', 1],
  ];
  let fail = 0;
  for (const [name, rs, kind, todo] of cases) {
    const e = judgeEnv(rs);
    const ok = e.kind === kind && e.todo.length === todo;
    if (!ok) fail++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}：${e.kind}、要處理 ${e.todo.map((r) => r.module).join('、') || '無'}`);
  }
  const j = (m, sizes) => judgeModule({ module: m, checked: 2, unreachable: [], sizes }, true).verdict;
  const unit = [
    ['種子列不算資料', j('vms', [{ total: 500, seedOnly: true }]), '資料不夠'],
    ['超過門檻算有資料', j('vms', [{ total: 21, seedOnly: false }]), '可以做'],
    ['gcb 空環境＝沒種子', j('gcb', [{ total: 13, seedOnly: false }]), '資料不夠'],
    ['gcb 有種子列＝可以做', j('gcb', [{ total: 3, seedOnly: true }]), '可以做'],
    ['gcb 查到 QA-SEED 範本＝可以做', judgeModule({ module: 'gcb', checked: 2, unreachable: [], sizes: [], seed: { seeded: true } }, true).verdict, '可以做'],
    ['gcb 查不到範本＝資料不夠（不看畫面）', judgeModule({ module: 'gcb', checked: 2, unreachable: [], sizes: [{ total: 3, seedOnly: true }], seed: { seeded: false } }, true).verdict, '資料不夠'],
    ['IPAM 沒代碼表', judgeModule({ module: 'ipamFixed', checked: 2, unreachable: [], sizes: [], ipam: { syscode: false, seeded: false } }, false).verdict, '代碼表沒載入'],
    ['頁打得開但一個列表都沒看到＝讀不到列表，不是資料不夠（12-15）', j('assetsmanager', []), '讀不到列表'],
    ['新模組只有首頁、沒頁可抽＝不是資料不夠（12-17）', judgeModule({ module: 'newmod', checked: 0, unreachable: [], sizes: [] }, true).verdict, '沒有頁可以抽'],
    ['全部打不開', judgeModule({ module: 'vms', checked: 2, unreachable: [{ why: '#/404' }, { why: '#/404' }], sizes: [] }, true).verdict, '打不開'],
  ];
  for (const [name, got, want] of unit) {
    if (got !== want) fail++;
    console.log(`${got === want ? 'PASS' : 'FAIL'} ${name}：${got}`);
  }
  process.exit(fail ? 1 : 0);
}

if (args.includes('--selftest')) selftest();

// ───────── 連 .89 檢查 ─────────
const { chromium } = await import('@playwright/test');
const B = (process.env.TEST_BASE_URL || '').replace(/\/$/, '');
if (!B || !process.env.TEST_USERNAME || !process.env.TEST_PASSWORD) {
  console.error('請先在 .env 設定 TEST_BASE_URL / TEST_USERNAME / TEST_PASSWORD');
  process.exit(1);
}
// 要抽哪些頁：讀頁面 metadata（系統知識/頁面，12-15 使用者：頁面清單一律讀 metadata）。
//   以前讀 state/materials/pages.json（探索的副產品），.112 上那份只剩 fwaudit、basicsetting，探索資產管理被寫「環境檢查：沒有這個模組的結果」擋掉
const master = {};
for (const p of metaPages()) (master[p.code] ||= { pages: [] }).pages.push({ page: p.url, name: p.name, status: 'list', layout: p.layout });
if (!Object.keys(master).length) {
  console.error('讀不到頁面 metadata（系統知識/頁面）：先從 .112 同步，或跑 build_metadata.mjs');
  process.exit(1);
}
const ONLY = getArg('module', '').split(',').map((s) => s.trim()).filter(Boolean);
const modules = [...new Set([...Object.keys(master), ...ONLY])].filter((m) => !ONLY.length || ONLY.includes(m));

const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
let auth = null;
const writes = [];
page.on('request', (r) => {
  if (!auth && /api\//.test(r.url()) && r.headers().authorization) auth = r.headers().authorization;
  if (['GET', 'HEAD', 'OPTIONS'].includes(r.method())) return;
  if (/\/login|token/.test(r.url())) return;
  // 查詢類 POST 不是寫入：路徑像查詢，或帶分頁參數（弱點管理用 POST ?page=&size= 查列表）
  const u = new URL(r.url());
  if (r.method() === 'POST' && (/agg-query|query|search|filter/i.test(u.pathname) || u.searchParams.has('page'))) return;
  writes.push(`${r.method()} ${r.url().replace(B, '')}`);
});

async function login() {
  await page.goto(`${B}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: /Account|帳號/i }).fill(process.env.TEST_USERNAME);
  await page.getByRole('textbox', { name: /Password|密碼/i }).fill(process.env.TEST_PASSWORD);
  await page.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).first().click();
  await page.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit', timeout: 30000 });
}
async function open(p) {
  await page.goto('about:blank');
  await page.goto(B + p, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  if (page.url().includes('/login')) {
    await login();
    await page.goto(B + p, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  }
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.locator('.el-loading-mask').filter({ visible: true }).first().waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1000);
  const hash = new URL(page.url()).hash;
  if (/^#\/(404|403|401)/.test(hash)) return `被導到 ${hash.slice(2)}`;
  const text = await page.evaluate(() => (document.body?.innerText || '').slice(0, 300)).catch(() => '');
  if (/找不到這個頁面|沒有權限|無權限|403 Forbidden/.test(text)) return '畫面顯示沒有權限';
  return null;
}
const api = async (p) => {
  const res = await fetch(B + p, { headers: { authorization: auth } });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
};
const rowsOf = (j) => (Array.isArray(j) ? j : j?.results ?? []);

await login();
const results = [];
for (const m of modules) {
  // 優先抽列表頁（版型是材料包「只看不點」那層記的）；還沒記版型的模組就抽清單內的頁
  const cand = (master[m]?.pages || []).filter((x) => x.status === 'list' && !/#\/$/.test(x.page));
  const pages = (cand.some((x) => x.layout === '列表頁') ? cand.filter((x) => x.layout === '列表頁') : cand).slice(0, PAGES_PER_MODULE);
  const mod = { module: m, checked: pages.length, unreachable: [], sizes: [] };
  for (const x of pages) {
    const bad = await open(x.page);
    if (bad) { mod.unreachable.push({ page: x.page, why: bad }); continue; }
    const s = await page.evaluate((mark) => {
      const re = new RegExp(mark);
      // 只認「共 N」：分頁列上其他數字是每頁筆數（30）、頁碼
      const totals = [...(document.body.innerText || '').matchAll(/共\s*([\d,]+)\s*[列筆條]/g)].map((x) => Number(x[1].replace(/,/g, '')));
      const rows = [...document.querySelectorAll('.el-table__body-wrapper tbody tr')].map((t) => t.innerText);
      return { hasTable: !!document.querySelector('.el-table'), total: Math.max(rows.length, 0, ...totals), seedOnly: rows.length > 0 && rows.every((t) => re.test(t)) };
    }, SEED_MARK.source);
    if (s.hasTable) mod.sizes.push({ page: x.page, total: s.total, seedOnly: s.seedOnly });
  }
  results.push(mod);
}

// 代碼表（auth 是登入後畫面自己打 API 時帶的）
let syscodeLoaded = false;
let sourceFixed = false;
if (auth) {
  syscodeLoaded = rowsOf((await api('/assetsmanagerapi/syscodes/?size=1')).json).length > 0;
  const roots = rowsOf((await api('/assetsmanagerapi/syscodes/?sys_table=ipam_subnet&parent__isnull=true&size=200')).json);
  sourceFixed = roots.some((r) => r.code === 'SOURCE_FIXED');
}
for (const mod of results.filter((r) => IPAM.includes(r.module))) {
  const seeded = auth && (mod.module === 'ipamFixed'
    ? rowsOf((await api('/ipamapi/ipam/public-ip-pools/?pool_type=Fixed&page=1&size=200')).json).some((r) => /QA-IPAM種子/.test(r.description || ''))
    : rowsOf((await api('/ipamapi/ipam/public-ip-pools/?pool_type=Mobile&page=1&size=200')).json).some((r) => /QA-IPAM種子/.test(r.description || '')));
  mod.ipam = { syscode: sourceFixed, seeded: !!seeded };
}
for (const mod of results.filter((r) => r.module === 'gcb')) {
  const r = auth ? await api('/assetsmanagerapi/gcb/twgcb_query_template/?page=1&size=500') : null;
  if (r?.status === 200) mod.seed = { seeded: rowsOf(r.json).some((x) => /^QA-SEED/.test(x.name || '')) };
}
await browser.close();

const checkedAt = new Date().toISOString();
for (const r of results) Object.assign(r, judgeModule(r, syscodeLoaded), { checkedAt });
// 以模組為單位合併寫回（11-12 自測S11：同時跑不同模組，整份覆寫會互蓋）：
// 寫前重讀、這次查的模組取代舊的、其他模組保留（各自帶 checkedAt，新舊由讀的人判斷）；tmp → rename 原子替換
fs.mkdirSync(path.dirname(OUT), { recursive: true });
let prev = null;
try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { /* 沒有或壞檔：當成空的 */ }
const mine = new Set(results.map((r) => r.module));
const kept = (prev?.base === B ? prev.modules || [] : []).filter((r) => !mine.has(r.module)).map((r) => ({ ...r, checkedAt: r.checkedAt || prev.at }));
const merged = [...kept, ...results];
const env = judgeEnv(merged);
const report = { at: checkedAt, base: B, kind: env.kind, ready: env.ready, syscodeLoaded, writes, modules: merged, todo: env.todo.map((r) => ({ module: r.module, verdict: r.verdict, why: r.why, fix: r.fix })) };
const tmp = `${OUT}.${process.pid}.tmp`;
fs.writeFileSync(tmp, JSON.stringify(report, null, 2));
fs.renameSync(tmp, OUT);

console.log(`\n環境：${env.kind}${env.ready ? '（可以直接開跑）' : ''}　代碼表：${syscodeLoaded ? '有載入' : '⛔ 整張是空的'}`);
for (const r of results) console.log(`  ${r.verdict === '可以做' ? '✅' : '⛔'} ${r.module.padEnd(14)} ${r.verdict}：${r.why}`);
if (env.todo.length) {
  console.log('\n請你手動處理：');
  for (const r of env.todo) console.log(`  - ${r.module}：${r.why} → ${r.fix}`);
}
console.log(`\n檢查期間寫入請求：${writes.length} 個${writes.length ? `（${writes.slice(0, 3).join('、')}）` : ''}`);
console.log(`結果：${path.relative(ROOT, OUT)}`);
