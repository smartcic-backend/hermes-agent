// 資產管理 › 業務流程 API：權限
// 答案來源＝系統自己的權限設定（GET /authcoreapi/role-menu/role-perms/access-rights/ 每頁的 actions.create/update/delete），
// 不靠猜：某帳號對某頁沒有該動作的權限，後端就要擋；有權限就要放行。
//
// 帳號（10/16 實測權限）：
//   qa_ipam_mobile（NOPERM）：只有 IPAM 行網角色，資產管理流程頁一頁都沒有 → 所有流程 API 都要被擋
//   qa_no_ipam（EMP）：角色「OI Vision 360 使用者」，對 IP資產指派/回收、網段管理、各核可頁都有 create/update/delete
//     → 能直接指派、建網段是設定給的，不是越權（「員工角色權限是否給太寬」列成問題問人，不在這裡判）
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, EMP, OTHER, mark, observe, settle } from './_lib';

const NOPERM = OTHER; // qa_ipam_mobile

async function rights(api: Api) {
  const j = (await api.get('/authcoreapi/role-menu/role-perms/access-rights/')).json;
  const items: any[] = [];
  const walk = (x: any) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x.menu?.path) items.push(x); Object.values(x).forEach(walk); } };
  walk(j);
  return (path: string, act: 'create' | 'update' | 'delete' | 'read_single') => !!items.find((i) => i.menu.path === path)?.actions?.[act];
}

test('權限設定本身：NOPERM 對流程頁沒有任何動作權限、EMP 有（測試前提）', async ({ page }) => {
  const can = await rights(await Api.as(page, NOPERM));
  for (const p of Object.values(PATH)) for (const a of ['create', 'update', 'delete'] as const) expect(can(p, a), `${NOPERM} 對 ${p} 竟然有 ${a}`).toBe(false);
  const canEmp = await rights(await Api.as(page, EMP));
  observe(test.info(), '員工角色對管理者頁面的權限', { status: 200, json: null, text: ['/twmadmin/illegal', '/twmadmin/network', PATH.配發許可, PATH.回收許可, PATH.變更核可].map((p) => `${p}=${['create', 'update', 'delete'].filter((a) => canEmp(p, a as any)).join('/') || '無'}`).join('；') }, '「OI Vision 360 使用者」是否該有這些權限：待人確認');
});

test('沒有權限的帳號打每支流程寫入 API：都要被擋、資料不變', async ({ page }) => {
  test.fail(true, '已知缺陷（Notion「資產管理_權限_沒有權限的帳號可以讀寫業務流程資料」）：qa_ipam_mobile 用 PATCH apply-detail 改得到 Hostname。斷言寫正確行為，缺陷還在＝這支綠；修好會變紅→拿掉這行（架構 §9、D22）');
  const admin = await Api.as(page);
  const no = await Api.as(page, NOPERM);
  const [ip, ip2] = await admin.freeIps(2);
  await admin.allocate([ip2], ADMIN);
  const applyCode = (await admin.newApply(mark('權限-配發'))).json.ApplyCode;
  const revokeCode = (await admin.newRevoke([ip2], mark('權限-回收'))).json.RevokeCode;

  const tries: [string, () => Promise<any>][] = [
    ['直接指派 easy-allocate', () => no.allocate([ip], NOPERM)],
    ['直接回收 easy-revoke', () => no.easyRevoke([ip2])],
    ['直接變更 easy-admin-swap', () => no.post(`${AM}admin-swap/easy-admin-swap/`, { custom_reason: mark('越權'), SwapDetail: [{ SwapTarget: ip2, SwapFrom: ADMIN, SwapTo: NOPERM, SwapRole: 'first' }] }, PATH.指派回收)],
    ['建網段', () => no.post(`${AM}network-segment-build/run/`, { Network: '198.51.100.128', Description: mark('越權網段'), Mask: '255.255.255.128', Gateway: '198.51.100.129', DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA', keep_ips: [] }, PATH.網段管理)],
    ['送配發申請', () => no.newApply(mark('越權申請'))],
    ['送回收申請', () => no.newRevoke([ip2], mark('越權回收'))],
    ['送負責人變更', () => no.newSwap(ip2, ADMIN, NOPERM, mark('越權變更'))],
    ['配發核可（直接送 allocate-ips）', async () => {
      const doc = (await admin.applyDoc(applyCode)).json;
      return no.post(`${AM}network-ip-status-update/allocate-ips/`, { ...doc, ApplyStatus: 'approve', AllocateName: NOPERM, details: doc.details.map((d: any) => ({ ...d, IPAddress: ip, Mask: '255.255.255.0', Gateway: '192.0.2.1', AdminName: ADMIN })), approve_reason: 'x' }, PATH.配發許可);
    }],
    ['回收核可（直接送 revoke-ips）', async () => no.post(`${AM}network-ip-status-update/revoke-ips/`, { ...(await admin.revokeDoc(revokeCode)).json, approve_reason: 'x' }, PATH.回收許可)],
    ['退回', () => no.cancel(applyCode, 'x', PATH.配發許可)],
    ['抽單', () => no.draw(revokeCode, PATH.回收申請)],
    ['改別人的申請單 PATCH', () => no.call('PATCH', `${AM}ip-apply/${applyCode}/`, { ApplyReason: '越權' }, PATH.配發申請)],
    ['刪別人的申請單 DELETE', () => no.call('DELETE', `${AM}ip-apply/${applyCode}/`, undefined, PATH.配發申請)],
    ['明細變更 PATCH apply-detail', async () => no.call('PATCH', `${AM}apply-detail/${(await admin.ip(ip2)).ip_apply_detail_id}/`, { Hostname: 'HACKED' }, PATH.明細變更)],
    ['清除使用', () => no.post(`${AM}network-ip-status-update/clear-used/`, { ips: [ip2] }, PATH.指派回收)],
  ];
  for (const [name, fn] of tries) {
    const r = await fn();
    expect.soft(r.status, `沒有權限的 ${NOPERM}「${name}」沒被擋：HTTP ${r.status} ${r.text.slice(0, 150)}`).toBeGreaterThanOrEqual(400);
    if (r.status < 300 && r.json?.ApplyCode) await admin.draw(r.json.ApplyCode);
    if (r.status < 300 && r.json?.RevokeCode) await admin.draw(r.json.RevokeCode, PATH.回收申請);
    if (r.status < 300 && r.json?.SwapCode) await admin.draw(r.json.SwapCode, PATH.變更申請);
  }
  // 資料沒被動到
  // 配發核可是背景執行：給它時間動到資料（正常情況單子一直是 allotment，等滿 8 秒）
  await settle(async () => (await admin.applyDoc(applyCode)).json?.ApplyStatus !== 'allotment', 8_000);
  expect.soft((await admin.ip(ip)).allotted, `${ip} 被沒權限的帳號配出去了`).toBe(false);
  const r2 = await admin.ip(ip2);
  expect.soft(r2.allotted, `${ip2} 被沒權限的帳號回收了`).toBe(true);
  expect.soft(r2.firstipuserlink__username__username).toBe(ADMIN);
  expect.soft(r2.hostname).not.toBe('HACKED');
  expect.soft((await admin.applyDoc(applyCode)).json?.ApplyStatus).toBe('allotment');

  await admin.draw(applyCode);
  await admin.draw(revokeCode, PATH.回收申請);
  await admin.easyRevoke([ip2]);
  const seg = ((await admin.get(`${AM}network-segment/?page=1&size=200`, PATH.網段管理)).json?.results ?? []).find((x: any) => x.Network === '198.51.100.128');
  if (seg) await admin.call('DELETE', `${AM}network-segment/${seg.id}/`, undefined, PATH.網段管理);
});

// 讀取算「漏資料」：2xx 而且真的有資料。被擋（4xx）或回 200 但結果是空的都算沒漏
// （11-03 重置後：IP 狀態列表、agg-query 對沒權限的帳號回 200 空結果，其他回 403）
const leaked = (r: { status: number; json: any }) => {
  if (r.status >= 300) return false;
  const rows = Array.isArray(r.json) ? r.json : r.json?.results;
  return Array.isArray(rows) ? rows.length > 0 : true;
};

test('沒有權限的帳號讀流程資料：列表／單筆都讀不到資料', async ({ page }) => {
  const admin = await Api.as(page);
  const no = await Api.as(page, NOPERM);
  const code = (await admin.newApply(mark('權限-讀'))).json.ApplyCode;
  for (const [n, u, p] of [
    ['配發申請列表', `${AM}ip-apply/?page=1&size=5`, PATH.配發申請],
    ['配發申請單筆', `${AM}ip-apply/${code}/`, PATH.配發申請],
    ['回收列表', `${AM}ip-revoke/?page=1&size=5`, PATH.回收申請],
    ['變更列表', `${AM}ip-admin-swap/?page=1&size=5`, PATH.變更申請],
    ['網段列表', `${AM}network-segment/?page=1&size=5`, PATH.網段管理],
    ['IP 狀態列表', `${AM}network-ip-status/?page=1&size=5`, PATH.指派回收],
  ] as const) {
    const r = await no.get(u, p);
    expect.soft(leaked(r), `沒有權限的 ${NOPERM} 讀得到「${n}」：HTTP ${r.status} ${r.text.slice(0, 120)}`).toBe(false);
  }
  const agg = await no.post(`${AM}assets-inspect-data/agg-query/`, { search_source: 'network-ip-status', filter_syntax: '', sort: '', sort_by: 'asc', group_by: '', aggregation_syntax: '', aggregation_operate_columns: '' }, PATH.指派回收);
  expect.soft(leaked(agg), `沒有權限的 ${NOPERM} 用 agg-query 撈得到 IP：${agg.text.slice(0, 120)}`).toBe(false);
  await admin.draw(code);
});

test('有權限的員工（EMP）：用自己名義申請、動別人的單（記錄行為）', async ({ page }) => {
  const admin = await Api.as(page);
  const emp = await Api.as(page, EMP);
  const m = mark('員工申請');
  const r = await emp.newApply(m);
  expect(r.status, r.text).toBe(201);
  expect(r.json.ApplyName).toBe(EMP);
  const fake = await emp.post(`${AM}ip-apply/`, { details: [{ IP: true, Hostname: 'QA-HOST-FAKE', ApplyNotes: m }], ApplyName: ADMIN, ApplyReason: m + '-代他人', ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '' }, PATH.配發申請);
  observe(test.info(), `員工送 ApplyName=${ADMIN} 的申請`, fake, `存下來的申請人=${fake.json?.ApplyName}（是否允許代他人申請：待確認）`);
  const code = (await admin.newApply(mark('別人的單'))).json.ApplyCode;
  observe(test.info(), '員工抽 admin 的單', await emp.draw(code));
  observe(test.info(), '員工 DELETE admin 的單', await emp.call('DELETE', `${AM}ip-apply/${code}/`, undefined, PATH.配發申請));
  for (const c of [r.json.ApplyCode, fake.json?.ApplyCode, code]) if (c) await admin.draw(c);
});

test('沒帶 token：讀寫都要被擋（401 或 403）', async ({ page }) => {
  await Api.as(page);
  const r = await page.evaluate(async (u) => {
    const out: number[] = [];
    for (const [m, url] of [['GET', u + 'ip-apply/?page=1&size=1'], ['POST', u + 'ip-apply/'], ['POST', u + 'allocate/easy-allocate/']]) {
      out.push((await fetch(url, { method: m, headers: { 'content-type': 'application/json', 'X-QA-API-Test': '1' }, body: m === 'GET' ? undefined : '{}' })).status);
    }
    return out;
  }, AM);
  for (const s of r) expect.soft([401, 403]).toContain(s);
});
