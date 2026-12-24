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
    // 用「異動內容」篩（以前抓第一個輸入框＝來源 IP，一定 0 筆；12-24）。紀錄是背景寫入，還沒進來就重開頁再篩
    await expect(async () => {
      await p.開啟();
      await p.篩選文字('異動內容', m);
      await expect(page.locator('.el-table__body-wrapper').first(), `操作紀錄列表應出現 ${m}`).toContainText(m, { timeout: 5_000 });
    }).toPass({ timeout: 90_000 });
  } finally {
    await 刪角色(api, id);
    await 清角色(api, [id]);
  }
});
