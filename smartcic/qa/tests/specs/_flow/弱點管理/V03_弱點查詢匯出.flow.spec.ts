// 流程：弱點查詢：匯出＝目前搜尋條件｜代號：V03｜頁面：弱點查詢
// V03 弱點管理 › 弱點查詢：匯出＝目前搜尋條件（畫面版）。API 版在 _api/弱點管理/03_弱點查詢匯出.api.spec.ts。
// 頁面：弱點管理 › 弱點查詢 (/vms/#/weaknessQuery)
// 規格：系統知識/業務流程/弱點管理.md V03。
import { test, expect } from '@playwright/test';
import { 弱點查詢頁 } from '../../../../pom/pages/弱點查詢頁';

test('V03 弱點查詢：點擊匯出資料 → 成功觸發下載或匯出請求', async ({ page }) => {
  test.setTimeout(240_000);
  const p = new 弱點查詢頁(page);
  await p.開啟();
  await page.waitForLoadState('networkidle');

  // 確認列表已載入
  await expect(page.locator('.el-table__body-wrapper').first()).toBeVisible();

  const exportBtn = page.locator('button:has-text("匯出資料")').first();
  await expect(exportBtn, '應有匯出資料按鈕').toBeVisible();

  // 監聽匯出 API 呼叫或下載事件
  const exportPromise = page.waitForResponse(
    (r) => r.url().includes('export') || r.url().includes('download'),
    { timeout: 30_000 }
  ).catch(() => null);

  const downloadPromise = page.waitForEvent('download', { timeout: 30_000 }).catch(() => null);

  await exportBtn.click();

  const [res, download] = await Promise.all([exportPromise, downloadPromise]);
  const success = (res && res.status() < 400) || download !== null;
  expect(success, '點擊匯出資料應成功觸發匯出請求或檔案下載').toBe(true);

  if (download) {
    const filename = download.suggestedFilename();
    expect(filename, '匯出檔名應存在').toBeTruthy();
  }
});
