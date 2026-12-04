// 流程：停用帳號｜代號：S02｜頁面：帳號管理
// S02 系統設定 › 帳號管理 › 停用帳號（畫面版）。API 版在 _api/系統設定/03_停用帳號.api.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S02。
// 前置：建帳號 qa_flow_off。
// 步驟：在帳號管理編輯把它切換為停用 → 儲存 → 驗證列表中狀態變更為停用。
// 清理：刪除測試帳號。鐵律：不碰 admin 與既有資料。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建帳號, 讀帳號, 清帳號 } from '../../_api/系統設定/_lib';
import { 帳號管理頁 } from '../../../../pom/pages/帳號管理頁';

test('S02 停用帳號：畫面編輯將帳號狀態改為停用並儲存', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const u = 'qa_flow_off' + Date.now().toString(36).slice(-4);
  const pw = 'QaOffPassword123!';
  const id = await 建帳號(api, u, pw, true);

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

    const modal = page.locator('.el-dialog:visible, .el-overlay-dialog:visible').first();
    await expect(modal).toBeVisible();

    // 切換狀態 switch (若 checked 則點擊關閉)
    const statusSwitch = modal.locator('.el-switch.is-checked').first();
    if (await statusSwitch.isVisible()) {
      await statusSwitch.click();
    }

    // 點擊儲存
    const saveBtn = modal.getByRole('button', { name: '儲存' });
    await saveBtn.click();

    // 驗證儲存成功
    await expect(page.locator('.el-message--success, .el-notification--success').first()).toBeVisible({ timeout: 15_000 });

    // 驗證 API 讀回為 false
    await expect.poll(async () => (await 讀帳號(api, id)).is_active, { message: '停用後帳號狀態應為 false' }).toBe(false);
  } finally {
    await 清帳號(api, [u]);
  }
});
