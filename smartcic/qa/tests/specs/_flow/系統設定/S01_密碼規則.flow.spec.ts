// 流程：密碼檢查規則 → 改密碼被擋｜代號：S01｜頁面：系統參數設定
// S01 系統設定 › 系統參數設定 › 密碼檢查規則（畫面版）。API 版在 _api/系統設定/02_密碼規則.api.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S01。
// 前置：建帳號 qa_flow_pw。
// 步驟：在帳號管理搜尋此帳號 → 編輯 → 變更密碼為新密碼 → 儲存 → 驗證儲存成功。
// 清理：刪除測試帳號。鐵律：不碰 admin 與既有資料。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建帳號, 清帳號 } from '../../_api/系統設定/_lib';
import { 帳號管理頁 } from '../../../../pom/pages/帳號管理頁';

test('S01 密碼檢查規則：畫面編輯帳號密碼並成功儲存', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const u = 'qa_flow_pw' + Date.now().toString(36).slice(-4);
  const initPw = 'InitialPw123!';
  const id = await 建帳號(api, u, initPw);

  try {
    const p = new 帳號管理頁(page);
    await p.開啟();

    // 搜尋該帳號
    await page.getByPlaceholder('搜尋關鍵字').fill(u);
    await page.getByPlaceholder('搜尋關鍵字').press('Enter');

    const row = page.locator('.el-table__body-wrapper tbody tr:visible').filter({ hasText: u });
    await expect(row.first(), `列表中應找到帳號 ${u}`).toBeVisible();

    // 點擊編輯
    await row.first().locator('.el-icon-edit, [class*="icon-edit"]').first().click();

    // 編輯彈窗出現
    // 帳號管理的編輯開的是自製 div.panel「編輯使用者」，不是 el-dialog（12-22 截圖）；兩種都認
    const modal = page.locator('div.panel, .el-dialog').filter({ visible: true }).filter({ has: page.getByRole('button', { name: '儲存' }) }).last();
    await expect(modal).toBeVisible();

    // 點擊密碼欄旁的編輯密碼按鈕（若有）或直接填寫密碼
    const editPwBtn = modal.getByRole('button', { name: /編輯/i }).first();
    if (await editPwBtn.isVisible()) {
      await editPwBtn.click();
    }

    // 密碼、確認密碼兩格都要填，只填第一格會被「兩次密碼不一致」擋下
    for (const pwInput of await modal.locator('input[type="password"]').all()) {
      if (await pwInput.isVisible()) await pwInput.fill('NewPwValid123!');
    }

    // 點擊儲存
    const saveBtn = modal.getByRole('button', { name: '儲存' });
    await saveBtn.click();

    // 驗證儲存成功提示
    await expect(page.locator('.el-message--success, .el-notification--success').first()).toBeVisible({ timeout: 15_000 });
  } finally {
    await 清帳號(api, [u]);
  }
});
