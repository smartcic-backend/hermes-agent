// 流程：寫入動作 → 操作紀錄／稽核記錄｜代號：S04｜頁面：稽核記錄、操作紀錄
// S04 系統設定 › 寫入動作 → 操作紀錄／稽核記錄（畫面版）。API 版在 _api/系統設定/04_操作紀錄.api.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S04。
// 步驟：以 API 建角色 → 開啟操作紀錄頁搜尋該角色名稱。
// 檢查：列表查得到剛異動的物件。
// 清理：刪除建立的角色。鐵律：不碰 admin 與既有資料。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建角色, 刪角色, 清角色 } from '../../_api/系統設定/_lib';
import { 操作紀錄頁 } from '../../../../pom/pages/操作紀錄頁';

test('S04 寫入動作 → 操作紀錄：操作紀錄頁查得到異動物件', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const m = 'QA-FLOW-S04F' + Date.now().toString(36).toUpperCase();
  const id = await 建角色(api, m, false);

  try {
    const p = new 操作紀錄頁(page);
    await p.開啟();

    // 篩選異動內容或來源
    const kwInput = page.locator('.AdvanceFilter input, input[placeholder*="搜尋"], input[placeholder*="異動"]').first();
    if (await kwInput.isVisible()) {
      await kwInput.fill(m);
      await kwInput.press('Enter');
    }

    // 輪詢列表包含異動角色名稱
    await expect.poll(async () => {
      const text = await page.locator('.el-table__body-wrapper').innerText();
      return text.includes(m);
    }, {
      timeout: 30_000,
      message: `操作紀錄列表應出現 ${m}`,
    }).toBe(true);
  } finally {
    await 刪角色(api, id);
    await 清角色(api, [id]);
  }
});
