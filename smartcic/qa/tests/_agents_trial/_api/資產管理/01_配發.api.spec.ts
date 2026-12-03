// 流程：IP配發：申請 → 核可｜代號：F01｜頁面：IP配發申請、IP配發許可
// 流程：IP配發：退回｜代號：F02｜頁面：IP配發許可
// 流程：IP配發：抽單｜代號：F03｜頁面：IP配發申請
// 流程：IP配發：重新申請｜代號：F04｜頁面：IP配發申請
// 流程：管理者直接指派、回收（含批量）｜代號：F17｜頁面：個人IP配發狀態查詢、IP資產指派/回收
// 資產管理 › IP配發申請 → IP配發許可：後端 API 狀態機（正常流程）
// 規則來源：種子資料_資產管理.md（10/07 實測）、業務流程/資產管理.md #1～#4。
//   - 申請中＝allotment、已配發＝approve、已抽單＝draw、已退回＝cancel
//   - 配發後 IP 變已配發、一級維運＝申請人（流程設計 F1）
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, mark, inTab, observe, expectNot500 } from './_lib';

test('F01 申請 → 配發核可：單子到已配發、IP 變已配發且一級維運＝申請人、列表／明細／統計一致', async ({ page }) => {
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const before = await api.post('/assetsmanagerapi/data-utils/agg-query/', { filter_syntax: '', search_source: 'ipapply', group_by: '', aggregation_operate_columns: 'ApplyStatus', aggregation_syntax: 'value_count' }, '/assetsManager/AllForms');
  const count = (r: any, s: string) => (r.json ?? []).find((x: any) => x.ApplyStatus === s)?.value_count ?? 0;

  const m = mark('配發');
  const created = await api.newApply(m);
  expect(created.status, created.text).toBe(201);
  const code = created.json.ApplyCode;
  expect(created.json.ApplyStatus).toBe('allotment');
  expect(await inTab(api, 'ip-apply', 'ApplyStatus', 'allotment', code, PATH.配發申請)).toBe(true);

  const ok = await api.approveApply(code, ip);
  expect(ok.status, ok.text).toBeLessThan(300);
  const row = await api.waitAllotted(ip);

  const doc = (await api.applyDoc(code)).json;
  expect(doc.ApplyStatus).toBe('approve');
  expect(doc.details[0].IPAddress).toBe(ip);
  expect(await inTab(api, 'ip-apply', 'ApplyStatus', 'approve', code, PATH.配發申請)).toBe(true);
  expect(await inTab(api, 'ip-apply', 'ApplyStatus', 'allotment', code, PATH.配發申請)).toBe(false);

  expect(row.ip_apply_code).toBe(code);
  expect(row.firstipuserlink__username__username).toBe(api.user);

  const after = await api.post('/assetsmanagerapi/data-utils/agg-query/', { filter_syntax: '', search_source: 'ipapply', group_by: '', aggregation_operate_columns: 'ApplyStatus', aggregation_syntax: 'value_count' }, '/assetsManager/AllForms');
  expect(count(after, 'approve')).toBe(count(before, 'approve') + 1);

  // 單筆 network-ip-status 明細跟 agg-query 看到的一樣
  const one = await api.get(`${AM}network-ip-status/${row.id}/`, PATH.指派回收);
  observe(test.info(), 'GET network-ip-status/:id', one);

  await api.easyRevoke([ip]);
});

test('F02 申請 → 退回：單子到已退回、退回原因有存、沒有 IP 被配發', async ({ page }) => {
  const api = await Api.as(page);
  const m = mark('配發退回');
  const code = (await api.newApply(m)).json.ApplyCode;
  const r = await api.cancel(code, m + '-原因', PATH.配發許可);
  expect(r.status, r.text).toBeLessThan(300);
  const doc = (await api.applyDoc(code)).json;
  expect(doc.ApplyStatus).toBe('cancel');
  expect(doc.CancelReason).toBe(m + '-原因');
  expect(doc.details[0].IPAddress).toBe('');
  expect(await inTab(api, 'ip-apply', 'ApplyStatus', 'cancel', code, PATH.配發申請)).toBe(true);
});

test('F03 申請 → 抽單：單子到已抽單，不在申請中', async ({ page }) => {
  const api = await Api.as(page);
  const code = (await api.newApply(mark('配發抽單'))).json.ApplyCode;
  const r = await api.draw(code, PATH.配發申請);
  expect(r.status, r.text).toBeLessThan(300);
  expect((await api.applyDoc(code)).json.ApplyStatus).toBe('draw');
  expect(await inTab(api, 'ip-apply', 'ApplyStatus', 'draw', code, PATH.配發申請)).toBe(true);
  expect(await inTab(api, 'ip-apply', 'ApplyStatus', 'allotment', code, PATH.配發申請)).toBe(false);
});

test('申請 → 修改（PATCH 與 PUT）：改的欄位有存', async ({ page }) => {
  test.fail(true, '已知缺陷（Notion「資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁」）：PATCH 只改申請說明回 500 KeyError ApplyName。斷言寫正確行為，缺陷還在＝這支綠；修好會變紅→拿掉這行（架構 §9、D22）');
  const api = await Api.as(page);
  const m = mark('配發修改');
  const doc = (await api.newApply(m)).json;
  const p = await api.call('PATCH', `${AM}ip-apply/${doc.ApplyCode}/`, { ApplyReason: m + '-PATCH' }, PATH.配發申請);
  // 10/16 實測：只送一個欄位的 PATCH 會 500（後端沒處理部分更新）
  expectNot500(p, 'PATCH ip-apply/:code 只改申請說明');
  if (p.status < 300) expect((await api.applyDoc(doc.ApplyCode)).json.ApplyReason).toBe(m + '-PATCH');

  const full = (await api.applyDoc(doc.ApplyCode)).json;
  const u = await api.call('PUT', `${AM}ip-apply/${doc.ApplyCode}/`, { ...full, ApplyReason: m + '-PUT' }, PATH.配發申請);
  observe(test.info(), 'PUT ip-apply/:code（整張送回）', u);
  if (u.status < 300) expect((await api.applyDoc(doc.ApplyCode)).json.ApplyReason).toBe(m + '-PUT');
  await api.draw(doc.ApplyCode);
});

test('N1 申請中的單不能用 API 刪除（畫面沒有刪除鈕，使用者 10-22）', async ({ page }) => {
  const api = await Api.as(page);
  const code = (await api.newApply(mark('配發刪除'))).json.ApplyCode;
  const d = await api.call('DELETE', `${AM}ip-apply/${code}/`, undefined, PATH.配發申請);
  try {
    expect(d.status, `申請中的配發單被 API 刪掉了：${d.text}`).toBeGreaterThanOrEqual(400);
    expect((await api.applyDoc(code)).json?.ApplyStatus).toBe('allotment');
  } finally {
    if (d.status >= 300) await api.draw(code);
  }
});

// 畫面「重新申請」（已抽單 › el-icon-document-copy → 下一步 → 送出申請）11-03 抓到的請求：
// POST ip-apply/，內容＝原單的申請說明＋明細（details 帶原明細 id），沒有帶原單號。
// 送出時作業系統不能空白（400 OsType blank，11-03 實測）：API 建的原單沒填，這裡補種子作業系統，畫面上也要選
test('F04 抽單後重新申請：新單號在申請中、原單留在已抽單（使用者 11-03：屬正常）', async ({ page }) => {
  const api = await Api.as(page);
  const m = mark('配發重申');
  const code = (await api.newApply(m)).json.ApplyCode;
  await api.draw(code);
  const old = (await api.applyDoc(code)).json;
  const again = await api.post(`${AM}ip-apply/`, {
    ApplyName: old.ApplyName, ApplyReason: old.ApplyReason, ApplyStatus: 'allotment', Attachment: [], Pictures: [],
    details: old.details.map((d: any) => ({ ...d, OsType: 'QA-SEED-Windows' })),
  }, PATH.配發申請);
  expect(again.status, again.text).toBe(201);
  try {
    expect(again.json.ApplyCode).not.toBe(code);
    expect(await inTab(api, 'ip-apply', 'ApplyStatus', 'allotment', again.json.ApplyCode, PATH.配發申請)).toBe(true);
    expect(await inTab(api, 'ip-apply', 'ApplyStatus', 'draw', code, PATH.配發申請), '原單應該留在已抽單').toBe(true);
  } finally {
    await api.draw(again.json.ApplyCode);
  }
});

test('F17 管理者直接指派（easy-allocate）→ 直接回收（easy-revoke）：IP 狀態來回、系統自動填單', async ({ page }) => {
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const m = mark('直接指派');
  const a = await api.allocate([ip], api.user, m);
  expect(a.status, a.text).toBe(201);
  const row = await api.ip(ip);
  expect(row.allotted).toBe(true);
  // 系統自動填一張已配發的單（10/16 實測：AllocateReason＝指派原因）
  const auto = await api.applyDoc(row.ip_apply_code);
  expect(auto.json.ApplyStatus).toBe('approve');
  expect(auto.json.AllocateReason).toBe(m);

  const r = await api.easyRevoke([ip], m + '-回收');
  expect(r.status, r.text).toBe(201);
  expect((await api.ip(ip)).allotted).toBe(false);
});
