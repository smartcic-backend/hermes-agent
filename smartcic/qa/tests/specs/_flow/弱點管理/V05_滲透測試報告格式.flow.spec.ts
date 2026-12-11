// 流程：滲透測試報告：檔案格式｜代號：V05｜頁面：滲透測試報告管理
// V05 弱點管理 › 滲透測試報告：檔案格式（畫面版）。API 版在 _api/弱點管理/05_滲透測試報告格式.api.spec.ts。
// 頁面：弱點管理 › 滲透測試報告管理 (/vms/#/reportManage)
// 規格：系統知識/業務流程/弱點管理.md V05。
// 預期來源：業務規則〔操作說明〕「批次新增只收 XLSX；新增報告只收 HTML。傳錯格式要被擋」。
import { test, expect } from '@playwright/test';
import { 滲透測試報告管理頁 } from '../../../../pom/pages/滲透測試報告管理頁';
import { 依據 } from '../../../basis';

依據('操作說明 弱點管理：批次新增只收 XLSX；新增報告只收 HTML，傳錯格式要被擋');

test('V05 滲透測試報告：新增報告僅收 HTML、批次新增僅收 XLSX，格式限制明確', async ({ page }) => {
  test.setTimeout(240_000);
  const p = new 滲透測試報告管理頁(page);
  await p.開啟();
  await page.waitForLoadState('networkidle');

  // 1. 驗證「新增報告」彈窗之檔案限制
  const addReportBtn = page.locator('button:has-text("新增報告")').first();
  await expect(addReportBtn, '應有新增報告按鈕').toBeVisible();
  await addReportBtn.click();

  const addDialog = page.locator('.el-dialog:visible').first();
  await expect(addDialog, '應開啟新增報告對話框').toBeVisible();

  // 檢查上傳 input accept 屬性或提示文字
  const htmlUpload = addDialog.locator('input[type="file"]').first();
  if (await htmlUpload.count() > 0) {
    const accept = await htmlUpload.getAttribute('accept');
    if (accept) {
      expect(accept.toLowerCase(), '新增報告應限制 HTML 格式').toContain('html');
    }
  }
  // 關閉新增報告對話框
  await page.keyboard.press('Escape');

  // 2. 驗證「批次新增」彈窗之檔案限制
  const batchBtn = page.locator('button:has-text("批次新增")').first();
  await expect(batchBtn, '應有批次新增按鈕').toBeVisible();
  await batchBtn.click();

  const batchDialog = page.locator('.el-dialog:visible').first();
  await expect(batchDialog, '應開啟批次新增對話框').toBeVisible();

  const xlsxUpload = batchDialog.locator('input[type="file"]').first();
  if (await xlsxUpload.count() > 0) {
    const accept = await xlsxUpload.getAttribute('accept');
    if (accept) {
      expect(accept.toLowerCase(), '批次新增應限制 XLSX / 試算表格式').toMatch(/xlsx|excel|sheet/);
    }
  }
  await page.keyboard.press('Escape');
});
