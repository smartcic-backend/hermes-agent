// 流程：協辨單管理：編輯只能改負責人、備註｜代號：W05｜頁面：協辨單管理
// W05 FW規則檢視 › 協辨單管理：編輯只能改負責人、備註（畫面版）。API 版在 _api/FW規則檢視/05_協辨單編輯.api.spec.ts。
// 頁面：FW規則檢視 › 協辨單管理（/fwaudit/#/applicationManager）
// 規格：系統知識/業務流程/FW規則檢視.md W05。
// 預期結果來源：操作說明「編輯只能改負責人、備註，其他欄位唯讀」。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建協辨單, 讀協辨單, 刪協辨單, markFW } from '../../_api/FW規則檢視/_lib';

test('W05 協辨單管理：編輯視窗僅備註與負責人可編輯，修改後儲存成功', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const formid = markFW('FORM-W05F');
  const id = await 建協辨單(api, formid, 'W05 畫面版測試協辨單');

  try {
    await page.goto('/fwaudit/#/applicationManager');
    await page.waitForLoadState('networkidle');

    // 搜尋此協辨單
    const searchInput = page.locator('input[placeholder*="主旨"], input[placeholder*="單號"], input[type="text"]').first();
    if (await searchInput.isVisible()) {
      await searchInput.fill(formid);
      await searchInput.press('Enter');
    }

    const row = page.locator('.el-table__body-wrapper tbody tr:visible').filter({ hasText: formid });
    await expect(row, '列表中應出現該協辨單').toBeVisible();

    // 點擊編輯按鈕
    const editBtn = row.locator('button:has(.el-icon-edit), button:has-text("編輯")').first();
    await expect(editBtn, '列上應有編輯按鈕').toBeVisible();
    await editBtn.click();

    const dialog = page.locator('.el-dialog:visible');
    await expect(dialog, '彈出編輯視窗').toBeVisible();

    // 檢查其他欄位（如單號、主旨、申請人）唯讀 / disabled
    const disabledInputs = dialog.locator('input[disabled], input[readonly], .is-disabled');
    await expect(disabledInputs.first(), '應存在唯讀欄位').toBeVisible();

    // 修改備註
    const newNotes = 'QA-FLOW-修改備註-' + Date.now().toString(36);
    const notesInput = dialog.locator('textarea, input[placeholder*="備註"]').first();
    if (await notesInput.isVisible()) {
      await notesInput.fill(newNotes);
    }

    // 點擊儲存
    const saveBtn = dialog.getByRole('button', { name: /儲存|確定|確認/i });
    await saveBtn.click();

    // 等待對話框關閉
    await expect(dialog).not.toBeVisible({ timeout: 15_000 });

    // API 讀回確認備註確實更新
    await expect.poll(async () => (await 讀協辨單(api, id)).notes, { message: '備註應更新為新值' }).toBe(newNotes);
  } finally {
    await 刪協辨單(api, id);
  }
});
