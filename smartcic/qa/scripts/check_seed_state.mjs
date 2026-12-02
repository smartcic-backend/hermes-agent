// 業務流程開跑前：資產管理種子資料還是不是種子腳本建的樣子（只讀，不寫任何資料）。設計_自動化測試架構.md §5.2、§5.3
// 2026-11-10：探索即測試核可了種子的待審單（10.99.1.5 回收、10.99.1.8 負責人變更），接著跑的業務流程 09_篩選精確 5 支假失敗。
// 預期狀態跟 tests/_agents_trial/_api/資產管理/09_篩選精確.api.spec.ts 開頭的說明一致，改種子要兩邊一起改。
// 用法：node scripts/check_seed_state.mjs
// 結束碼：0＝跟種子一致；1＝被改過（印出哪裡不一樣）；2＝查不了（登入失敗、沒有種子網段）
// 申請單：有 state/seed_asset.json 就照記錄的單號認（11-11：探索「重新申請」會複製出說明文字一樣的副本）；沒有記錄才退回用說明文字認。
import dotenv from 'dotenv';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
dotenv.config({ quiet: true });
let rec = null;
try { rec = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../state/seed_asset.json'), 'utf8')); } catch {}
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

for (const [kind, key, reason, path, label, statuses] of [
  ['ip-apply', 'ApplyStatus', 'ApplyReason', '/assetsManager/userIpAllotment/apply', '配發', ['allotment', 'draw', 'cancel']],
  ['ip-revoke', 'RevokeStatus', 'RevokeReason', '/assetsManager/userIpRevoke/apply', '回收', ['apply', 'approve', 'draw', 'cancel']],
  ['ip-admin-swap', 'SwapStatus', 'SwapReason', '/assetsManager/userIpChange/apply', '變更', ['apply', 'approve', 'draw', 'cancel']],
]) {
  // 有 state/seed_asset.json（seed_asset.mjs 寫的單號）就照單號認：記錄的那張在這個頁籤、別的種子單不在；副本（說明文字一樣的新單）不算
  const mine = rec?.單?.[kind];
  if (statuses.every((st) => mine?.[st]?.單號)) {
    const codeKey = { 'ip-apply': 'ApplyCode', 'ip-revoke': 'RevokeCode', 'ip-admin-swap': 'SwapCode' }[kind];
    for (const st of statuses) {
      const codes = (await call('GET', `${AM}${kind}/?${key}=${st}&page=1&size=500`, undefined, path)).filter((d) => d[key] === st).map((d) => d[codeKey]);
      const own = mine[st].單號;
      if (!codes.includes(own)) diffs.push(`${label}單「${st}」頁籤：種子單 ${own} 不在這個頁籤（被核可／退回／抽單了？跑 node scripts/seed_asset.mjs --restore）`);
      const others = statuses.filter((s) => s !== st && codes.includes(mine[s].單號)).map((s) => `${mine[s].單號}（應在 ${s}）`);
      if (others.length) diffs.push(`${label}單「${st}」頁籤：混進別的種子單 ${others.join('、')}`);
    }
    continue;
  }
  for (const st of statuses) {
    const seeds = (await call('GET', `${AM}${kind}/?${key}=${st}&page=1&size=500`, undefined, path)).filter((d) => String(d[reason]).startsWith(`QA-SEED ${label}-`)).map((d) => d[reason]);
    if (JSON.stringify(seeds) !== JSON.stringify([`QA-SEED ${label}-${st}`])) diffs.push(`${label}單「${st}」頁籤：應該剛好一張「QA-SEED ${label}-${st}」，現在是 ${seeds.join('、') || '（沒有）'}`);
  }
}

if (!diffs.length) { console.log('✓ 資產管理種子資料跟種子腳本建的一致'); process.exit(0); }
console.log(`✗ 資產管理種子資料被改過（${diffs.length} 處）：`);
for (const d of diffs) console.log(`  - ${d}`);
process.exit(1);
