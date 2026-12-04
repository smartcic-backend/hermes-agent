// ListPage.開啟() 的兩個開頁情境（11-03 頁面物件 session 修改，業務流程 session 驗證）：唯讀
import { test } from '@playwright/test';
import { IP回收申請頁 } from '../../../pom/pages/IP回收申請頁';

test('同一頁連開兩次', async ({ page }) => {
  test.setTimeout(60_000);
  const p = new IP回收申請頁(page);
  await p.開啟();
  await p.開啟();
});

test('主程式還沒載完就開功能頁', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/assetsmanager/', { waitUntil: 'commit' });
  await new IP回收申請頁(page).開啟();
});
