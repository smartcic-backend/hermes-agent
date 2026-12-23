// 流程：資產負責人變更：批次修改｜代號：F13｜頁面：資產負責人變更
// F13 資產管理 › 資產負責人變更：批次修改（畫面版）。API 版在 _api/資產管理/11_補齊.api.spec.ts F13。
// 規格：系統知識/業務流程/資產管理.md F13。前置、清理用 API；申請、核可用畫面點。
// 畫面（11-05 唯讀 probe）：新增視窗每列左邊有勾選框；勾了之後「新一級維運」表頭多一個可搜尋的下拉「變更己勾選」，
//   選人＝把勾到的列全部填成那個人。IP 搜尋是完整比對、一次只出 1 顆，所以 3 顆用唯一 Hostname 一起篩出來。
import { test, expect } from '@playwright/test';
import { Api, PATH, ADMIN, EMP, mark, inTab } from '../../_api/資產管理/_lib';
import { 資產負責人變更頁 } from '../../../../pom/pages/資產負責人變更頁';
import { 資產負責人核可頁 } from '../../../../pom/pages/資產負責人核可頁';
import { 關收據, 收據開著 } from './_畫面共用';
import { 名稱, 名稱樣式 } from '../../../../pom/lib/同名';

const 表單 = '新增資產一級維運變更表單';

test('F13 資產負責人變更 批次修改：畫面勾 3 顆、表頭「變更己勾選」一次換人 → 核可後 3 顆都換', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const ips = await api.freeIps(3);
  const host = mark('F13') + '-';
  expect((await api.allocate(ips, ADMIN, mark('F13指派'), host)).status).toBe(201);
  let code = '';
  try {
    // 1. 資產負責人變更 › 新增 → 申請說明 → 用 Hostname 篩出 3 顆
    const 申請 = new 資產負責人變更頁(page);
    await 申請.開啟();
    await 申請.按頁面按鈕('新增');
    await 申請.填視窗(表單, { 申請說明: mark('F13畫面') });
    const box = page.getByText(new RegExp(`^\\s*${名稱樣式(表單)}\\s*$`)).filter({ visible: true }).last()
      .locator('xpath=ancestor::*[.//button[normalize-space()="送出申請"]][1]');
    const hn = box.getByPlaceholder('搜尋Hostname');
    await hn.fill(host);
    await hn.press('Enter');
    for (const ip of ips) await box.getByText(ip, { exact: true }).waitFor({ timeout: 30_000 });
    await expect(box.locator('tbody tr').filter({ visible: true }).filter({ hasText: host }), '篩出來應該剛好 3 顆').toHaveCount(3);

    // 2. 表頭勾全選（這頁只有這 3 顆）→ 新一級維運表頭「變更己勾選」選 EMP
    await box.locator('thead th.select .el-checkbox').first().click();
    const th = box.locator('th').filter({ hasText: 名稱('新一級維運') }).first();
    await th.locator('.el-select').click();
    await th.locator('input').fill(EMP);
    await page.locator('.el-select-dropdown__item').filter({ visible: true }).filter({ hasText: EMP }).first().click();

    // 3.「只顯示己變更」→ 還是那 3 顆
    await box.locator('label.el-checkbox').filter({ hasText: '只顯示己變更' }).click();
    for (const ip of ips) await expect(box.getByText(ip, { exact: true }), `只顯示己變更 看不到 ${ip}`).toBeVisible();
    await expect(box.locator('tbody tr').filter({ visible: true }).filter({ hasText: host })).toHaveCount(3);

    // 4. 送出申請
    const sent = page.waitForResponse((r) => /\/ip-admin-swap\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 60_000 });
    await 申請.按視窗按鈕(表單, '送出申請');
    const res = await sent;
    const body = await res.json().catch(() => ({}));
    expect(res.status(), JSON.stringify(body)).toBe(201);
    code = body.SwapCode;
    test.info().annotations.push({ type: '單號', description: code });
    await 關收據(申請, '資產一級維運變更表單-<單號>');
    const detail = body.SwapDetail || [];
    expect.soft(detail.map((d: any) => d.SwapTarget).sort(), '單子上應該是這 3 顆').toEqual([...ips].sort());
    expect.soft(detail.every((d: any) => d.SwapTo === EMP && d.SwapRole === 'first'), '3 顆都換一級維運成 EMP').toBe(true);
    for (const ip of ips) expect.soft((await api.ip(ip)).firstipuserlink__username__username, `申請中 ${ip} 一級維運應該還是 admin`).toBe(ADMIN);

    // 5. 資產負責人核可 › 變更申請 → 審核 → 確認核可 → 核可
    const 核可 = new 資產負責人核可頁(page);
    await 核可.開啟();
    await 核可.篩選文字('申請序號', code);
    await 核可.列操作(code, '審核');
    await 核可.按視窗按鈕('資產一級維運變更申請', '確認核可');
    await 核可.填視窗('提醒｜確認核可', { 核可說明: mark('F13畫面核可') });
    const done = page.waitForResponse((r) => /admin-swap-ips\//.test(r.url()) && r.request().method() === 'POST', { timeout: 60_000 });
    await 核可.按視窗按鈕('提醒｜確認核可', '核可');
    expect((await done).status(), '核可送出失敗').toBeLessThan(300);
    if (await 收據開著(核可, '資產一級維運變更表單-<單號>')) await 關收據(申請, '資產一級維運變更表單-<單號>');

    // 檢查：3 顆都換人、單子在變更完成
    for (const ip of ips) {
      await expect.poll(async () => (await api.ip(ip)).firstipuserlink__username__username, { timeout: 30_000, message: `核可後 ${ip} 一級維運要換成 EMP` }).toBe(EMP);
    }
    expect.soft(await inTab(api, 'ip-admin-swap', 'SwapStatus', 'approve', code, PATH.變更申請), `${code} 應該在變更完成`).toBe(true);
  } finally {
    if (code) await api.draw(code, PATH.變更申請).catch(() => {});
    await api.easyRevoke(ips).catch(() => {});
  }
});
