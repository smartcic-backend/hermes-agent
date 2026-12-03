// 流程：資產負責人變更：申請 → 核可｜代號：F10｜頁面：資產負責人核可、資產負責人變更
// F10 資產管理 › 資產負責人變更：申請 → 核可（畫面版）。API 版在 _api/資產管理/03_變更.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F10。前置、清理用 API（_lib.ts 的 Api）；申請、核可用畫面點。
// 列上選新負責人用 pom/lib/選負責人.ts（產頁面物件 session 11-03 晚在 .89 實測）。
// 沒驗「新負責人在 個人IP資產查詢 看得到」：fixtures 會把畫面登入一律改寫成 admin，畫面版換不了人。
import { test, expect } from '@playwright/test';
import { Api, PATH, ADMIN, EMP, mark, inTab } from '../../_api/資產管理/_lib';
import { 資產負責人變更頁 } from '../../../../pom/pages/資產負責人變更頁';
import { 資產負責人核可頁 } from '../../../../pom/pages/資產負責人核可頁';
import { 搜負責人變更IP, 選新負責人 } from '../../../../pom/lib/選負責人';
import { 關收據, 收據開著 } from './_畫面共用';

test('F10 資產負責人變更：畫面申請 → 畫面核可，申請中一級維運不變，核可後換成新負責人、單子在變更完成', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  let code = '';
  try {
    // 1. 資產負責人變更 › 新增 → 申請說明 → 搜 IP → 新一級維運選 EMP → 送出申請
    const 申請 = new 資產負責人變更頁(page);
    await 申請.開啟();
    await 申請.按頁面按鈕('新增');
    await 申請.填視窗('新增資產一級維運變更表單', { 申請說明: mark('F10畫面') });
    await 搜負責人變更IP(page, ip);
    await 選新負責人(page, ip, '新一級維運', EMP);
    const sent = page.waitForResponse((r) => /\/ip-admin-swap\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 60_000 });
    await 申請.按視窗按鈕('新增資產一級維運變更表單', '送出申請');
    const res = await sent;
    const body = await res.json().catch(() => ({}));
    expect(res.status(), JSON.stringify(body)).toBe(201);
    code = body.SwapCode;
    test.info().annotations.push({ type: '單號', description: code });
    await 關收據(申請, '資產一級維運變更表單-<單號>');
    const d = (body.SwapDetail || []).find((x: any) => x.SwapTarget === ip);
    expect.soft(d?.SwapTo, '單子上的新一級維運').toBe(EMP);
    expect.soft(d?.SwapRole, '換的是一級').toBe('first');
    const mid = await api.ip(ip);
    expect.soft(mid.firstipuserlink__username__username, '申請中一級維運應該還是 admin').toBe(ADMIN);
    expect.soft(mid.locked_by, `申請中 IP 被 ${code} 鎖住`).toBe(code);

    // 2. 資產負責人核可 › 變更申請 → 審核 → 確認核可 → 提醒：核可說明 → 核可
    const 核可 = new 資產負責人核可頁(page);
    await 核可.開啟();
    await 核可.篩選文字('申請序號', code);
    await 核可.列操作(code, '審核');
    await 核可.按視窗按鈕('資產一級維運變更申請', '確認核可');
    await 核可.填視窗('提醒｜確認核可', { 核可說明: mark('F10畫面核可') });
    const done = page.waitForResponse((r) => /admin-swap-ips\//.test(r.url()) && r.request().method() === 'POST', { timeout: 60_000 });
    await 核可.按視窗按鈕('提醒｜確認核可', '核可');
    expect((await done).status(), '核可送出失敗').toBeLessThan(300);

    // 檢查
    await expect.poll(async () => (await api.ip(ip)).firstipuserlink__username__username, { timeout: 30_000, message: '核可後一級維運要換成新負責人' }).toBe(EMP);
    expect.soft((await api.ip(ip)).locked, '核可後 IP 解鎖').toBe(false);
    expect.soft(await inTab(api, 'ip-admin-swap', 'SwapStatus', 'approve', code, PATH.變更申請), `${code} 應該在變更完成`).toBe(true);

    // 畫面：資產負責人核可 › 變更完成 看得到這張單（核可後會跳收據，先關）
    // 核可頁的頁面物件沒記到這個收據的「關閉」，同一個對話框用 資產負責人變更頁 記到的
    if (await 收據開著(核可, '資產一級維運變更表單-<單號>')) await 關收據(申請, '資產一級維運變更表單-<單號>');
    await 核可.開啟();
    await 核可.切換分頁('變更完成');
    await 核可.篩選文字('申請序號', code);
    expect.soft((await 核可.讀取資料列()).some((r) => r.includes(code)), `資產負責人核可 › 變更完成 找不到 ${code}`).toBe(true);
  } finally {
    if (code) await api.draw(code, PATH.變更申請).catch(() => {});
    await api.easyRevoke([ip]).catch(() => {});
  }
});
