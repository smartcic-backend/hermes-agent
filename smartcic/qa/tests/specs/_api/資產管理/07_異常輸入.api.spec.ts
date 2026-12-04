// 資產管理 › 業務流程寫入 API：異常輸入
// 斷言只用兩條共識規則：
//   1. 輸入不對要回 4xx，不能 500（500＝後端沒驗證；.89 還會吐 Django 除錯頁）
//   2. 被拒絕的操作不能改到資料（單子狀態、IP 狀態維持原樣）
// 「業務上該不該允許」沒寫在業務規則的（例如回收未配發的 IP），只記錄行為給人判斷。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, OTHER, mark, observe, expectNot500, settle } from './_lib';

const WRITES: [string, string, string][] = [
  ['POST', 'ip-apply/', PATH.配發申請],
  ['POST', 'ip-revoke/', PATH.回收申請],
  ['POST', 'ip-admin-swap/', PATH.變更申請],
  ['POST', 'network-ip-status-update/allocate-ips/', PATH.配發許可],
  ['POST', 'network-ip-status-update/revoke-ips/', PATH.回收許可],
  ['POST', 'network-ip-status-update/admin-swap-ips/', PATH.變更核可],
  ['POST', 'apply-update/cancel-apply/', PATH.配發許可],
  ['POST', 'apply-update/draw-apply/', PATH.配發申請],
  ['POST', 'allocate/easy-allocate/', PATH.指派回收],
  ['POST', 'revoke/easy-revoke/', PATH.指派回收],
  ['POST', 'admin-swap/easy-admin-swap/', PATH.指派回收],
  ['POST', 'network-ip-status-update/clear-used/', PATH.指派回收],
  ['POST', 'apply-details/bulk-update/', PATH.批次變更],
  ['PUT', 'network-ip-status-update/by-application/', PATH.明細變更],
  ['POST', 'network-segment-build/run/', PATH.網段管理],
  ['POST', 'confirm-check-record/batch-check/', PATH.盤點確認],
  ['POST', 'confirm-check-record/can-not-check-reason/', PATH.盤點確認],
  ['POST', 'check-confirm-notify/set_setting/', PATH.盤點建立],
];

test('每支寫入 API 送空內容：要 4xx、不能 500', async ({ page }) => {
  test.fail(true, '已知缺陷（Notion「資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁」）：送 {} 回 500。斷言寫正確行為，缺陷還在＝這支綠；修好會變紅→拿掉這行（架構 §9、D22）');
  const api = await Api.as(page);
  for (const [m, u, p] of WRITES) expectNot500(await api.call(m, AM + u, {}, p), `${m} ${u} 送 {}`);
  expectNot500(await api.post('/assetsmanagerapi/celery/asset-confirm-request/', {}, PATH.盤點建立), 'POST asset-confirm-request 送 {}');
});

test('每支寫入 API 送錯型別（陣列／字串亂放）：要 4xx、不能 500', async ({ page }) => {
  test.fail(true, '已知缺陷（Notion「資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁」）：送 [] 或錯型別回 500。斷言寫正確行為，缺陷還在＝這支綠；修好會變紅→拿掉這行（架構 §9、D22）');
  const api = await Api.as(page);
  for (const [m, u, p] of WRITES) {
    expectNot500(await api.call(m, AM + u, [], p), `${m} ${u} 送 []`);
    expectNot500(await api.call(m, AM + u, { ips: 'x', code: 123, detail: 'x', SwapDetail: 'x', details: 'x', RevokeIPs: 'x' }, p), `${m} ${u} 送錯型別`);
  }
});

test('統計／匯出 API 少帶參數：要 4xx、不能 500', async ({ page }) => {
  const api = await Api.as(page);
  expectNot500(await api.get('/assetsmanagerapi/dep-stats/confirm/', PATH.盤點統計), 'GET dep-stats/confirm 沒帶參數');
  expectNot500(await api.get('/assetsmanagerapi/dep-stats/confirm-export/', PATH.盤點統計), 'GET dep-stats/confirm-export 沒帶參數');
  expectNot500(await api.get('/assetsmanagerapi/dep-stats/confirm/?request=999999999&dep=0', PATH.盤點統計), 'GET dep-stats/confirm 不存在的盤點');
});

test('不存在的單號：核可、退回、抽單、查詢都要 4xx', async ({ page }) => {
  const api = await Api.as(page);
  const fake = 'A20991231-99999';
  expect((await api.applyDoc(fake)).status).toBe(404);
  for (const r of [
    await api.cancel(fake),
    await api.draw(fake),
    await api.approveSwap('S20991231-99999'),
    await api.post(`${AM}network-ip-status-update/revoke-ips/`, { RevokeCode: 'R20991231-99999', RevokeIPs: [], approve_reason: 'x' }, PATH.回收許可),
  ]) {
    expectNot500(r, '不存在的單號');
    expect.soft(r.status, r.text).toBeGreaterThanOrEqual(400);
  }
});

test('不存在／格式錯的 IP：指派、回收、變更都要 4xx 且不建資料', async ({ page }) => {
  const api = await Api.as(page);
  // 198.18.255.254：RFC 2544 保留網段，種子和其他測試都不會建，保證「系統裡沒有這顆」
  for (const ip of ['198.18.255.254', '999.1.1.1', 'abc']) {
    const a = await api.allocate([ip]);
    expectNot500(a, `easy-allocate ${ip}`);
    expect.soft(a.status, a.text).toBeGreaterThanOrEqual(400);
    const r = await api.newRevoke([ip], mark('壞IP'));
    expectNot500(r, `ip-revoke ${ip}`);
    expect.soft(r.status, `ip-revoke 收了不存在的 IP ${ip}：${r.text}`).toBeGreaterThanOrEqual(400);
    if (r.status < 300) await api.cancel(r.json.RevokeCode, 'QA-清理', PATH.回收許可);
  }
});

test('狀態不對的操作：已核可的單再退回／再核可、已退回的單再核可，都要擋且不改資料', async ({ page }) => {
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  await api.allocate([ip], ADMIN);
  const code = (await api.newRevoke([ip], mark('狀態錯'))).json.RevokeCode;
  expect((await api.approveRevoke(code)).status).toBeLessThan(300);
  expect((await api.ip(ip)).allotted).toBe(false);

  const c = await api.cancel(code, 'QA-已核可再退回', PATH.回收許可);
  expectNot500(c, '已核可的回收單再退回');
  expect.soft(c.status, `已核可的單還能退回：${c.text}`).toBeGreaterThanOrEqual(400);
  expect.soft((await api.revokeDoc(code)).json.RevokeStatus).toBe('approve');

  const a2 = await api.approveRevoke(code);
  expectNot500(a2, '已核可的回收單再核可一次');
  observe(test.info(), '已核可的回收單再核可一次', a2);

  // 已退回的單再核可
  const [ip2] = await api.freeIps(1);
  await api.allocate([ip2], ADMIN);
  const code2 = (await api.newRevoke([ip2], mark('退回後核可'))).json.RevokeCode;
  await api.cancel(code2, 'QA-退回', PATH.回收許可);
  const a3 = await api.approveRevoke(code2);
  expectNot500(a3, '已退回的回收單再核可');
  expect.soft(a3.status, `已退回的單還能核可：${a3.text}`).toBeGreaterThanOrEqual(400);
  expect.soft((await api.ip(ip2)).allotted, '已退回的回收單被核可後 IP 被回收了').toBe(true);
  await api.easyRevoke([ip2]);
});

test('已配發的 IP 再配發一次：要擋', async ({ page }) => {
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  await api.allocate([ip], ADMIN);
  const again = await api.allocate([ip], OTHER);
  expectNot500(again, '已配發的 IP 再指派');
  expect.soft(again.status, `已配發的 IP 又被指派：${again.text}`).toBeGreaterThanOrEqual(400);
  expect((await api.ip(ip)).firstipuserlink__username__username).toBe(ADMIN);

  // 配發核可：申請單指定一顆「已配發」的 IP
  const code = (await api.newApply(mark('配發撞IP'))).json.ApplyCode;
  const ap = await api.approveApply(code, ip);
  expectNot500(ap, '配發核可指定已配發的 IP');
  // 配發核可是背景執行，看結果不看狀態碼：IP 的申請單號、負責人不能被換掉；單子不能「已配發」卻沒拿到 IP
  await settle(async () => (await api.applyDoc(code)).json.ApplyStatus !== 'allotment');
  const row = await api.ip(ip);
  const doc = (await api.applyDoc(code)).json;
  observe(test.info(), '配發核可指定已配發的 IP', ap, `單子=${doc.ApplyStatus} IP 申請單=${row.ip_apply_code}`);
  expect.soft(row.ip_apply_code, `已配發的 IP 被新單 ${code} 搶走`).not.toBe(code);
  expect.soft(row.firstipuserlink__username__username).toBe(ADMIN);
  expect.soft(doc.ApplyStatus, `單子 ${code} 標成已配發，但 ${ip} 其實屬於別張單（背景配發靜默失敗）`).not.toBe('approve');
  await api.draw(code);
  await api.easyRevoke([ip]);
});

test('回收「未配發」的 IP：記錄行為（10/16 發現：後端收單，且之後這顆 IP 被鎖住不能指派）', async ({ page }) => {
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const r = await api.newRevoke([ip], mark('回收未配發'));
  observe(test.info(), 'ip-revoke 未配發的 IP', r, '業務規則沒寫該不該擋；負責人變更遇到同情況會擋「與系統資料不符合」');
  if (r.status < 300) {
    const a = await api.allocate([ip]);
    observe(test.info(), '有一張「回收未配發」的待審單時指派這顆 IP', a);
    await api.cancel(r.json.RevokeCode, 'QA-清理', PATH.回收許可);
  }
});

test('負責人變更換給不存在的帳號：要擋', async ({ page }) => {
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  await api.allocate([ip], ADMIN);
  const r = await api.newSwap(ip, ADMIN, 'qa_no_such_user_x', mark('變更給不存在'));
  expectNot500(r, '變更給不存在的帳號');
  expect.soft(r.status, `變更給不存在的帳號被接受：${r.text}`).toBeGreaterThanOrEqual(400);
  if (r.status < 300) await api.draw(r.json.SwapCode, PATH.變更申請);
  await api.easyRevoke([ip]);
});

test('配發核可不帶遮罩／閘道：不能「單子已配發、IP 卻沒配出去」（10/16 發現）', async ({ page }) => {
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const code = (await api.newApply(mark('配發缺欄位'))).json.ApplyCode;
  const r = await api.approveApply(code, ip, 'QA-缺遮罩閘道', false);
  expectNot500(r, '配發核可不帶 Mask/Gateway');
  // 給背景工作時間
  await settle(async () => (await api.applyDoc(code)).json.ApplyStatus !== 'allotment', 30_000);
  // 單子已配發後，IP 狀態可能晚一點才寫進去：等到兩邊一致（或 15 秒到）再判
  await settle(async () => (await api.applyDoc(code)).json.ApplyStatus !== 'approve' || (await api.ip(ip)).allotted);
  const doc = (await api.applyDoc(code)).json;
  const row = await api.ip(ip);
  observe(test.info(), '配發核可不帶 Mask/Gateway', r, `單子=${doc.ApplyStatus} IP allotted=${row.allotted}`);
  expect.soft(doc.ApplyStatus === 'approve' && !row.allotted, `單子 ${code} 已配發 ${ip}，但 IP 沒有配發（背景工作靜默失敗）`).toBe(false);
  if (row.allotted) await api.easyRevoke([ip]);
});
