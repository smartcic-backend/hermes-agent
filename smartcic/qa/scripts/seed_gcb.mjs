// 資產組態與風險（gcb）› 種子資料（空環境用）：可重複執行，已存在的跳過。名稱一律 QA-SEED 開頭。
// 契約：專案管理/契約_資產組態與風險種子.md；能建什麼見 系統知識/業務規則/資產組態與風險.md「種子資料能建什麼」。
// 只建「API 建得出來」那 7 頁的資料；CPE／CVE／KBID／修補表這些要 AssetAgent 盤點資料，不在這裡造。
// 會觸發動作的一律停用：排程 status=disabled（不會真的去更新 CPE、跑比對）、通知規則 is_active=false（不寄信）。
// Windows 修補通知設定：系統本來就有一筆預設設定（每個 domain 一筆），不建。
// 用法：node scripts/seed_gcb.mjs [--dry-run]
//   --dry-run：只列出「會建什麼」，不寫入；結尾印這次送出的寫入請求數（要是 0）
import dotenv from 'dotenv';
dotenv.config({ quiet: true });
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const DRY = process.argv.includes('--dry-run');
const API = '/assetsmanagerapi/';
const TAG = 'QA-SEED';

// ───────── 種子資料定義 ─────────
// GCB 項目：範本要選「類型＋產品＋GCB 項目」，空環境三樣都沒有，先建一個測試用產品和兩個項目
const INDEX = { gcb_type: '作業系統', gcb_type_code: '01', product_name: `${TAG} 測試作業系統`, product_code: '901', gcb_count: 2 };
const ITEMS = [
  // twgcb_id 最多 20 字（後端 400，10-28 實測），所以用 QA- 不用 QA-SEED-
  { twgcb_id: 'QA-TWGCB-01-901-0001', policy_name: `${TAG} 密碼最小長度`, category: '帳戶原則', gcb_value: '12' },
  { twgcb_id: 'QA-TWGCB-01-901-0002', policy_name: `${TAG} 停用來賓帳戶`, category: '本機原則', gcb_value: '已停用' },
].map((x) => ({ ...x, gpo_name: `${TAG} GPO`, description: `${TAG} 種子項目`, configuration_method: '', notes: TAG, gcb_type: INDEX.gcb_type, product_name: INDEX.product_name, gpo_path: '' }));
const TEMPLATES = [
  { name: `${TAG} 組態範本`, gcb_type_code: INDEX.gcb_type_code, product_name: [INDEX.product_name], gcb_ids: ITEMS.map((x) => x.twgcb_id), gcb_names: ITEMS.map((x) => x.policy_name), description: `${TAG} 啟用中的範本`, is_active: true },
  { name: `${TAG} 停用範本`, gcb_type_code: INDEX.gcb_type_code, product_name: [INDEX.product_name], gcb_ids: [ITEMS[0].twgcb_id], gcb_names: [ITEMS[0].policy_name], description: `${TAG} 停用的範本`, is_active: false },
];
// 機關 OID 用 QA 開頭，不會撞到真的統編
const ORGS = [
  { org_oid: 'QA-SEED-OID-001', org_name: `${TAG} 測試機關甲`, group_name: `${TAG} 資產群組A` },
  { org_oid: 'QA-SEED-OID-002', org_name: `${TAG} 測試機關乙`, group_name: `${TAG} 資產群組B` },
];
const SCHEDULES = [
  { task_type: 'gcb_compare', title: `${TAG} 範本比對排程`, description: `${TAG} 停用，不會執行`, status: 'disabled', schedule_type: 'crontab', crontab_display: '0 3 * * *', task_email_enabled: false, task_email_to: [] },
  { task_type: 'cpe_online_update', title: `${TAG} CPE 更新排程`, description: `${TAG} 停用，不會執行`, status: 'disabled', schedule_type: 'interval', interval_every: 1, interval_period: 'days', task_email_enabled: false, task_email_to: [] },
];
// 未授權軟體：樣式用不可能出現的軟體名，不會命中真的資產
const ENTRIES = [
  { name: `${TAG} 遠端工具（關鍵字）`, match_type: 'keyword', pattern: 'qa-seed-not-a-real-software', severity: 'high', category: 'remote_control', description: TAG, notes: TAG, source: 'manual', reference: '', is_active: true },
  { name: `${TAG} 停用規則（正則）`, match_type: 'regex', pattern: '^qa-seed-regex-\\d+$', severity: 'low', category: 'p2p', description: TAG, notes: TAG, source: 'manual', reference: '', is_active: false },
];
const NOTIFY = [
  { name: `${TAG} 嚴重違規通報`, severity: 'critical', to_owner: false, cc_manager: false, cc_mails: [], bcc_mails: [], subject: `${TAG} 主旨`, body: `${TAG} 內文`, is_active: false },
];

// ───────── API ─────────
const tok = (await (await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) })).json()).access_token;
if (!tok) { console.log('✗ 登入失敗'); process.exit(1); }
const sleep = (ms) => new Promise((z) => setTimeout(z, ms));
let writes = 0;
async function call(m, u, body, path = '/') {
  if (m !== 'GET') writes++;
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(500);
    const r = await fetch(B + API + u, { method: m, headers: { Authorization: 'Basic ' + tok, 'content-type': 'application/json', App: 'gcb', Path: path }, body: body === undefined ? undefined : JSON.stringify(body) });
    const t = await r.text();
    if (r.status === 429 || /throttled/i.test(t)) { await sleep((Number(t.match(/available in (\d+) seconds/)?.[1] ?? 30) + 2) * 1000); continue; }
    let j = null; try { j = JSON.parse(t); } catch {}
    return { s: r.status, j, t: t.slice(0, 250) };
  }
  throw new Error(`${m} ${u} 一直被限流`);
}
const rows = (r) => r.j?.results ?? (Array.isArray(r.j) ? r.j : []);
const report = { 建立: 0, 已存在: 0, 失敗: 0 };
async function ensure(label, exists, create) {
  if (exists) { report.已存在++; console.log(`  ✓ 已存在：${label}`); return; }
  if (DRY) { console.log(`  ＋ 會建：${label}`); return; }
  const r = await create();
  if (r.s >= 200 && r.s < 300) { report.建立++; console.log(`  ＋ 建立：${label}`); }
  else { report.失敗++; console.log(`  ✗ 失敗：${label} → ${r.s} ${r.t}`); }
}
// 列表 GET 失敗時不能當成「沒有」：會重複建
async function list(u, path) {
  const r = await call('GET', u, undefined, path);
  if (r.s !== 200) { console.log(`✗ 讀不到 ${u}：${r.s} ${r.t}`); await sleep(200); process.exit(1); }
  return rows(r);
}

console.log(`【1】資產組態範本管理（GCB 項目＋範本）${DRY ? '（--dry-run）' : ''}`);
const idx = await list('gcb/gcb-index/?page=1&size=500', '/templateManage');
await ensure(`GCB 產品 ${INDEX.product_name}`, idx.some((x) => x.product_name === INDEX.product_name), () => call('POST', 'gcb/gcb-index/', INDEX, '/templateManage'));
const base = await list('gcb/twbase/?page=1&size=500&search=QA-', '/templateManage');
for (const it of ITEMS) await ensure(`GCB 項目 ${it.twgcb_id}`, base.some((x) => x.twgcb_id === it.twgcb_id), () => call('POST', 'gcb/twbase/', it, '/templateManage'));
const tpls = await list('gcb/twgcb_query_template/?page=1&size=500', '/templateManage');
for (const t of TEMPLATES) await ensure(`範本 ${t.name}`, tpls.some((x) => x.name === t.name), () => call('POST', 'gcb/twgcb_query_template/', t, '/templateManage'));
// 範本已存在但引用的 GCB 項目不對（例：探索時被編輯過、或舊版種子的編號）就校正回來
for (const t of TEMPLATES) {
  const cur = tpls.find((x) => x.name === t.name);
  if (!cur || JSON.stringify(cur.gcb_ids) === JSON.stringify(t.gcb_ids)) continue;
  if (DRY) { console.log(`  ＊ 會校正：範本 ${t.name} 的 GCB 項目`); continue; }
  const r = await call('PATCH', `gcb/twgcb_query_template/${cur.id}/`, { gcb_ids: t.gcb_ids, gcb_names: t.gcb_names }, '/templateManage');
  if (r.s >= 300) report.失敗++;
  console.log(`  ${r.s < 300 ? '＊ 校正' : '✗ 校正失敗'}：範本 ${t.name} 的 GCB 項目（${r.s}${r.s < 300 ? '' : ` ${r.t}`}）`);
}

console.log('【2】機關總覽管理');
const orgs = await list('vans/org/?page=1&size=500', '/orgManage');
for (const o of ORGS) await ensure(`機關 ${o.org_name}`, orgs.some((x) => x.org_oid === o.org_oid), () => call('POST', 'vans/org/', o, '/orgManage'));

console.log('【3】組態模組排程管理（停用）');
const scheds = await list('celery/cpe-cve-scheduler/?page=1&size=500', '/gcbSchedule');
for (const s of SCHEDULES) await ensure(`排程 ${s.title}`, scheds.some((x) => x.title === s.title), () => call('POST', 'celery/cpe-cve-scheduler/', s, '/gcbSchedule'));

console.log('【4】未授權軟體政策');
const entries = await list('software-compliance/entries/?page=1&size=500', '/unauthorizedSoftwarePolicy');
for (const e of ENTRIES) await ensure(`規則 ${e.name}`, entries.some((x) => x.name === e.name), () => call('POST', 'software-compliance/entries/', e, '/unauthorizedSoftwarePolicy'));

console.log('【5】通知設定（停用，不寄信）');
const rules = await list('software-compliance/notify-rules/?page=1&size=500', '/alermSet');
for (const n of NOTIFY) await ensure(`通知規則 ${n.name}`, rules.some((x) => x.name === n.name), () => call('POST', 'software-compliance/notify-rules/', n, '/alermSet'));

console.log(`\n建立 ${report.建立}、已存在 ${report.已存在}、失敗 ${report.失敗}；這次送出的寫入請求 ${writes} 個（登入不算）`);
// fetch 完馬上 process.exit，Node 24 在 Windows 會斷言失敗、結束碼變 127（10-28 實測），等一下再退
await sleep(200);
process.exit(report.失敗 ? 1 : 0);
