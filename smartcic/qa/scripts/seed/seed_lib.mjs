// 種子共用：登入、呼叫 API（被限流會等）、「有了就跳過」、結算。所有 seed_*.mjs 和 check_seed_state 連受測系統只走這裡，不要自己寫一套。
// 規則：名稱 QA-SEED 開頭、可重複跑、--dry-run 只列不寫。
// 結束碼：0＝好了；1＝有資料沒建成；2＝連不上／讀不到，停在那裡（讀不到不能當成「沒有」，會重複建）。
import { loadEnv } from '../lib/env.mjs';
import missing from '../lib/missing_table.cjs';
loadEnv();

export const TAG = 'QA-SEED';
export const DRY = process.argv.includes('--dry-run');
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
export const sleep = (ms) => new Promise((z) => setTimeout(z, ms));

/** 整支停。fetch 完馬上 process.exit，Node 24 在 Windows 會斷言失敗、結束碼變 127（10-28 實測），等一下再退 */
export async function 停(msg) {
  console.log(`✗ ${msg}`);
  await sleep(200);
  process.exit(2);
}

const login = await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) }).catch((e) => 停(`連不上 ${B}：${e.cause?.code || e.message}`));
const tok = (await login.json().catch(() => ({}))).access_token;
if (!tok) await 停(`登入失敗（${login.status}）`);

export const report = { 建立: 0, 已存在: 0, 校正: 0, 失敗: 0, 寫入請求: 0 };

/**
 * app／path：後端看 App、Path 標頭判斷是哪個模組哪一頁（權限），照畫面送的填。pace：每次呼叫前等多久（毫秒），容易被限流的模組調大
 * 回 { s 狀態碼, j 內容, t 錯誤訊息用的前 300 字, 缺表 }
 */
export async function call(method, url, body, { app, path = '/', pace = 500, 只查 = false } = {}) {
  if (method !== 'GET' && !只查) report.寫入請求++;
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(pace);
    const r = await fetch(B + url, { method, headers: { Authorization: 'Basic ' + tok, 'content-type': 'application/json', ...(app ? { App: app, Path: path } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const t = await r.text();
    if (r.status === 429 || /throttled/i.test(t)) {
      const wait = Number(t.match(/available in (\d+) seconds/)?.[1] ?? 60) + 2;
      console.log(`   ⏳ 限流，等 ${wait} 秒`);
      await sleep(wait * 1000);
      continue;
    }
    let j = null; try { j = JSON.parse(t); } catch {}
    const 缺表 = missing.缺的表(r.status, t); // 受測系統少了這張資料表，不是我們送錯
    return { s: r.status, j, t: t.slice(0, 300), 缺表 };
  }
  return 停(`${method} ${url} 一直被限流`);
}

const 要讀到 = (url, r) => (r.s === 200 ? r.j : 停(`讀不到 ${url}：${r.s} ${r.t}`));
const rowsOf = (j) => j?.results ?? (Array.isArray(j) ? j : []);

/** 讀整份內容 */
export const read = async (url, opt) => 要讀到(url, await call('GET', url, undefined, opt));
/** 讀列表 */
export const list = async (url, opt) => rowsOf(await read(url, opt));
/** 用 POST 查詢的列表（agg-query 這種） */
export const query = async (url, body, opt) => rowsOf(await 要讀到(url, await call('POST', url, body, { ...opt, 只查: true })));

/** 同 list；受測系統缺資料表時回 null（這一段建不了，別段照建），其他錯照樣整支停 */
export async function listOrNoTable(url, opt) {
  const r = await call('GET', url, undefined, opt);
  if (r.缺表) { console.log(`  － 建不了：受測系統沒有資料表 ${r.缺表}（環境問題，要請開發補）`); return null; }
  return rowsOf(await 要讀到(url, r));
}

/** 有了就跳過，沒有才建。create 回 call 的結果；帶 已有: true＝後端說本來就有 */
export async function ensure(label, exists, create) {
  if (exists) { report.已存在++; console.log(`  ✓ 已存在：${label}`); return; }
  if (DRY) { console.log(`  ＋ 會建：${label}`); return; }
  const r = await create();
  if (r.s >= 200 && r.s < 300) { report.建立++; console.log(`  ＋ 建立：${label}`); }
  else if (r.已有) { report.已存在++; console.log(`  ✓ 已存在（列表查不到，後端說已經有）：${label}`); }
  else { report.失敗++; console.log(`  ✗ 失敗：${label} → ${r.s} ${r.t}`); }
}

/** 已經有、但被改過：改回種子的樣子。回有沒有改成（--dry-run 當作改成） */
export async function fix(label, run) {
  if (DRY) { console.log(`  ＊ 會校正：${label}`); return true; }
  const r = await run();
  const ok = r.s >= 200 && r.s < 300;
  report[ok ? '校正' : '失敗']++;
  console.log(ok ? `  ＊ 校正：${label}` : `  ✗ 校正失敗：${label} → ${r.s} ${r.t}`);
  return ok;
}

// 種子帳號（seed_basicsetting 建的）的使用者 id；找不到回 null
export async function userId(username) {
  const rows = await list('/authcoreapi/user/', { app: 'basicsetting', path: '/basicsetting/#/membermanager' });
  return rows.find((u) => u.username === username)?.id ?? null;
}

/** 最後結算。只設結束碼、讓程式自然結束（原因同「停」） */
export function finish() {
  const { 寫入請求, ...rest } = report;
  console.log(`\n結果：${Object.entries(rest).map(([k, v]) => `${k} ${v}`).join('、')}${DRY ? `（--dry-run，寫入請求 ${寫入請求} 個）` : ''}`);
  process.exitCode = report.失敗 ? 1 : 0;
}
