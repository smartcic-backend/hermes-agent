// 流程：IP回收：申請 → 核可｜代號：F06｜頁面：IP回收申請、IP回收許可
// F06 資產管理 › IP回收：申請 → 核可（畫面版）。API 版在 _api/資產管理/02_回收.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F06。前置、清理用 API（_lib.ts 的 Api）；申請、核可用畫面點。
// 選回收 IP（div.checkbox 方塊）用 pom/lib/回收IP.ts（產頁面物件 session 11-03 晚在 .89 實測）。
import { test, expect } from '@playwright/test';
import { Api, PATH, ADMIN, mark, inTab } from '../../_api/資產管理/_lib';
import { IP回收申請頁 } from '../../../../pom/pages/IP回收申請頁';
import { IP回收許可頁 } from '../../../../pom/pages/IP回收許可頁';
import { 選回收IP } from '../../../../pom/lib/回收IP';
import { 關收據 } from './_畫面共用';

test('F06 IP回收：畫面申請 → 畫面核可，申請中 IP 仍已配發，核可後未配發、一級維運清空、單子在回收完成', async ({ page }) => {
  test.setTimeout(300_000);
  // 〔11-26〕送出前前端會先打 POST icmp/ping/。這支若在「等 ip-revoke POST 逾時」失敗、HAR 裡 ping 回 400「Response is None」，
  // 是 .89 資源被掃描排程吃光（使用者 11-26：掃描間隔設太短），不是缺陷，也不是腳本壞：先查掃描排程。
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  let code = '';
  try {
    // 1. IP回收申請 › 新增 → 申請說明 → 選這顆 IP → 確認送出
    const 申請 = new IP回收申請頁(page);
    await 申請.開啟();
    await 申請.按頁面按鈕('新增');
    await 申請.填視窗('新增IP回收表單', { 申請說明: mark('F06畫面') });
    await 選回收IP(page, [ip]);
    const sent = page.waitForResponse((r) => /\/ip-revoke\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 60_000 });
    await 申請.按視窗按鈕('新增IP回收表單', '確認送出');
    const res = await sent;
    const body = await res.json().catch(() => ({}));
    expect(res.status(), JSON.stringify(body)).toBe(201);
    code = body.RevokeCode;
    test.info().annotations.push({ type: '單號', description: code });
    await 關收據(申請, 'IP回收申請-<單號>');
    expect.soft(body.RevokeIPs, '單子上的回收 IP').toEqual([ip]);
    const mid = await api.ip(ip);
    expect.soft(mid.allotted, '申請中 IP 應該仍已配發').toBe(true);
    expect.soft(mid.locked_by, `申請中 IP 被 ${code} 鎖住`).toBe(code);

    // 2. IP回收許可 › 回收申請 → 審核 → 確認回收 → 提醒：核可說明 → 核可
    const 許可 = new IP回收許可頁(page);
    await 許可.開啟();
    await 許可.篩選文字('申請序號', code);
    await 許可.列操作(code, '審核');
    await 許可.按視窗按鈕('回收IP申請', '確認回收');
    await 許可.填視窗('提醒｜確認回收', { 核可說明: mark('F06畫面核可') });
    const done = page.waitForResponse((r) => /revoke-ips\//.test(r.url()) && r.request().method() === 'POST', { timeout: 60_000 });
    await 許可.按視窗按鈕('提醒｜確認回收', '核可');
    expect((await done).status(), '核可送出失敗').toBeLessThan(300);

    // 檢查
    const row = await api.waitAllotted(ip, false, 60_000);
    expect.soft(row.firstipuserlink__username__username ?? '', '核可後一級維運要清空').toBe('');
    expect.soft(row.locked, '核可後 IP 解鎖').toBe(false);
    expect.soft(await inTab(api, 'ip-revoke', 'RevokeStatus', 'approve', code, PATH.回收申請), `${code} 應該在回收完成`).toBe(true);

    // 畫面：IP回收許可 › 回收完成 看得到這張單
    await 許可.開啟();
    await 許可.切換分頁('回收完成');
    await 許可.篩選文字('申請序號', code);
    expect.soft((await 許可.讀取資料列()).some((r) => r.includes(code)), `IP回收許可 › 回收完成 找不到 ${code}`).toBe(true);
  } finally {
    if (code) await api.draw(code, PATH.回收申請).catch(() => {});
    await api.easyRevoke([ip]).catch(() => {});
  }
});
