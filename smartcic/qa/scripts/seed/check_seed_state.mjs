// 業務流程開跑前：資產管理種子資料還是不是種子腳本建的樣子（只讀，不寫任何資料）。設計_自動化測試架構.md §5.2、§5.3
// 2026-11-10：探索即測試核可了種子的待審單（10.99.1.5 回收、10.99.1.8 負責人變更），接著跑的業務流程 09_篩選精確 5 支假失敗。
// 用法：node scripts/seed/check_seed_state.mjs
// 結束碼：0＝跟種子一致；1＝被改過（印出哪裡不一樣）；2＝查不了（登入失敗、沒有種子網段）
// 申請單：種子有哪幾張、怎麼認，跟補種子同一份（scripts/lib/asset_seeds.cjs）。
import { loadEnv } from '../lib/env.mjs';
import seeds from '../lib/asset_seeds.cjs';
loadEnv();
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const ADMIN = process.env.TEST_USERNAME, EMP = 'qa_no_ipam';
const AM = '/assetsmanagerapi/assetsmanager/';
const NET = '10.99.1.';

const login = await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: ADMIN, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) }).then((r) => r.json()).catch(() => null);
if (!login?.access_token) { console.log('✗ 查不了：登入失敗'); process.exit(2); }
async function call(m, u, body, path) {
  const r = await fetch(B + u, { method: m, headers: { Authorization: 'Basic ' + login.access_token, 'content-type': 'application/json', App: 'assetsmanager', Path: path }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  return Array.isArray(j) ? j : j?.results ?? [];
}
const ips = async (filter) => (await call('POST', AM + 'assets-inspect-data/agg-query/', { search_source: 'network-ip-status', filter_syntax: `ip = '%${NET}' and ${filter}`, sort: '', sort_by: 'asc', group_by: '', aggregation_syntax: '', aggregation_operate_columns: '' }, '/twmadmin/illegal'))
  .map((r) => r.ip).filter((ip) => ip.startsWith(NET)).map((ip) => Number(ip.split('.')[3])).sort((a, b) => a - b);

const segs = await call('GET', AM + 'network-segment/?page=1&size=200', undefined, '/twmadmin/network');
if (!segs.some((s) => s.Network === NET + '0')) { console.log(`✗ 查不了：沒有種子網段 ${NET}0/28（種子沒建起來）`); process.exit(2); }

const diffs = [];
const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) diffs.push(`${what}：應該是 ${want.map((n) => NET + n).join(' ') || '（沒有）'}，現在是 ${got.map((n) => NET + n).join(' ') || '（沒有）'}`); };
same('已配發', await ips(`allotted = 'True'`), [5, 7, 8, 9, 10, 11, 12]);
same(`一級維運 ${ADMIN}`, await ips(`allotted = 'True' and firstipuserlink__username__username = '%${ADMIN}'`), [5, 7, 8, 10]);
same(`一級維運 ${EMP}`, await ips(`allotted = 'True' and firstipuserlink__username__username = '%${EMP}'`), [9, 11, 12]);
same(`二級維運 ${EMP}`, await ips(`allotted = 'True' and secondipuserlink__username__username = '%${EMP}'`), [8, 9, 10]);

const getRows = async (url, page) => {
  const r = await fetch(B + url, { headers: { Authorization: 'Basic ' + login.access_token, App: 'assetsmanager', Path: page } });
  if (r.status !== 200) { console.log(`✗ 查不了：讀 ${url} 回 ${r.status}`); process.exit(2); }
  return (await r.json()).results;
};
for (const [kind, K] of Object.entries(seeds.種子單)) for (const st of Object.keys(K.說明)) {
  if (!(await seeds.找種子單(getRows, kind, st))) diffs.push(`${K.名稱}單「${st}」頁籤：沒有種子單「${K.說明[st]}」（被核可／退回／抽單了？跑 node scripts/seed/seed_asset.mjs --restore）`);
}

if (!diffs.length) { console.log('✓ 資產管理種子資料跟種子腳本建的一致'); process.exit(0); }
console.log(`✗ 資產管理種子資料被改過（${diffs.length} 處）：`);
for (const d of diffs) console.log(`  - ${d}`);
process.exit(1);
