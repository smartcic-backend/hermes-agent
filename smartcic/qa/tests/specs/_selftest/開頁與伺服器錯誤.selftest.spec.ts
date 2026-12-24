// 共用入口的自我測試（tests/fixtures.ts，12-24）：不碰受測系統，頁面用 page.route 假造。
import { test, expect, type Page } from '@playwright/test';

const 假頁 = (page: Page, 本體: string) => page.route('**/selftest/**', (r) => r.fulfill({ contentType: 'text/html', body: 本體 }));

test('到 #/404 → 標略過並寫哪一頁，不往下跑', async ({ page }) => {
  await 假頁(page, '<script>setTimeout(() => { location.hash = "#/404" }, 300)</script>');
  page.waitForResponse(/never/); // 先掛著、沒人收的等待，不能把略過變成失敗
  await page.goto('/selftest/#/nopage');
  throw new Error('不該走到這裡');
});

test('有主內容 → 馬上往下走；期間的 5xx 記下來（重複的只記一次）', async ({ page }) => {
  await 假頁(page, '<div class="mainContent">ok</div>');
  await page.route('**/selftest-data/**', (r) => r.fulfill({ status: 500, body: 'x' }));
  const t = Date.now();
  await page.goto('/selftest/#/page');
  expect(Date.now() - t).toBeLessThan(5_000);
  // X-QA-API-Test：API 監控不把它當失敗（跟 _api 測試一樣），但仍要記成伺服器錯誤
  await page.evaluate(async () => { for (let i = 0; i < 2; i++) await fetch('/selftest-data/x/', { method: 'DELETE', headers: { 'X-QA-API-Test': '1' } }); });
});
