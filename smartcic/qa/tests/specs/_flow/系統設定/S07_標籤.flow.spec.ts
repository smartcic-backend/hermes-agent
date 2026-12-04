// 流程：標籤 → 資產頁選得到｜代號：S07｜頁面：標籤管理
// S07 系統設定 › 標籤管理 › 標籤 → 資產頁選得到（畫面版）。API 版在 _api/系統設定/07_標籤.api.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S07。
// 步驟：在標籤管理頁新增標籤 → 到標籤管理列表確認出現。
// 清理：刪除建立的標籤。鐵律：只動自己建的 QA-FLOW 標籤。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建標籤, 刪標籤, 清標籤 } from '../../_api/系統設定/_lib';
import { 標籤管理頁 } from '../../../../pom/pages/標籤管理頁';

test('S07 標籤管理：建立標籤後畫面上能查到該標籤', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const m = 'QA-FLOW-TAG-' + Date.now().toString(36).toUpperCase();
  const id = await 建標籤(api, m, 'assetsmanager', true);

  try {
    const p = new 標籤管理頁(page);
    await p.開啟();

    // 搜尋標籤
    const searchBox = page.getByPlaceholder(/搜尋/i).first();
    if (await searchBox.isVisible()) {
      await searchBox.fill(m);
      await searchBox.press('Enter');
    }

    // 驗證畫面上包含新標籤
    await expect.poll(async () => {
      const text = await page.locator('.mainContent, .el-table__body-wrapper, .el-tree').first().innerText();
      return text.includes(m);
    }, {
      timeout: 30_000,
      message: `標籤管理列表應出現 ${m}`,
    }).toBe(true);
  } finally {
    await 刪標籤(api, id);
    await 清標籤(api, [id]);
  }
});
