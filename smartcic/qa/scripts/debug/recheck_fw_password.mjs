// 錯誤紀錄 #2：建一筆假防火牆設定 → 讀列表看 password 是否明碼 → 刪掉。只印「是否等於送出的假密碼」，不印真實資料。
process.loadEnvFile(process.argv[2] ?? ".env"); // 用法：node scripts/<本檔>（專案根目錄）
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const tok = (await (await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) })).json()).access_token;
const call = async (m, u, body) => {
  const r = await fetch(B + u, { method: m, headers: { Authorization: 'Basic ' + tok, 'content-type': 'application/json', App: 'fwaudit', Path: '/fwaudit/#/cpfwManager' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  return { s: r.status, j, t: t.slice(0, 300) };
};
const FAKE = 'QA-fake-pw-9f3k2';
const c = await call('POST', '/fwauditapi/cpfw/smartcenter/', { cpfwname: 'QA-SEED-假防火牆', description: 'QA 測試用，查完刪除', host: '192.0.2.10', port: 443, user: 'qa_fake_user', password: FAKE });
console.log(`建立 → ${c.s} ${c.s >= 300 ? c.t : ''}`);
const list = await call('GET', '/fwauditapi/cpfw/smartcenter/');
const rows = list.j?.results ?? (Array.isArray(list.j) ? list.j : []);
const mine = rows.find((x) => x.cpfwname === 'QA-SEED-假防火牆');
if (mine) {
  console.log(`列表欄位: ${Object.keys(mine).join(',')}`);
  console.log(`password 欄位: ${'password' in mine ? (mine.password === FAKE ? '★ 等於送出的明碼' : `存在但不是明碼（長度 ${String(mine.password ?? '').length}）`) : '不存在'}`);
  const one = await call('GET', `/fwauditapi/cpfw/smartcenter/${mine.id}/`);
  console.log(`單筆 GET → ${one.s}，password ${one.j && 'password' in one.j ? (one.j.password === FAKE ? '★ 明碼' : '非明碼') : '不存在'}`);
  const d = await call('DELETE', `/fwauditapi/cpfw/smartcenter/${mine.id}/`);
  console.log(`刪除 → ${d.s}`);
} else console.log(`列表裡找不到剛建的那筆（列表 ${list.s}，${rows.length} 筆）`);
