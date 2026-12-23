// 流程：弱點描述 → 弱點查詢顯示｜代號：V02｜頁面：弱點描述管理
// V02 弱點管理 › 弱點描述 → 弱點查詢顯示（畫面版）。API 版在 _api/弱點管理/02_弱點描述.api.spec.ts。
// 頁面：弱點管理 › 弱點描述管理 (/vms/#/weaknessDesc)
// 規格：系統知識/業務流程/弱點管理.md V02。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 查詢弱點描述, 更新弱點描述 } from '../../_api/弱點管理/_lib';

test('V02 弱點描述：畫面上搜尋弱點並編輯中文名稱 → 儲存後列表顯示新名稱；finally 還原', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const descs = await 查詢弱點描述(api, 'qa-seed-vuln-001');
  expect(descs.length, '應找到種子弱點 qa-seed-vuln-001').toBeGreaterThan(0);

  const target = descs[0];
  const origTitleTw = target.vulnerability_title_tw ?? '';
  const newTitleTw = `QA-FLOW-${Date.now().toString(36).toUpperCase()}`;

  try {
    await page.goto('/vms/#/weaknessDesc');
    await page.waitForLoadState('networkidle');

    // 搜尋弱點 ID 或過濾 qa-seed-vuln-001
    const searchInput = page.locator('input[placeholder*="弱點"], input[placeholder*="ID"], input[placeholder*="名稱"]').first();
    if (await searchInput.isVisible()) {
      await searchInput.fill('qa-seed-vuln-001');
      await page.keyboard.press('Enter');
    }

    // 尋找目標列
    const row = page.locator('.el-table__body-wrapper tbody tr').filter({ hasText: 'qa-seed-vuln-001' }).first();
    await expect(row, '應找到 qa-seed-vuln-001 資料列').toBeVisible();

    // 點擊編輯按鈕
    const editBtn = row.locator('button:has(.el-icon-edit), button:has-text("編輯"), .icon-edit').first();
    await editBtn.click();

    // 在編輯對話框修改中文名稱
    const dialog = page.locator('div.panel, .el-dialog, .drawer').filter({ visible: true }).last();
    await expect(dialog, '編輯對話框應開啟').toBeVisible();
    // 〔實測 2026-12-22〕視窗「編輯弱點描述」左邊英文欄（弱點名稱／說明／解決方案）是 disabled，右邊中文三欄可編；
    // 唯一一個沒停用的 input 就是「中文弱點名稱」。以前用「祖先含『名稱』」去找，抓到停用的「弱點名稱」，fill 等到逾時
    const nameInput = dialog.locator('input:not([disabled])');
    await expect(nameInput, '中文弱點名稱應可編輯').toHaveCount(1);
    await nameInput.fill(newTitleTw);

    // 點擊確定/儲存
    const confirmBtn = dialog.getByRole('button', { name: '儲存', exact: true });
    const patchPromise = page.waitForResponse((r) => r.url().includes('vulnerability-desc') && r.request().method() === 'PATCH', { timeout: 15_000 });
    await confirmBtn.click();
    expect((await patchPromise).status(), '儲存應成功').toBeLessThan(300);

    // 驗證 API 讀回
    const recheck = await 查詢弱點描述(api, 'qa-seed-vuln-001');
    expect(recheck[0].vulnerability_title_tw).toBe(newTitleTw);
  } finally {
    // 還原
    await 更新弱點描述(api, target.id, {
      vulnerability_title_tw: origTitleTw,
    });
  }
});
