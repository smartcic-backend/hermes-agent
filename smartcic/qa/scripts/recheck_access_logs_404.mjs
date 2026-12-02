// 唯讀：查錯誤紀錄 #2（smartcenter 回明碼密碼）、#3（登入紀錄分頁超出範圍回 404）在新版是否還在。不印出任何密碼內容。
process.loadEnvFile(process.argv[2] ?? ".env"); // 用法：node scripts/<本檔>（專案根目錄）
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const tok = (await (await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) })).json()).access_token;
const get = async (u, app, path) => {
  const r = await fetch(B + u, { headers: { Authorization: 'Basic ' + tok, App: app, Path: path } });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  return { s: r.status, j, ct: r.headers.get('content-type') };
};

const sc = await get('/fwauditapi/cpfw/smartcenter/', 'fwaudit', '/fwaudit/#/');
const rows = sc.j?.results ?? (Array.isArray(sc.j) ? sc.j : []);
console.log(`#2 smartcenter → ${sc.s}，${rows.length} 筆`);
rows.forEach((x, i) => console.log(`   第${i + 1}筆 欄位: ${Object.keys(x).join(',')}；password 欄位${'password' in x ? `存在，長度 ${String(x.password ?? '').length}` : '不存在'}`));

for (const p of [1, 2, 999]) {
  const r = await get(`/authcoreapi/access-logs/?view_all=true&page=${p}&size=30&action=login&datetime__gte=2026-10-21 00:00:00&datetime__lte=2026-10-21 00:00:01`, 'basicsetting', '/basicsetting/#/');
  console.log(`#3 access-logs page=${p} → ${r.s}${r.j && 'count' in r.j ? `（count=${r.j.count}）` : ''}`);
}
