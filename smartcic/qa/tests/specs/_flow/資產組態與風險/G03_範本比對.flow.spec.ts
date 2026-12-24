// 流程：範本 → 比對查詢｜代號：G03｜頁面：資產組態範本管理
// G03 資產組態與風險 › 範本 → 比對查詢（畫面版）。API 版在 _api/資產組態與風險/03_範本比對.api.spec.ts。
// 規格：系統知識/業務流程/資產組態與風險.md G03。
// 步驟：資產組態範本管理 › 該筆的「範本比對結果」→ 跳到 資產組態比對查詢，範本篩選＝這個範本。
// 　　　再測：範本暫停 → 狀態變暫停。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建範本, 讀範本, 清範本, markG } from '../../_api/資產組態與風險/_lib';
import { 資產組態範本管理頁 } from '../../../../pom/pages/資產組態範本管理頁';

test('G03 範本比對：點「範本比對結果」跳至比對查詢並帶範本；切換開關暫停範本', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const name = markG('G03');
  const id = await 建範本(api, name, true);

  try {
    const p = new 資產組態範本管理頁(page);
    await p.開啟();

    const row = page.locator('.el-table__body-wrapper tbody tr:visible').filter({ hasText: name });
    await expect(row, '列表中可看到建立的範本').toBeVisible({ timeout: 15_000 });

    // 1. 範本暫停 ↔ 啟動（透過列上的 switch）
    const sw = row.locator('.el-switch');
    await expect(sw, '初始狀態開關為 checked').toHaveClass(/is-checked/);

    const patchPause = page.waitForResponse((r) => r.url().includes(`/twgcb_query_template/${id}/`) && r.request().method() === 'PATCH');
    await sw.click();
    expect((await patchPause).status()).toBe(200);
    await expect(sw, '點擊後狀態開關變為未 checked').not.toHaveClass(/is-checked/);
    await expect.poll(async () => (await 讀範本(api, id)).is_active, { message: '後端 is_active 變 false' }).toBe(false);

    // 啟動回來
    const patchActive = page.waitForResponse((r) => r.url().includes(`/twgcb_query_template/${id}/`) && r.request().method() === 'PATCH');
    await sw.click();
    expect((await patchActive).status()).toBe(200);
    await expect(sw, '再次點擊後開關恢復 checked').toHaveClass(/is-checked/);
    await expect.poll(async () => (await 讀範本(api, id)).is_active, { message: '後端 is_active 變 true' }).toBe(true);

    // 2. 點擊「範本比對結果」（列操作第一個圓形按鈕）
    const resultBtn = row.locator('.btn-wrap button').first();
    await resultBtn.click();

    // 檢查跳轉到比對查詢頁面 (/compareCheck)
    await expect(page).toHaveURL(/.*compareCheck.*/, { timeout: 15_000 });
    await page.waitForLoadState('networkidle');

    // 檢查畫面或標籤/下拉帶有該範本名稱
    // 篩選標籤在列表 API 回來後才畫，不能只讀一次（12-24）
    await expect.poll(async () => (await page.content()).includes(name), { timeout: 30_000, message: '比對查詢頁應帶有該範本名稱' }).toBe(true);
  } finally {
    await 清範本(api, [id]);
  }
});
