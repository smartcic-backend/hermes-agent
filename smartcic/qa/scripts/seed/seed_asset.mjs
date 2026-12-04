// 資產管理 › 種子資料（空環境用）：可重複執行，已存在的跳過。名稱一律 QA-SEED 開頭。
// 依據：系統知識/測試環境初始化/種子資料_資產管理.md（API 請求格式一節，2026-10-16 實測）
// 用法：node scripts/seed/seed_asset.mjs [--skip-confirm]（不建盤點） [--restore]（補種子：見第 3 節）
// 種子單號記在 state/seed_asset.json（{單: {ip-apply: {allotment: {單號, 建立時間}}}}）：探索會「重新申請」複製出說明文字一樣的副本，
// 只靠說明文字認不出哪張是種子（2026-11-11）。check_seed_state.mjs、09_篩選精確 讀同一份記錄。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { paths } from '../lib/paths.mjs';
loadEnv();
const RESTORE = process.argv.includes('--restore');
const REC_FILE = paths.state('seed_asset.json');
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const ADMIN = process.env.TEST_USERNAME, EMP = 'qa_no_ipam';
const AM = '/assetsmanagerapi/assetsmanager/';
const TAG = 'QA-SEED';

const tok = (await (await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: ADMIN, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) })).json()).access_token;
async function call(m, u, body, path = '/') {
  const r = await fetch(B + u, { method: m, headers: { Authorization: 'Basic ' + tok, 'content-type': 'application/json', App: 'assetsmanager', Path: path }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  return { s: r.status, j, t: t.slice(0, 200) };
}
const rows = (r) => r.j?.results ?? (Array.isArray(r.j) ? r.j : []);
const log = (ok, what, r) => {
  if (!ok) process.exitCode = 1; // 有 ✗ 就回 1，run_round.mjs 才會紅字（11-11）
  console.log(`${ok ? '✓' : '✗'} ${what}${r ? ` → ${r.s} ${ok ? '' : r.t}` : ''}`);
};
const sleep = (ms) => new Promise((z) => setTimeout(z, ms));
const ipRow = async (ip) => rows(await call('POST', AM + 'assets-inspect-data/agg-query/', { search_source: 'network-ip-status', filter_syntax: `ip = '${ip}'`, sort: '', sort_by: 'asc', group_by: '', aggregation_syntax: '', aggregation_operate_columns: '' }, '/twmadmin/illegal'))[0];

// ── 0. 基礎：機房、作業系統、無法確認原因 ──
const dcs = rows(await call('GET', AM + 'data-center/?page=1&size=200', undefined, '/assetsManager/DataCenter'));
for (const code of ['QA-SEED-機房A', 'QA-SEED-機房B']) {
  if (dcs.some((d) => d.code === code)) { log(true, `機房 ${code}（已存在）`); continue; }
  const r = await call('POST', AM + 'data-center/', { code, name: code, location: code, descript: TAG, DataCenter_model: '' }, '/assetsManager/DataCenter');
  log(r.s === 201, `機房 ${code}`, r);
}
const oss = rows(await call('GET', AM + 'device-os/?page=1&size=500', undefined, '/assetsManager/DeviceOs'));
for (const o of [
  { name: 'QA-SEED-Windows', vendor: 'Microsoft', category: 'Windows', eolstatus: false, eoldate: null, eoldesc: '' },
  { name: 'QA-SEED-Linux', vendor: 'Linux', category: 'Linux', eolstatus: false, eoldate: null, eoldesc: '' },
  { name: 'QA-SEED-舊系統EOL', vendor: 'QA', category: 'Windows', eolstatus: true, eoldate: '2020-01-14', eoldesc: 'QA-SEED 已結束支援' },
]) {
  if (oss.some((d) => d.name === o.name)) { log(true, `作業系統 ${o.name}（已存在）`); continue; }
  const r = await call('POST', AM + 'device-os/', { ...o, descript: TAG }, '/assetsManager/DeviceOs');
  log(r.s === 201, `作業系統 ${o.name}`, r);
}
const SKIP_CONFIRM = process.argv.includes('--skip-confirm'); // 無法確認原因也會出現在資產盤點確認頁，一起延後
const reasons = SKIP_CONFIRM ? [] : rows(await call('GET', AM + 'cant-check-reason-enum/', undefined, '/confirmRequest'));
for (const reason_name of SKIP_CONFIRM ? [] : ['QA-資產已移轉', 'QA-SEED-設備已報廢']) {
  if (reasons.some((x) => x.reason_name === reason_name)) { log(true, `無法確認原因 ${reason_name}（已存在）`); continue; }
  const r = await call('POST', AM + 'cant-check-reason-enum/', { reason_name }, '/confirmRequest');
  log(r.s === 201, `無法確認原因 ${reason_name}`, r);
}

// ── 1. 網段 10.99.1.0/28（16 顆）──
const NET = '10.99.1';
const segs = rows(await call('GET', AM + 'network-segment/?page=1&size=200', undefined, '/twmadmin/network'));
if (segs.some((s) => s.Network === `${NET}.0`)) log(true, `網段 ${NET}.0/28（已存在）`);
else {
  const r = await call('POST', AM + 'network-segment-build/run/', { Network: `${NET}.0`, Description: `${TAG} 網段A`, Mask: '255.255.255.240', Gateway: `${NET}.1`, DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA-SEED-機房A', keep_ips: [] }, '/twmadmin/network');
  log(r.s === 200, `網段 ${NET}.0/28`, r);
  for (let i = 0; i < 30 && !(await ipRow(`${NET}.10`)); i++) await sleep(2000);
}
// 192.0.2.0/24：tests/_agents_trial/_api/資產管理 的共用網段（_lib.ts 的 SEED_NET，取 .100～.249 用）。
// 2026-10-20 前沒有腳本建它，環境重置後 API 測試 26 支卡在「可用 IP 不夠」，補進種子。
if (segs.some((s) => s.Network === '192.0.2.0')) log(true, '網段 192.0.2.0/24（已存在）');
else {
  const r = await call('POST', AM + 'network-segment-build/run/', { Network: '192.0.2.0', Description: `${TAG} API測試網段`, Mask: '255.255.255.0', Gateway: '192.0.2.1', DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA-SEED-機房A', keep_ips: [] }, '/twmadmin/network');
  log(r.s === 200, '網段 192.0.2.0/24', r);
  // IP 是背景產生的：等到測試會用的最後一顆 .249 出現。2026-10-27 重置後只等 60 秒看 .200，
  // 測試一開跑 IP 還沒產生完，配發 2 支卡「可用 IP 不夠」，後面的測試又正常
  let ready = false;
  for (let i = 0; i < 150 && !(ready = !!(await ipRow('192.0.2.249'))); i++) await sleep(2000);
  log(ready, `網段 192.0.2.0/24 IP 產生完成${ready ? '' : '（等 5 分鐘還沒好，API 測試會缺可用 IP）'}`);
  if (!ready) process.exitCode = 1;
}

// ── 2. IP 配發分布：.2-.4 未配發；.5-.7 admin；.8-.10 admin＋二級 qa_no_ipam；.11-.12 qa_no_ipam ──
const want = [
  [[5, 6, 7], ADMIN, ''], [[8, 9, 10], ADMIN, EMP], [[11, 12], EMP, ''],
];
for (const [nums, first, second] of want) {
  const ips = nums.map((n) => `${NET}.${n}`);
  const free = [];
  // .6 的設計是「回收已核可 → 變回未配發」：已有核可的種子回收單就不要再指派（2026-10-20 重跑時把它又配出去了）
  const revokedOk = async (ip) => ip === `${NET}.6` && rows(await call('GET', `${AM}ip-revoke/?RevokeStatus=approve&page=1&size=200`, undefined, '/')).some((d) => JSON.stringify(d).includes(TAG));
  for (const ip of ips) { const row = await ipRow(ip); if (row && !row.allotted && !(await revokedOk(ip))) free.push(ip); }
  if (!free.length) { log(true, `指派 ${ips.join(',')}（已配發）`); continue; }
  const r = await call('POST', AM + 'allocate/easy-allocate/', {
    detail: free.map((ip) => ({ IP: true, IPAddress: ip, Hostname: 'QA-SEED-HOST-' + ip.split('.')[3], AdminName: first, SecondAdminName: second, ApplyNotes: '管理者配發' })),
    custom_reason: `${TAG} 指派`,
  }, '/twmadmin/illegal');
  log(r.s === 201, `指派 ${free.join(',')} 一級=${first}${second ? ' 二級=' + second : ''}`, r);
}

// 192.0.2.251：給畫面測試用（API 測試只拿 .100～.249）。
//   - 匯入測試「資產變更」要一顆兩個維運人員都有的已配發 IP（以前寫死 61.31.81.2，重置後沒了）
//   - 查詢與報表 › Hostname篩選 找 Hostname 含 DCN 的資料，空環境沒有
//   .250 留給匯入測試「資產指派」當未配發的 IP，不要配出去
{
  const ip = '192.0.2.251';
  const row = await ipRow(ip);
  if (!row) log(false, `指派 ${ip}（IP 不存在，網段還沒產生完？）`);
  else if (row.allotted) log(true, `指派 ${ip}（已配發）`);
  else {
    const r = await call('POST', AM + 'allocate/easy-allocate/', {
      detail: [{ IP: true, IPAddress: ip, Hostname: 'QA-SEED-DCN-251', AdminName: ADMIN, SecondAdminName: EMP, ApplyNotes: '管理者配發' }],
      custom_reason: `${TAG} 指派（畫面測試用）`,
    }, '/twmadmin/illegal');
    log(r.s === 201, `指派 ${ip} 一級=${ADMIN} 二級=${EMP} Hostname=QA-SEED-DCN-251`, r);
  }
}

// ── 3. 申請單：每種單每個頁籤一張，單號記在 state/seed_asset.json ──
// 每張的判斷順序：
//   1. 有記錄 → 照單號查：還在該在的狀態＝✓；不在（被核可／退回／抽單）→ 預設模式只提醒，--restore 才重建
//   2. 沒記錄（第一次）或記錄的單號查不到（.89 重置過）→ 認領：這個狀態裡說明文字完全一樣、最早建的那張（副本都比種子晚建）
//   3. 認領不到 → 照原本的建法建一張（說明文字不變）
// 單子狀態只能往前走、申請中的單也刪不掉，所以「補」＝重建一張新的，舊的留著（副本不算種子）。
const KINDS = {
  'ip-apply': { label: '配發', code: 'ApplyCode', status: 'ApplyStatus', reason: 'ApplyReason', path: '/assetsManager/userIpAllotment/apply' },
  'ip-revoke': { label: '回收', code: 'RevokeCode', status: 'RevokeStatus', reason: 'RevokeReason', path: '/assetsManager/userIpRevoke/apply' },
  'ip-admin-swap': { label: '變更', code: 'SwapCode', status: 'SwapStatus', reason: 'SwapReason', path: '/assetsManager/userIpChange/apply' },
};
let rec = { 單: {} };
try { if (existsSync(REC_FILE)) rec = JSON.parse(readFileSync(REC_FILE, 'utf8')); } catch { console.log(`— ${REC_FILE} 讀不了，當作沒有記錄`); }
rec.單 ??= {};
let built = 0, drifted = 0;
const byCode = async (kind, code) => { const r = await call('GET', `${AM}${kind}/${code}/`, undefined, KINDS[kind].path); return r.s === 200 ? r.j : null; };
const remember = (kind, st, d) => { (rec.單[kind] ??= {})[st] = { 單號: d[KINDS[kind].code], 建立時間: d.created_at }; };
// 回傳 true＝這張不用建（已經好了，或預設模式下被改過只提醒）
async function settle(kind, st, adoptMatch) {
  const K = KINDS[kind];
  const what = `${K.label}申請 ${st}`;
  const code = rec.單[kind]?.[st]?.單號;
  if (code) {
    const d = await byCode(kind, code);
    if (d && d[K.status] === st) { log(true, `${what} ${code}（已存在／狀態正確）`); return true; }
    if (d) {
      if (!RESTORE) { drifted++; console.log(`✗ ${what} ${code} 被改成 ${d[K.status]}：跑 node scripts/seed/seed_asset.mjs --restore 補`); return true; }
      console.log(`— ${what} ${code} 被改成 ${d[K.status]}，重建一張`);
      return false;
    }
  }
  const cand = rows(await call('GET', `${AM}${kind}/?${K.status}=${st}&page=1&size=500`, undefined, K.path))
    .filter((d) => d[K.status] === st && adoptMatch(String(d[K.reason])))
    .sort((a, b) => a.id - b.id)[0];
  if (cand) { remember(kind, st, cand); log(true, `${what} ${cand[K.code]}（已存在，記下單號）`); return true; }
  return false;
}
const exact = (kind, st) => (s) => s === `${TAG} ${KINDS[kind].label}-${st}`;
// 明細帶 SwitchPort（實體設備）：配發許可 各頁籤的第一列才有「配發回覆」「內容」按鈕給探索點（11-17）
const newApply = (reason) => call('POST', AM + 'ip-apply/', { details: [{ IP: true, Hostname: 'QA-SEED-APPLY', ApplyNotes: reason, OsType: 'QA-SEED-Windows', DeviceType: false, SwitchPort: true, SwitchPortDesc: `${TAG}-SP說明` }], ApplyName: ADMIN, ApplyReason: reason, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '' }, '/assetsManager/userIpAllotment/apply');
const done = (kind, st, d) => { built++; remember(kind, st, d); };

// 補 IP（只在 --restore）：建回收／變更單前，IP 要是已配發、一級／二級維運是指定的人
const easySwap = (ip, from, to, role = 'first') => call('POST', AM + 'admin-swap/easy-admin-swap/', { custom_reason: `${TAG} 補種子`, SwapDetail: [{ SwapTarget: ip, SwapFrom: from, SwapTo: to, SwapRole: role }] }, '/twmadmin/illegal');
async function ensureIp(ip, first, second) {
  const row = await ipRow(ip);
  if (!row) { log(false, `補 IP ${ip}（IP 不存在）`); return false; }
  if (!row.allotted) {
    const r = await call('POST', AM + 'allocate/easy-allocate/', { detail: [{ IP: true, IPAddress: ip, Hostname: 'QA-SEED-HOST-' + ip.split('.')[3], AdminName: first, SecondAdminName: second, ApplyNotes: '管理者配發' }], custom_reason: `${TAG} 補種子` }, '/twmadmin/illegal');
    log(r.s === 201, `補 IP ${ip} 重新指派 一級=${first}${second ? ' 二級=' + second : ''}`, r);
    return r.s === 201;
  }
  const cur = row.firstipuserlink__username__username;
  if (cur !== first) {
    const r = await easySwap(ip, cur, first);
    log(r.s < 300, `補 IP ${ip} 一級維運 ${cur}→${first}`, r);
    if (r.s >= 300) return false;
  }
  const cur2 = row.secondipuserlink__username__username || '';
  if (cur2 !== second) {
    const r = await easySwap(ip, cur2, second, 'second');
    log(r.s < 300, `補 IP ${ip} 二級維運 ${cur2 || '（無）'}→${second || '（無）'}`, r);
    if (r.s >= 300) return false;
  }
  return true;
}
// 種子 IP 最後該有的樣子（跟 check_seed_state.mjs、09_篩選精確 開頭說明一致）：[一級, 二級]；null＝未配發
const FINAL = { 5: [ADMIN, ''], 6: null, 7: [ADMIN, ''], 8: [ADMIN, EMP], 9: [EMP, EMP], 10: [ADMIN, EMP], 11: [EMP, ''], 12: [EMP, ''] };
if (RESTORE) {
  for (const [n, want] of Object.entries(FINAL)) {
    const ip = `${NET}.${n}`;
    if (want) { await ensureIp(ip, ...want); continue; }
    const row = await ipRow(ip);
    if (row?.allotted) { const r = await call('POST', AM + 'revoke/easy-revoke/', { ips: [ip], custom_reason: `${TAG} 補種子` }, '/twmadmin/illegal'); log(r.s < 300, `補 IP ${ip} 收回成未配發`, r); }
  }
}

// 配發申請：申請中、已配發、已抽單、已退回
// 「已配發」認領第 2 節「指派」自動產生的單（說明「QA-SEED 指派」），不另外核可一張：核可會把 .13 配出去，
// 09_篩選精確 的「已配發＝.5 .7～.12」就不對了（11-11 查：以前 has() 看到指派單就當已存在，從來沒建過 .13）
if (!(await settle('ip-apply', 'approve', (s) => s === `${TAG} 指派`))) log(false, '配發申請 approve（找不到第 2 節「QA-SEED 指派」產生的已配發單）');
for (const [st, fn] of [
  ['allotment', async () => ({ s: 201 })],
  ['draw', (c) => call('POST', AM + 'apply-update/draw-apply/', { code: c }, '/assetsManager/userIpAllotment/apply')],
  ['cancel', (c) => call('POST', AM + 'apply-update/cancel-apply/', { code: c, reason: `${TAG} 退回` }, '/assetsManager/userIpAllotment/approve')],
]) {
  if (await settle('ip-apply', st, exact('ip-apply', st))) continue;
  const c = await newApply(`${TAG} 配發-${st}`);
  if (c.s !== 201) { log(false, `配發申請 ${st}`, c); continue; }
  const r = await fn(c.j.ApplyCode);
  log(r.s < 300, `配發申請 ${st} ${c.j.ApplyCode}（新建）`, st === 'allotment' ? c : r);
  if (r.s < 300) done('ip-apply', st, (await byCode('ip-apply', c.j.ApplyCode)) ?? c.j);
}

// 回收申請：申請中（.5）、已核可（.6 → 變回未配發）、已抽單（.7）、已退回（.11）
for (const [st, ip, fn] of [
  ['apply', `${NET}.5`, null],
  ['approve', `${NET}.6`, async (c) => call('POST', AM + 'network-ip-status-update/revoke-ips/', { ...(await byCode('ip-revoke', c)), approve_reason: TAG }, '/assetsManager/userIpRevoke/approve')],
  ['draw', `${NET}.7`, (c) => call('POST', AM + 'apply-update/draw-apply/', { code: c }, '/assetsManager/userIpRevoke/apply')],
  ['cancel', `${NET}.11`, (c) => call('POST', AM + 'apply-update/cancel-apply/', { code: c, reason: `${TAG} 退回` }, '/assetsManager/userIpRevoke/approve')],
]) {
  if (await settle('ip-revoke', st, exact('ip-revoke', st))) continue;
  const n = Number(ip.split('.')[3]);
  if (RESTORE && !(await ensureIp(ip, ...(FINAL[n] ?? [ADMIN, ''])))) { log(false, `回收申請 ${st}（${ip} 補不回建單前的樣子）`); continue; }
  const row = await ipRow(ip);
  const by = row?.firstipuserlink__username__username || ADMIN;
  const c = await call('POST', AM + 'ip-revoke/', { RevokeReason: `${TAG} 回收-${st}`, ApplyBy: by, ApproveBy: '', RevokeIPs: [ip], pre_revoke_mode: false }, '/assetsManager/userIpRevoke/apply');
  if (c.s !== 201) { log(false, `回收申請 ${st} ${ip}`, c); continue; }
  const r = fn ? await fn(c.j.RevokeCode) : c;
  log(r.s < 300, `回收申請 ${st} ${c.j.RevokeCode}（${ip}，新建）`, r);
  if (r.s < 300) done('ip-revoke', st, (await byCode('ip-revoke', c.j.RevokeCode)) ?? c.j);
}

// 負責人變更：申請中（.8 admin→qa_no_ipam）、已變更（.9 admin→qa_no_ipam）、已抽單（.10 admin→qa_no_ipam）、已退回（.12 qa_no_ipam→admin）
// 建單前一級維運固定是 from（以前用「現任的反方向」，.9 被改過的話重建會把它變回 admin，11-11 改成寫死）
for (const [st, ip, from, to, fn] of [
  ['apply', `${NET}.8`, ADMIN, EMP, null],
  ['approve', `${NET}.9`, ADMIN, EMP, (c) => call('POST', AM + 'network-ip-status-update/admin-swap-ips/', { SwapCode: c, approve_reason: TAG }, '/assetsManager/userIpChange/approve')],
  ['draw', `${NET}.10`, ADMIN, EMP, (c) => call('POST', AM + 'apply-update/draw-apply/', { code: c }, '/assetsManager/userIpChange/apply')],
  ['cancel', `${NET}.12`, EMP, ADMIN, (c) => call('POST', AM + 'apply-update/cancel-apply/', { code: c, reason: `${TAG} 退回` }, '/assetsManager/userIpChange/approve')],
]) {
  if (await settle('ip-admin-swap', st, exact('ip-admin-swap', st))) continue;
  const n = Number(ip.split('.')[3]);
  if (RESTORE && !(await ensureIp(ip, from, FINAL[n][1]))) { log(false, `負責人變更 ${st}（${ip} 補不回建單前的樣子）`); continue; }
  const cur = (await ipRow(ip))?.firstipuserlink__username__username;
  if (cur !== from) { log(false, `負責人變更 ${st}（${ip} 一級維運是 ${cur}，不是 ${from}；要補請加 --restore）`); continue; }
  const c = await call('POST', AM + 'ip-admin-swap/', { SwapReason: `${TAG} 變更-${st}`, ApplyBy: from, ApproveBy: '', SwapDetail: [{ SwapTarget: ip, SwapFrom: from, SwapTo: to, SwapRole: 'first' }] }, '/assetsManager/userIpChange/apply');
  if (c.s !== 201) { log(false, `負責人變更 ${st} ${ip}`, c); continue; }
  const r = fn ? await fn(c.j.SwapCode) : c;
  log(r.s < 300, `負責人變更 ${st} ${c.j.SwapCode}（${ip} ${from}→${to}，新建）`, r);
  if (r.s < 300) done('ip-admin-swap', st, (await byCode('ip-admin-swap', c.j.SwapCode)) ?? c.j);
}

rec.說明 = '資產管理種子單的單號（scripts/seed/seed_asset.mjs 寫；check_seed_state.mjs、09_篩選精確 讀）。探索的副本說明文字一樣，以這裡的單號為準';
rec.更新時間 = new Date().toISOString();
mkdirSync(dirname(REC_FILE), { recursive: true });
writeFileSync(REC_FILE, JSON.stringify(rec, null, 2) + '\n');
console.log(`申請單：新建 ${built} 張${drifted ? `；${drifted} 張被改過沒補（加 --restore）` : ''}；單號記在 ${REC_FILE}`);

// ── 4. 盤點：要有一個啟用中、今天在期間內的盤點 ──
// --skip-confirm：不碰盤點（2026-10-20：別的 session 正在測資產盤點確認，等它測完再補）
if (SKIP_CONFIRM) { console.log('— 跳過盤點與無法確認原因（--skip-confirm）'); console.log('完成'); process.exit(0); }
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE');
const reqs = rows(await call('GET', '/assetsmanagerapi/celery/asset-confirm-request/?ordering=', undefined, '/confirmRequest'));
const live = reqs.find((q) => q.status === 'active' && q.expiration_date >= day(0));
const mine = reqs.find((q) => q.title === `${TAG}-盤點`);
if (live) log(true, `盤點 ${live.title}（已存在，到 ${live.expiration_date}）`);
// 同名盤點還在但被停用或過期（測試會切掉它，2026-10-21）：改回啟用、延長期限，不然新建會撞名 400
else if (mine) {
  const r = await call('PATCH', `/assetsmanagerapi/celery/asset-confirm-request/${mine.id}/`, { status: 'active', expiration_date: day(30) }, '/confirmRequest');
  log(r.s === 200, `盤點 ${mine.title}（重新啟用，到 ${day(30)}）`, r);
}
else {
  const t = `${TAG}-盤點`; const tpl = (s) => ({ subject: s, body: '<p>QA 種子盤點</p>' });
  const r = await call('POST', '/assetsmanagerapi/celery/asset-confirm-request/', { title: t, description: TAG, remind_start_date: day(0), expiration_date: day(30), remind_after: 0, remind_count: 0, remind_supervisor_count: 0, remind_template: tpl(t), remind_supervisor_template: tpl(t), remind_email_cc: [], status: 'active', crontab_display: '0 5 * * *', task_email_enabled: false, task_email_to: [], task_success_send_email: false }, '/confirmRequest');
  log(r.s === 201, `盤點 ${t}`, r);
}
console.log('完成');
