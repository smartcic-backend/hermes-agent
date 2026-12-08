import { test as setup } from '@playwright/test';
import path from 'node:path';

// AI 產生的測試（tests/specs/）共用的登入：只登入一次，把登入狀態存成檔案，
// 其他測試透過 playwright.config.ts 的 agents-trial project 直接沿用，測試檔本身不用寫登入。
// 網址用相對路徑（接 config 的 baseURL＝.env 的 TEST_BASE_URL），帳密也從 .env 讀，
// 換環境只要改 .env。存檔位置 playwright/.auth/ 已在 .gitignore，不會進版控。
// 一定要用絕對路徑：fixtures.ts 的 autoChdirToTestFile 會把工作目錄切到測試檔所在
// 資料夾，寫相對路徑會存到 tests/specs/playwright/.auth/（那裡沒被 gitignore，
// 登入憑證會被誤 commit）——2026-10-02 實際踩到。
export const AGENTS_AUTH_FILE = path.resolve(__dirname, '../../playwright/.auth/agents-admin.json');

// 登入一律不開視窗：辦公室選「看畫面」（--headed）時只看真正在測的那個視窗，不先閃一個登入視窗（11-18 使用者）
setup.use({ headless: true });

setup('登入並保存登入狀態', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: /Account|帳號/i }).fill(process.env.TEST_USERNAME || '');
  await page.getByRole('textbox', { name: /Password|密碼/i }).fill(process.env.TEST_PASSWORD || '');
  // 登入按鈕：舊版可見文字「Welcome」（accessible name "Welcome Login"），11-17 .89 改版後是「登入」；三種都認（同 explore.mjs）
  await page.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).first().click();
  await page.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit', timeout: 30000 });
  await page.context().storageState({ path: AGENTS_AUTH_FILE });
});
