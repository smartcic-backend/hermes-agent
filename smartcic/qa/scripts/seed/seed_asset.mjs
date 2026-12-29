// 資產管理 › 種子資料：缺的建、被改過的改回來，可重複執行。名稱一律 QA-SEED 開頭。
// 依據：系統知識/測試環境初始化/種子資料_資產管理.md（API 請求格式一節，2026-10-16 實測）
// 用法：node scripts/seed/seed_asset.mjs [--dry-run]（只列不寫）
// IP 該長怎樣、申請單有哪幾張、怎麼認：scripts/lib/asset_seeds.cjs。這支只管怎麼做出來。
import seeds from '../lib/asset_seeds.cjs';
import { TAG, DRY, call as send, list as readList, query, ensure, fix, finish, report, sleep } from './seed_lib.mjs';
const { 員工, 種子IP, 單的IP, IP查詢, IP現況, 種子單, 找種子單 } = seeds;
const ADMIN = process.env.TEST_USERNAME;
const AM = '/assetsmanagerapi/assetsmanager/';
const P = (path) => ({ app: 'assetsmanager', path });
const post = (u, body, path) => send('POST', AM + u, body, P(path));
const list = (u, path) => readList(u, P(path));
const 查IP = (條件) => { const q = IP查詢(條件); return query(q.網址, q.內容, P(q.頁)); };
const 一顆 = async (ip) => (await 查IP(`ip = '${ip}'`))[0];

// ── 1. 機房、作業系統、無法確認原因 ──
console.log(`【1】機房、作業系統、無法確認原因${DRY ? '（--dry-run）' : ''}`);
const dcs = await list(`${AM}data-center/?page=1&size=200`, '/assetsManager/DataCenter');
for (const code of ['QA-SEED-機房A', 'QA-SEED-機房B']) {
  await ensure(`機房 ${code}`, dcs.some((d) => d.code === code), () => post('data-center/', { code, name: code, location: code, descript: TAG, DataCenter_model: '' }, '/assetsManager/DataCenter'));
}
const oss = await list(`${AM}device-os/?page=1&size=500`, '/assetsManager/DeviceOs');
for (const o of [
  { name: 'QA-SEED-Windows', vendor: 'Microsoft', category: 'Windows', eolstatus: false, eoldate: null, eoldesc: '' },
  { name: 'QA-SEED-Linux', vendor: 'Linux', category: 'Linux', eolstatus: false, eoldate: null, eoldesc: '' },
  { name: 'QA-SEED-舊系統EOL', vendor: 'QA', category: 'Windows', eolstatus: true, eoldate: '2020-01-14', eoldesc: 'QA-SEED 已結束支援' },
]) await ensure(`作業系統 ${o.name}`, oss.some((d) => d.name === o.name), () => post('device-os/', { ...o, descript: TAG }, '/assetsManager/DeviceOs'));
const reasons = await list(`${AM}cant-check-reason-enum/`, '/confirmRequest');
for (const reason_name of ['QA-資產已移轉', 'QA-SEED-設備已報廢']) {
  await ensure(`無法確認原因 ${reason_name}`, reasons.some((x) => x.reason_name === reason_name), () => post('cant-check-reason-enum/', { reason_name }, '/confirmRequest'));
}

// ── 2. 網段 ──
// IP 是背景產生的：等最後一顆出現。2026-10-27 重置後只等到 .200，測試一開跑就卡「可用 IP 不夠」
console.log('【2】網段');
const segs = await list(`${AM}network-segment/?page=1&size=200`, '/twmadmin/network');
for (const g of [
  { net: '10.99.1.0', cidr: 28, Mask: '255.255.255.240', Gateway: '10.99.1.1', Description: `${TAG} 網段A`, 最後一顆: '10.99.1.14' },
  // tests/specs/_api/資產管理 的共用網段（_lib.ts 的 SEED_NET，取 .100～.249 用）
  { net: '192.0.2.0', cidr: 24, Mask: '255.255.255.0', Gateway: '192.0.2.1', Description: `${TAG} API測試網段`, 最後一顆: '192.0.2.251' },
]) {
  const 有 = segs.some((s) => s.Network === g.net);
  await ensure(`網段 ${g.net}/${g.cidr}`, 有, () => post('network-segment-build/run/', { Network: g.net, Description: g.Description, Mask: g.Mask, Gateway: g.Gateway, DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA-SEED-機房A', keep_ips: [] }, '/twmadmin/network'));
  if (有 || DRY) continue;
  let ready = false;
  for (let i = 0; i < 150 && !(ready = !!(await 一顆(g.最後一顆))); i++) await sleep(2000);
  if (!ready) { report.失敗++; console.log(`  ✗ 網段 ${g.net} 等 5 分鐘 IP 還沒產生完`); }
}

// ── 3. IP：每顆都改成該有的樣子 ──
console.log('【3】IP 配發');
const 單們 = {}; // 種類 → 狀態 → 找到的種子單
for (const [kind, K] of Object.entries(種子單)) for (const st of Object.keys(K.說明)) (單們[kind] ??= {})[st] = await 找種子單(list, kind, st);

const 樣子 = (v) => (v ? `一級 ${v[0]}${v[1] ? `、二級 ${v[1]}` : ''}` : '未配發');
const 換人 = (ip, from, to, role) => post('admin-swap/easy-admin-swap/', { custom_reason: `${TAG} 補種子`, SwapDetail: [{ SwapTarget: ip, SwapFrom: from, SwapTo: to, SwapRole: role }] }, '/twmadmin/illegal');
async function 對齊(row, want, Hostname = `QA-SEED-HOST-${row.ip.split('.')[3]}`) {
  const { ip } = row, now = IP現況(row);
  if (JSON.stringify(now) === JSON.stringify(want)) return want && ensure(`${ip} ${樣子(want)}`, true);
  const label = `${ip} ${樣子(now)} → ${樣子(want)}`;
  if (!want) return fix(label, () => post('revoke/easy-revoke/', { ips: [ip], custom_reason: `${TAG} 補種子` }, '/twmadmin/illegal'));
  // 指派會自動產生一張已配發的申請單，說明就是「配發單 › 已配發」那張種子的說明；不另外核可配發單，核可會多配出一顆 IP
  if (!now) return ensure(label, false, () => post('allocate/easy-allocate/', { detail: [{ IP: true, IPAddress: ip, Hostname, AdminName: want[0], SecondAdminName: want[1], ApplyNotes: '管理者配發' }], custom_reason: 種子單['ip-apply'].說明.approve }, '/twmadmin/illegal'));
  for (const [i, role] of ['first', 'second'].entries()) if (now[i] !== want[i]) await fix(`${label}（${role === 'first' ? '一級' : '二級'}）`, () => 換人(ip, now[i], want[i], role));
}
const 表 = 種子IP(ADMIN);
const 現在 = new Map([...await 查IP("ip = '%10.99.1.'"), ...await 查IP("ip = '192.0.2.251'")].map((r) => [r.ip, r]));
for (const ip of Object.keys(表)) if (!現在.has(ip) && !DRY) { report.失敗++; console.log(`  ✗ ${ip} 不存在（網段的 IP 沒產生？）`); }
for (const [ip, row] of 現在) {
  const x = 表[ip];
  const 單沒建 = x?.單 && !單們[x.單[0]][x.單[1]];
  await 對齊(row, 單沒建 ? x.建單前 : x?.最後 ?? null, x?.Hostname);
}

// ── 4. 申請單：每種單每個頁籤一張 ──
// 單子狀態只能往前走、申請中的單也刪不掉，所以被動過的「補」＝重建一張，舊的留著
console.log('【4】申請單');
const 抽單 = (code, path) => post('apply-update/draw-apply/', { code }, path);
const 退回 = (code, path) => post('apply-update/cancel-apply/', { code, reason: `${TAG} 退回` }, path);
const 流程 = {
  'ip-apply': {
    // 明細帶 SwitchPort（實體設備）：配發許可 各頁籤的第一列才有「配發回覆」「內容」按鈕給探索點（11-17）
    送出: (說明) => post('ip-apply/', { details: [{ IP: true, Hostname: 'QA-SEED-APPLY', ApplyNotes: 說明, OsType: 'QA-SEED-Windows', DeviceType: false, SwitchPort: true, SwitchPortDesc: `${TAG}-SP說明` }], ApplyName: ADMIN, ApplyReason: 說明, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '' }, '/assetsManager/userIpAllotment/apply'),
    許可頁: '/assetsManager/userIpAllotment/approve',
  },
  'ip-revoke': {
    送出: (說明, ip, 一級) => post('ip-revoke/', { RevokeReason: 說明, ApplyBy: 一級, ApproveBy: '', RevokeIPs: [ip], pre_revoke_mode: false }, '/assetsManager/userIpRevoke/apply'),
    許可頁: '/assetsManager/userIpRevoke/approve',
    核可: async (code, path) => post('network-ip-status-update/revoke-ips/', { ...(await send('GET', `${AM}ip-revoke/${code}/`, undefined, P(path))).j, approve_reason: TAG }, path),
  },
  'ip-admin-swap': {
    送出: (說明, ip, 一級) => post('ip-admin-swap/', { SwapReason: 說明, ApplyBy: 一級, ApproveBy: '', SwapDetail: [{ SwapTarget: ip, SwapFrom: 一級, SwapTo: 一級 === ADMIN ? 員工 : ADMIN, SwapRole: 'first' }] }, '/assetsManager/userIpChange/apply'),
    許可頁: '/assetsManager/userIpChange/approve',
    核可: (code, path) => post('network-ip-status-update/admin-swap-ips/', { SwapCode: code, approve_reason: TAG }, path),
  },
};
for (const [kind, K] of Object.entries(種子單)) for (const [st, 說明] of Object.entries(K.說明)) {
  const F = 流程[kind], ip = 單的IP[kind]?.[st];
  await ensure(`${K.名稱}單 ${st}${ip ? `（${ip}）` : ''}`, !!單們[kind][st], async () => {
    if (kind === 'ip-apply' && st === 'approve') { // 第 3 節指派時自動產生的；找得到就好
      return (await 找種子單(list, kind, st)) ? { s: 200 } : { s: 0, t: `沒有說明是「${說明}」的已配發單，而 IP 都已經配好了：把 10.99.1.5 回收再跑一次` };
    }
    const c = await F.送出(說明, ip, ip && (表[ip].建單前 ?? 表[ip].最後)[0]);
    if (c.s !== 201) return c;
    const code = c.j[K.單號欄];
    return st === 'draw' ? 抽單(code, K.頁) : st === 'cancel' ? 退回(code, F.許可頁) : st === 'approve' ? F.核可(code, F.許可頁) : c;
  });
}

// ── 5. 盤點：要有一個啟用中、今天在期間內的 ──
console.log('【5】盤點');
const CR = '/assetsmanagerapi/celery/asset-confirm-request/';
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE');
const title = `${TAG}-盤點`;
const reqs = await list(`${CR}?ordering=`, '/confirmRequest');
const live = reqs.find((q) => q.status === 'active' && q.expiration_date >= day(0));
const mine = reqs.find((q) => q.title === title);
// 同名盤點還在但被停用或過期（測試會切掉它，2026-10-21）：改回啟用、延長期限，不然新建會撞名 400
if (!live && mine) await fix(`盤點 ${title} 重新啟用到 ${day(30)}`, () => send('PATCH', `${CR}${mine.id}/`, { status: 'active', expiration_date: day(30) }, P('/confirmRequest')));
else await ensure(live ? `盤點 ${live.title}（到 ${live.expiration_date}）` : `盤點 ${title}`, !!live, () => {
  const tpl = { subject: title, body: '<p>QA 種子盤點</p>' };
  return send('POST', CR, { title, description: TAG, remind_start_date: day(0), expiration_date: day(30), remind_after: 0, remind_count: 0, remind_supervisor_count: 0, remind_template: tpl, remind_supervisor_template: tpl, remind_email_cc: [], status: 'active', crontab_display: '0 5 * * *', task_email_enabled: false, task_email_to: [], task_success_send_email: false }, P('/confirmRequest'));
});
finish();
