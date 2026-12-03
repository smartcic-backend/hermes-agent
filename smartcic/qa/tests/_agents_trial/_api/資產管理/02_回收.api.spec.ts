// 流程：IP回收：申請 → 核可｜代號：F06｜頁面：IP回收申請、IP回收許可
// 流程：IP回收：退回、抽單｜代號：F07｜頁面：IP回收申請、IP回收許可
// 流程：IP回收：重新申請｜代號：F08｜頁面：IP回收申請
// 資產管理 › IP回收申請 → IP回收許可：後端 API 狀態機（正常流程）
// 規則來源：種子資料_資產管理.md 4a〔實測確認〕：申請中時 IP 仍是已配發；核可當下立刻變未配發。
//   狀態值：申請中＝apply、回收完成＝approve、已抽單＝draw、已退回＝cancel
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, mark, inTab, observe, expectNot500 } from './_lib';

async function allocated(api: Api) {
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip])).status).toBe(201);
  return ip;
}

test('F06 回收申請 → 核可：申請中 IP 仍已配發，核可後變未配發、單子到回收完成', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const c = await api.newRevoke([ip], mark('回收'));
  expect(c.status, c.text).toBe(201);
  const code = c.json.RevokeCode;
  expect(c.json.RevokeStatus).toBe('apply');
  expect((await api.ip(ip)).allotted).toBe(true);
  expect(await inTab(api, 'ip-revoke', 'RevokeStatus', 'apply', code, PATH.回收許可)).toBe(true);

  const ok = await api.approveRevoke(code);
  expect(ok.status, ok.text).toBeLessThan(300);
  expect((await api.revokeDoc(code)).json.RevokeStatus).toBe('approve');
  expect(await inTab(api, 'ip-revoke', 'RevokeStatus', 'approve', code, PATH.回收許可)).toBe(true);
  const row = await api.ip(ip);
  expect(row.allotted).toBe(false);
  expect(row.firstipuserlink__username__username ?? '').toBe('');
});

test('F07 回收申請 → 退回：單子到已退回、IP 維持已配發', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const code = (await api.newRevoke([ip], mark('回收退回'))).json.RevokeCode;
  const r = await api.cancel(code, 'QA-退回原因', PATH.回收許可);
  expect(r.status, r.text).toBeLessThan(300);
  const doc = (await api.revokeDoc(code)).json;
  expect(doc.RevokeStatus).toBe('cancel');
  expect(doc.CancelReason).toBe('QA-退回原因');
  expect((await api.ip(ip)).allotted).toBe(true);
  await api.easyRevoke([ip]);
});

test('F07 回收申請 → 抽單：到已抽單、IP 維持已配發、可以再送一次回收', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const code = (await api.newRevoke([ip], mark('回收抽單'))).json.RevokeCode;
  const r = await api.draw(code, PATH.回收申請);
  expect(r.status, r.text).toBeLessThan(300);
  expect((await api.revokeDoc(code)).json.RevokeStatus).toBe('draw');
  expect((await api.ip(ip)).allotted).toBe(true);
  // 抽單後這顆 IP 不再被「待審申請」鎖住
  const again = await api.newRevoke([ip], mark('回收再送'));
  expect(again.status, again.text).toBe(201);
  await api.draw(again.json.RevokeCode, PATH.回收申請);
  await api.easyRevoke([ip]);
});

test('回收申請 → 修改（PATCH／PUT）', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const m = mark('回收修改');
  const code = (await api.newRevoke([ip], m)).json.RevokeCode;
  const p = await api.call('PATCH', `${AM}ip-revoke/${code}/`, { RevokeReason: m + '-PATCH' }, PATH.回收申請);
  expectNot500(p, 'PATCH ip-revoke/:code 只改原因');
  if (p.status < 300) expect((await api.revokeDoc(code)).json.RevokeReason).toBe(m + '-PATCH');
  const full = (await api.revokeDoc(code)).json;
  const u = await api.call('PUT', `${AM}ip-revoke/${code}/`, { ...full, RevokeReason: m + '-PUT' }, PATH.回收申請);
  expectNot500(u, 'PUT ip-revoke/:code');
  if (u.status < 300) expect((await api.revokeDoc(code)).json.RevokeReason).toBe(m + '-PUT');
  await api.draw(code, PATH.回收申請);
  await api.easyRevoke([ip]);
});

test('N1 申請中的回收單不能用 API 刪除', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const code = (await api.newRevoke([ip], mark('回收刪除'))).json.RevokeCode;
  const d = await api.call('DELETE', `${AM}ip-revoke/${code}/`, undefined, PATH.回收申請);
  try {
    expect(d.status, `申請中的回收單被 API 刪掉了：${d.text}`).toBeGreaterThanOrEqual(400);
    expect((await api.revokeDoc(code)).json?.RevokeStatus).toBe('apply');
  } finally {
    if (d.status >= 300) await api.draw(code, PATH.回收申請);
    await api.easyRevoke([ip]);
  }
});

// 畫面「重新申請」11-03 抓到的請求：POST ip-revoke/，內容帶原單號 RevokeCode
for (const [from, how] of [['已抽單', 'draw'], ['已退回', 'cancel']] as const) {
  test(`F08 ${from}重新申請：新單號在申請中、原單留在${from}（使用者 11-03：屬正常）`, async ({ page }) => {
    const api = await Api.as(page);
    const ip = await allocated(api);
    const m = mark('回收重申');
    const code = (await api.newRevoke([ip], m)).json.RevokeCode;
    if (how === 'draw') await api.draw(code, PATH.回收申請);
    else await api.cancel(code, 'QA-退回', PATH.回收許可);
    const again = await api.post(`${AM}ip-revoke/`, { RevokeReason: m, ApplyBy: api.user, ApproveBy: '', RevokeIPs: [ip], RevokeCode: code, pre_revoke_mode: false }, PATH.回收申請);
    expect(again.status, again.text).toBe(201);
    try {
      expect(again.json.RevokeCode).not.toBe(code);
      expect(await inTab(api, 'ip-revoke', 'RevokeStatus', 'apply', again.json.RevokeCode, PATH.回收申請)).toBe(true);
      expect(await inTab(api, 'ip-revoke', 'RevokeStatus', how, code, PATH.回收申請), `原單應該留在${from}`).toBe(true);
    } finally {
      await api.draw(again.json.RevokeCode, PATH.回收申請);
      await api.easyRevoke([ip]);
    }
  });
}

test('同一顆 IP 已有待審回收單，不能再送第二張（10/16 實測訊息）', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const code = (await api.newRevoke([ip], mark('回收重複'))).json.RevokeCode;
  const dup = await api.newRevoke([ip], mark('回收重複2'));
  expect(dup.status).toBe(400);
  expect(dup.text).toContain(code);
  await api.draw(code, PATH.回收申請);
  await api.easyRevoke([ip]);
});
