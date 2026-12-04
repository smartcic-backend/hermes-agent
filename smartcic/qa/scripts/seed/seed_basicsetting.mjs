// 系統設定 › 種子資料：QA 測試帳號（種子順序的第一步：系統設定 → 資產管理 → IPAM）。
// 可重複執行：已存在的跳過（少了宣告的角色就補上）。只動 qa_ 開頭的帳號，不改不刪其他帳號。
// 密碼只從 .env 的 QA_PASSWORD 讀。角色依名稱找；環境裡沒有該角色的帳號先跳過（標「待角色」），不算失敗。
// 依據：專案管理/契約_系統設定種子.md；請求格式＝畫面實際送的（state/ipam-discovery/users/create_payload.json）。
// 用法：node scripts/seed/seed_basicsetting.mjs [--dry-run]
try { process.loadEnvFile('.env'); } catch { /* 伺服器上沒有 .env：值已經在環境變數（qa profile 的 .env，12-03） */ }
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const PW = process.env.QA_PASSWORD;
if (!PW) { console.error('✗ 沒設 QA_PASSWORD（伺服器：Hermes 網頁 Keys 頁選 qa；本機：.env）'); process.exit(1); }
const DRY = process.argv.includes('--dry-run');

// roles：要掛的角色名稱（role-perms 的 title）；空陣列＝不掛角色。admin：角色身分要不要開「管理者」。
const USERS = [
  // 資產管理種子拿它當一級／二級維運、負責人變更的對象；資產管理權限測試把它當「一般員工」（EMP），
  // 要對流程頁有新增／修改／刪除。原本的角色「OI Vision 360 使用者」重置後沒了，改掛 twmuser（使用者 2026-10-27 決定）
  { username: 'qa_no_ipam', name: 'QA沒有IPAM', roles: ['twmuser'], admin: false },
  // 資產管理變更單測試拿它當「另一個人」、權限測試當「沒有資產管理權限」（NOPERM）：只要帳號存在、不掛角色
  { username: 'qa_ipam_mobile', name: 'QA行網', roles: [], admin: false },
  // IPAM 角色 ipamfixed、ipammobile 匯入假資料後不存在，角色由誰建待使用者決定（2026-10-21）；
  // 決定後 qa_ipam_mobile 掛 ipammobile，再加回 qa_ipam_fixed／qa_ipam_both
];

const tok = (await (await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) })).json()).access_token;
const H = { Authorization: 'Basic ' + tok, 'content-type': 'application/json', App: 'basicsetting', Path: '/basicsetting/#/membermanager' };
const get = async (u) => (await fetch(B + u, { headers: H })).json();

const users = await get('/authcoreapi/user/');
const have = new Map((users.results ?? users).map((u) => [u.username, u]));
const roleId = Object.fromEntries((await get('/authcoreapi/role-menu/role-perms/')).map((r) => [r.title, r.id]));

const n = { 建立: 0, 已存在: 0, 補角色: 0, 待角色: 0, 失敗: 0 };
for (const u of USERS) {
  const missing = u.roles.filter((r) => !(r in roleId));
  if (missing.length) { n.待角色++; console.log(`… 待角色：${u.username}（環境裡沒有角色 ${missing.join('、')}）`); continue; }
  const old = have.get(u.username);
  if (old) {
    // 已存在的 qa_ 帳號少了宣告的角色就補上（只補不拿，原有角色保留）
    const ids = (old.roles ?? []).map((r) => (typeof r === 'object' ? r.id : r));
    const add = u.roles.map((r) => roleId[r]).filter((id) => !ids.includes(id));
    if (!add.length) { n.已存在++; console.log(`✓ 已存在：${u.username}`); continue; }
    if (DRY) { console.log(`＋ 會補角色：${u.username}`); continue; }
    const r = await fetch(`${B}/authcoreapi/user/${old.id}/`, { method: 'PATCH', headers: H, body: JSON.stringify({ roles: [...ids, ...add] }) });
    if (r.ok) { n.補角色++; console.log(`＋ 補角色：${u.username} → ${u.roles.join('、')}`); }
    else { n.失敗++; console.log(`✗ 補角色失敗：${u.username} → ${r.status} ${(await r.text()).slice(0, 200)}`); }
    continue;
  }
  if (DRY) { console.log(`＋ 會建：${u.username}`); continue; }
  const body = {
    username: u.username, password: PW, roles: u.roles.map((r) => roleId[r]), first_name: u.name, last_name: 'QA',
    telephone: '', cellphone: '', email: `${u.username}@example.com`, is_active: true, is_staff: true, is_admin: u.admin,
    auth_type: 'local', location: '', display_name: u.name, extension: '', ldap_set: '', is_head: false, head_department: '', department: '', domain: 1,
  };
  const r = await fetch(`${B}/authcoreapi/user/`, { method: 'POST', headers: H, body: JSON.stringify(body) });
  const t = await r.text();
  if (r.status === 201) { n.建立++; console.log(`＋ 建立：${u.username}`); }
  // 帳號清單若有分頁，上面的「已存在」可能沒看到；後端擋重複帳號時一樣當已存在
  else if (r.status === 400 && /exist|已存在|已被使用/i.test(t)) { n.已存在++; console.log(`✓ 已存在（後端擋重複）：${u.username}`); }
  else { n.失敗++; console.log(`✗ 失敗：${u.username} → ${r.status} ${t.slice(0, 200)}`); }
}
console.log(`\n${DRY ? '（試跑）' : ''}建立 ${n.建立}、已存在 ${n.已存在}、補角色 ${n.補角色}、待角色 ${n.待角色}、失敗 ${n.失敗}`);
process.exit(n.失敗 ? 1 : 0);
