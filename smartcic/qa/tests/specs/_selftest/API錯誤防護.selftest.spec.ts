// 「測試的測試」：用假頁面＋假 API 模擬後端出錯，確認測試真的會紅。全部用 page.route 在瀏覽器裡
// 假造回應，不連任何真的系統。執行（--no-deps：不用先登入受測系統）：
//   npx playwright test --project=agents-trial --no-deps _selftest
//
// 這裡的 '@playwright/test' 會被導到 tests/fixtures.ts（見 playwright.config.ts 的 alias），
// 所以每個測試都帶著 fixtures 的「API 監控」：業務 API 回 403／404／500／502／503 時測試結束會失敗。
import { test, expect } from '@playwright/test';
import { ListPage } from '../../../pom/lib/ListPage';

const FAKE = 'http://selftest.invalid';
const PAGE_HTML = `<html><body><div class="el-table"><div class="el-table__header-wrapper"><table><tr><th>名稱</th></tr></table></div></div>
<script>fetch('/api/list/?page=1').then(r => r.text())</script></body></html>`;

async function fakeSystem(page: import('@playwright/test').Page, apiStatus: number) {
  await page.route(`${FAKE}/**`, (route) => {
    if (route.request().url().includes('/api/list/'))
      return route.fulfill({ status: apiStatus, contentType: 'application/json', body: apiStatus < 400 ? '{"results":[]}' : '{"detail":"error"}' });
    return route.fulfill({ status: 200, contentType: 'text/html', body: PAGE_HTML });
  });
}

const cfg = { path: `${FAKE}/#/list`, listApi: '/api/list/' };

test.describe('fixtures 的 API 監控', () => {
  test('API 回 500 → 測試失敗（預期失敗）', async ({ page }) => {
    test.fail(); // 這個測試「應該」失敗；如果監控沒作用、測試過了，Playwright 反而會把它標成錯
    await fakeSystem(page, 500);
    await page.goto(cfg.path);
    await page.waitForResponse((r) => r.url().includes('/api/list/'));
  });

  test('API 回 200 → 測試通過（對照組）', async ({ page }) => {
    await fakeSystem(page, 200);
    await page.goto(cfg.path);
    await page.waitForResponse((r) => r.url().includes('/api/list/'));
  });
});

test.describe('Page Object 自己檢查列表 API 狀態碼', () => {
  // 用 418：fixtures 的監控只看 403／404／500／502／503，418 不會被它攔下，
  // 這樣測到的是 Page Object 自己的檢查（規則是 4xx／5xx 都算錯），不是監控
  test('API 回 418 → 開啟() 當場報錯，訊息寫明哪支 API', async ({ page }) => {
    await fakeSystem(page, 418);
    await expect(new ListPage(page, cfg).開啟()).rejects.toThrow('列表 API 回 418：GET /api/list/');
  });

  test('API 回 200 → 開啟() 正常（對照組）', async ({ page }) => {
    await fakeSystem(page, 200);
    await new ListPage(page, cfg).開啟();
  });
});
