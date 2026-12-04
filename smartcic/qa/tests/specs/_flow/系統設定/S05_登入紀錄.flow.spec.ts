// 流程：登入 → 登入(出)紀錄｜代號：S05｜頁面：登入(出)紀錄
// S05 系統設定 › 登入(出)紀錄（畫面版）。API 版在 _api/系統設定/05_登入紀錄.api.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S05。
// 步驟：建測試帳號 → 登入成功一次 → 進入登入(出)紀錄頁搜尋該帳號。
// 檢查：列表查得到動作＝登入的紀錄。
// 清理：刪除測試帳號。鐵律：不碰 admin 與既有資料。
import { test, expect } from '@playwright/test';
import { Api, BASE } from '../../_api/資產管理/_lib';
import { 建帳號, 清帳號 } from '../../_api/系統設定/_lib';
import { 登入_出_紀錄頁 } from '../../../../pom/pages/登入(出)紀錄頁';

test('S05 登入 → 登入(出)紀錄：登入(出)紀錄頁可查到該帳號登入動作', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const u = 'qa_flow_l5f' + Date.now().toString(36).slice(-4);
  const pw = 'QaLogPassword123!';
  const id = await 建帳號(api, u, pw, true);

  try {
    // 登入一次
    const r1 = await fetch(`${BASE}/esmanageapi/auth/login/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: u, password: pw, auth_type: 'local', ldap_set: null }),
    });
    expect(r1.status).toBe(200);

    const p = new 登入_出_紀錄頁(page);
    await p.開啟();

    // 搜尋名稱或篩選關鍵字
    const filterInput = page.locator('.AdvanceFilter input, input[placeholder*="搜尋"], input[placeholder*="名稱"]').first();
    if (await filterInput.isVisible()) {
      await filterInput.fill(u);
      await filterInput.press('Enter');
    }

    // 輪詢直到列表出現該帳號名稱
    await expect.poll(async () => {
      const text = await page.locator('.el-table__body-wrapper').innerText();
      return text.includes(u);
    }, {
      timeout: 30_000,
      message: `登入紀錄頁列表應出現 ${u}`,
    }).toBe(true);
  } finally {
    await 清帳號(api, [u]);
  }
});
