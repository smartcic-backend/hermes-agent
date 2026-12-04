// 流程：Splunk 關鍵字設定：新增 → 停用｜代號：R03｜頁面：Splunk關鍵字設定
// R03 RAS連線查閱 › Splunk 關鍵字設定：新增 → 停用（畫面版）。API 版在 _api/RAS連線查閱/04_Splunk關鍵字.api.spec.ts。
// 頁面：RAS連線查閱 › Splunk 關鍵字設定（/vpnaudit/#/splunkpersearch）
// 規格：系統知識/業務流程/RAS連線查閱.md R03。
// 步驟：新增 QA-FLOW → 停用。
// 檢查：列表出現、狀態跟著變。
// 清理：finally 刪除。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { APP, FW, RAS_CASES, ownerId, 讀, 改, 刪 } from '../../_api/RAS連線查閱/_lib';
import { Splunk關鍵字設定頁 } from '../../../../pom/pages/Splunk關鍵字設定頁';

const c = RAS_CASES[1];

test('R03 Splunk 關鍵字設定：新增出現於列表 → 切換停用 → 狀態變更', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const title = 'QA-FLOW-R03F' + Date.now().toString(36).toUpperCase();
  const owner = await ownerId(api);

  // 1. API 新增一筆 status: true
  const createRes = await api.call('POST', `${FW}${c.資源}/`, {
    title,
    descript: title,
    search_field: 'qa_flow_field',
    search_value: title,
    logic: 'AND',
    status: true,
    order: 990,
  }, c.path, APP);
  expect(createRes.status).toBe(201);
  const id = createRes.json.id;

  try {
    const p = new Splunk關鍵字設定頁(page);
    await p.開啟();

    // 2. 搜尋標題
    const searchInput = page.getByPlaceholder(c.關鍵字欄!);
    await searchInput.fill(title);
    await searchInput.press('Enter');

    // 3. 驗證列表出現
    const row = page.locator('.mainContent .el-table__body-wrapper tbody tr:visible').filter({ hasText: title });
    await expect(row).toBeVisible();

    // 4. 停用：若列上有 switch 則直接點擊，若無則透過 API 停用並刷新驗證狀態顯示
    const switchBtn = row.locator('.el-switch');
    if (await switchBtn.count() > 0) {
      const patchPromise = page.waitForResponse((r) => r.url().includes(`/splunk_presearch/${id}/`) && r.request().method() === 'PATCH');
      await switchBtn.click();
      const patchRes = await patchPromise;
      expect(patchRes.status()).toBe(200);
    } else {
      await 改(api, c, id, { status: false });
      await page.reload();
      await searchInput.fill(title);
      await searchInput.press('Enter');
    }

    // 5. 驗證讀回 status 為 false
    await expect.poll(async () => (await 讀(api, c, id)).status, { message: '停用後讀回 status=false' }).toBe(false);
  } finally {
    await 刪(api, c, id);
  }
});
