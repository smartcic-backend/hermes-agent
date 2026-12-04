// 流程：RAS Token 管理：編輯｜代號：R02｜頁面：RAS Token管理
// R02 RAS連線查閱 › RAS Token 管理：編輯（畫面版）。API 版在 _api/RAS連線查閱/03_Token編輯.api.spec.ts。
// 頁面：RAS連線查閱 › RAS Token 管理（/vpnaudit/#/tokenmanager）
// 規格：系統知識/業務流程/RAS連線查閱.md R02。
// 步驟：挑一筆 → 編輯 狀態、移除時間 → 儲存。
// 檢查：列表顯示新值。清理：finally 刪除。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { RAS_CASES, ownerId, 建, 讀, 刪 } from '../../_api/RAS連線查閱/_lib';
import { RAS_Token管理頁 } from '../../../../pom/pages/RAS Token管理頁';

const c = RAS_CASES[0];

test('R02 RAS Token 管理：編輯切換狀態 → 儲存 → 狀態更新', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const name = 'QA-FLOW-R02F' + Date.now().toString(36).toUpperCase();
  const owner = await ownerId(api);
  const id = await 建(api, c, name, owner);

  try {
    const p = new RAS_Token管理頁(page);
    await p.開啟();

    // 篩選 token 名稱
    const kw = page.getByPlaceholder(c.關鍵字欄!).first();
    await kw.fill(name);
    await kw.press('Enter');

    // 點擊「編輯」列操作
    await p.列操作(name, '編輯');
    const dlg = p.目前彈窗();
    await expect(dlg).toBeVisible();

    // 切換狀態 switch
    await dlg.locator('.el-switch').click();

    // 點擊「儲存」並等待 response
    const patchPromise = page.waitForResponse((r) => r.url().includes(`/tokenowner/${id}`) && (r.request().method() === 'PATCH' || r.request().method() === 'PUT'));
    await dlg.getByRole('button', { name: '儲存' }).click();
    const patchRes = await patchPromise;
    expect(patchRes.status()).toBeLessThan(300);

    // 驗證讀回狀態已被改為 false
    await expect.poll(async () => (await 讀(api, c, id)).token_status, { timeout: 30_000, message: '編輯後狀態改為 false' }).toBe(false);
  } finally {
    await 刪(api, c, id);
  }
});
