// 種子共用：登入、帶重試的 API 呼叫、「有了就跳過」。給 seed_vms／seed_fwaudit／seed_vpnaudit 用
// （較早的 seed_asset／seed_gcb／seed_ipam 各自內建同一套，沒改）。
// 規則跟其他種子一樣：名稱 QA-SEED 開頭、可重複跑、列表讀不到就整支停（不然會重複建）、--dry-run 只列不寫。
import { loadEnv } from '../lib/env.mjs';
import missing from '../lib/missing_table.cjs';
loadEnv();

export const TAG = 'QA-SEED';
export const DRY = process.argv.includes('--dry-run');
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const sleep = (ms) => new Promise((z) => setTimeout(z, ms));

const login = await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) });
const tok = (await login.json().catch(() => ({}))).access_token;
if (!tok) { console.log('✗ 登入失敗'); process.exit(1); }

export const report = { 建立: 0, 已存在: 0, 失敗: 0, 寫入請求: 0 };

// app／path：後端看 App、Path 標頭判斷是哪個模組哪一頁（權限），照畫面送的填
export async function call(method, url, body, { app, path = '/' }) {
  if (method !== 'GET') report.寫入請求++;
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(500);
    const r = await fetch(B + url, { method, headers: { Authorization: 'Basic ' + tok, 'content-type': 'application/json', App: app, Path: path }, body: body === undefined ? undefined : JSON.stringify(body) });
    const t = await r.text();
    if (r.status === 429 || /throttled/i.test(t)) { await sleep((Number(t.match(/available in (\d+) seconds/)?.[1] ?? 30) + 2) * 1000); continue; }
    let j = null; try { j = JSON.parse(t); } catch {}
    const 缺表 = missing.缺的表(r.status, t); // 受測系統少了這張資料表，不是我們送錯
    return { s: r.status, j, t: t.slice(0, 300), 缺表 };
  }
  throw new Error(`${method} ${url} 一直被限流`);
}

// 列表 GET 失敗時不能當成「沒有」：會重複建，整支停
function rowsOf(url, r) {
  if (r.s !== 200) { console.log(`✗ 讀不到 ${url}：${r.s} ${r.t}`); process.exit(1); }
  return r.j?.results ?? (Array.isArray(r.j) ? r.j : []);
}
export const list = async (url, opt) => rowsOf(url, await call('GET', url, undefined, opt));

/** 同 list；受測系統缺資料表時回 null（這一段建不了，別段照建），其他錯照樣整支停 */
export async function listOrNoTable(url, opt) {
  const r = await call('GET', url, undefined, opt);
  if (r.缺表) { console.log(`  － 建不了：受測系統沒有資料表 ${r.缺表}（環境問題，要請開發補）`); return null; }
  return rowsOf(url, r);
}

export async function ensure(label, exists, create) {
  if (exists) { report.已存在++; console.log(`  ✓ 已存在：${label}`); return; }
  if (DRY) { console.log(`  ＋ 會建：${label}`); return; }
  const r = await create();
  if (r.s >= 200 && r.s < 300) { report.建立++; console.log(`  ＋ 建立：${label}`); }
  else { report.失敗++; console.log(`  ✗ 失敗：${label} → ${r.s} ${r.t}`); }
}

// 種子帳號（seed_basicsetting 建的）的使用者 id；找不到回 null
export async function userId(username) {
  const rows = await list('/authcoreapi/user/', { app: 'basicsetting', path: '/basicsetting/#/membermanager' });
  return rows.find((u) => u.username === username)?.id ?? null;
}

export function finish() {
  const { 寫入請求, ...rest } = report;
  console.log(`\n結果：${Object.entries(rest).map(([k, v]) => `${k} ${v}`).join('、')}${DRY ? `（--dry-run，寫入請求 ${寫入請求} 個）` : ''}`);
  process.exit(report.失敗 ? 1 : 0);
}
