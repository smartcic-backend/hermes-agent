// 流程：釋回被行網用到的固網配發要擋｜代號：P13｜頁面：IPAM固定網路配發｜模組：IPAM固網管理、IPAM行動網路管理
// P13 IPAM固網管理 › 固定網路配發：釋回被行網用到的配發要擋（畫面版）。API 版在 _api/IPAM/07_釋回擋與SD配發.api.spec.ts。
// 規格：系統知識/業務流程/IPAM.md P13。預期結果來源：使用者 11-24 畫面實測（提示「此配發已被使用中的 IPAM 對應引用，無法釋放。」）。
// 定位：配發列、列上釋回 .icon-recycle 照 _flow/IPAM固網流程.spec.ts。被擋所以種子 203.0.113.16/28 不會動。
import { test, expect } from '@playwright/test';
import { Ipam, mark } from '../../_api/IPAM/_lib';

// 〔實測 11-24〕瀏覽器送 en-US 時後端回 400 但畫面不跳提示；使用者是中文瀏覽器，這支用 zh-TW。
test.use({ locale: 'zh-TW' });

test('P13 釋回被行網用到的固網配發 203.0.113.16/28：跳「無法釋放」，這筆還在', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Ipam.as(page);
  const before = await api.allocation('203.0.113.16/28');
  expect(before, '種子固網配發 203.0.113.16/28 不在（先跑 seed_ipam.mjs）').toBeTruthy();

  await page.goto('/ipamFixed/#/allocate');
  const 列 = page.locator('.mainContent .el-table__body tr.el-table__row').filter({ hasText: '203.0.113.16/28' }).first();
  await expect(列, '配發列表找不到 203.0.113.16/28').toBeVisible({ timeout: 60_000 });
  await 列.locator('.icon-recycle').first().click();
  const 視窗 = page.locator('.el-dialog:visible').last();
  await expect(視窗).toContainText('釋回確認');
  await 視窗.locator('textarea').fill(mark('P13'));
  await 視窗.getByRole('button', { name: '確認' }).click();
  await expect(page.getByText('此配發已被使用中的 IPAM 對應引用，無法釋放').first(), '要跳「此配發已被使用中的 IPAM 對應引用，無法釋放。」').toBeVisible({ timeout: 30_000 });

  expect((await api.allocation('203.0.113.16/28'))?.status, '被擋後這筆還是有效').toBe(before.status);
  expect((await api.mappings('203.0.113.16')).length, '行網那筆還在').toBeGreaterThan(0);
});
