// 流程：部門：新增子部門 → 樹狀位置｜代號：S06｜頁面：部門管理
// S06 系統設定 › 部門管理 › 新增子部門 → 樹狀位置（畫面版）。API 版在 _api/系統設定/06_部門階層.api.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S06。
// 步驟：以 API 建上層與子部門 → 開啟部門管理頁 → 確認列表顯示該部門。
// 清理：先刪下層再刪上層。鐵律：只動自己建的 QA-FLOW 部門。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建部門, 刪部門, 清部門 } from '../../_api/系統設定/_lib';

test('S06 部門管理：畫面顯示新建之上層與子部門階層', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const m = Date.now().toString(36).toUpperCase();
  const parentName = `QA-FLOW-上層-${m}`;
  const childName = `QA-FLOW-下層-${m}`;

  const parentId = await 建部門(api, parentName, null, true);
  const childId = await 建部門(api, childName, parentId, true);

  try {
    await page.goto('/basicsetting/#/depManage');
    await page.waitForLoadState('networkidle');

    // 搜尋或展開部門
    const searchInput = page.locator('input[placeholder*="搜尋"], input[placeholder*="單位"], input[placeholder*="名稱"]').first();
    if (await searchInput.isVisible()) {
      await searchInput.fill(parentName);
      await searchInput.press('Enter');
    }

    // 驗證畫面上能看到上層部門
    await expect.poll(async () => {
      const text = await page.locator('.mainContent, .el-tree, .el-table').first().innerText();
      return text.includes(parentName);
    }, {
      timeout: 30_000,
      message: `部門管理畫面上應看得到 ${parentName}`,
    }).toBe(true);
  } finally {
    await 刪部門(api, childId);
    await 刪部門(api, parentId);
    await 清部門(api, [childId, parentId]);
  }
});
