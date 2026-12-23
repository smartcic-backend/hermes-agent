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

    const dialog = page.locator('div.panel, .el-dialog').filter({ visible: true }).last();
    await expect(dialog, '彈出編輯視窗').toBeVisible();

    // 只有「目前負責人」「備註」可編，其他欄位全部停用。〔實測 2026-12-22〕以前抓第一個 textarea 當備註，
    // 抓到的是停用的「主旨」，fill 等到逾時；改用欄位標籤找
    const 可編欄位 = await dialog.locator('.el-form-item').evaluateAll((items) => items
      .filter((it) => { const c = it.querySelector('input, textarea') as HTMLInputElement | null; return c && !c.disabled && !c.readOnly; })
      .map((it) => (it.querySelector('.el-form-item__label')?.textContent || '').trim()));
    expect(可編欄位.sort(), '編輯視窗應只有備註與目前負責人可編輯').toEqual(['備註', '目前負責人'].sort());

    // 修改備註
    const newNotes = 'QA-FLOW-修改備註-' + Date.now().toString(36);
    await dialog.locator('.el-form-item').filter({ hasText: '備註' }).locator('textarea').fill(newNotes);

    // 點擊儲存
    const saved = page.waitForResponse((r) => r.url().includes(`/application-form/formdata/${id}/`) && r.request().method() === 'PATCH');
    await dialog.getByRole('button', { name: '儲存', exact: true }).click();
    expect((await saved).status(), '儲存應成功').toBeLessThan(300);

    // 等待對話框關閉
    await expect(dialog).not.toBeVisible({ timeout: 15_000 });

    // API 讀回確認備註確實更新
    await expect.poll(async () => (await 讀協辨單(api, id)).notes, { message: '備註應更新為新值' }).toBe(newNotes);
  } finally {
    await 刪協辨單(api, id);
  }
});
