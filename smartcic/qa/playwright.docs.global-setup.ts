import path from 'node:path';
import { chromium, type FullConfig } from '@playwright/test';

/**
 * 文件截圖批次執行專用的「登入一次，整批共用」機制。
 *
 * 為什麼要這樣做（實測發現的真實成本，不是理論上的優化）：
 * 之前 pilot 跑一支頁面的文件截圖腳本，光是「登入」+「進到登入後那個掛滿
 * Highcharts 圖表的主控台首頁」+「點兩層選單才到目標頁面」，就佔掉整支測試
 * 前段大部分的時間跟 CPU（光點開一層選單就量到 5.4 秒）。如果之後同一批要
 * 產好幾個模組/頁面的文件，每一支腳本都重新走一次這段，成本會被重複計算好幾次。
 *
 * 這支 global setup 只在整批執行「最開頭」跑一次：登入一次、把登入後的
 * cookie/localStorage 存成 storageState，之後每一支文件導覽腳本開頁時
 * 直接帶著這份已登入狀態，可以跳過登入畫面、也跳過那個很重的主控台首頁，
 * 用網址 hash 直接跳到目標頁面（見 tests/_docs-capture/ 底下各腳本的寫法）。
 * 批次跑的文件頁面越多，省下的登入/首頁載入次數就越多。
 *
 * 注意：這支檔案刻意放在 tests/ 目錄之外——scripts/lib/alias-fixtures.cjs 只攔截
 * tests/ 底下檔案對 '@playwright/test' 的 import（見該檔案註解），這裡需要
 * 直接拿到真正的 chromium 啟動器，不能被攔截導去 tests/fixtures.ts
 * （fixtures.ts 沒有 export chromium，導去那裡會直接 import 失敗）。
 * 也因此這支檔案不會套用 fixtures.ts 的 IP/帳密改寫，改成直接讀 .env 的
 * TEST_BASE_URL／TEST_USERNAME／TEST_PASSWORD 自己組網址，語意上跟
 * fixtures.ts 要做的事一樣，只是不需要繞經那層攔截。
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use?.baseURL as string | undefined;
  const { TEST_USERNAME, TEST_PASSWORD } = process.env;

  if (!baseURL || !TEST_USERNAME || !TEST_PASSWORD) {
    throw new Error(
      '文件截圖 global setup 缺少 baseURL 或帳密設定，請確認 playwright.docs.config.ts 跟 .env。'
    );
  }

  const browser = await chromium.launch();
  const page = await browser.newPage();

  await page.goto(`${baseURL}/login`);
  await page.getByRole('textbox', { name: /Account|帳號/i }).fill(TEST_USERNAME);
  await page.getByRole('textbox', { name: /Password|密碼/i }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Welcome Login' }).click();
  // 等到真的離開登入頁、進到登入後的畫面，避免存到「還在登入中」的半吊子狀態。
  await page.waitForURL(/dashboard/, { timeout: 30000 });

  await page.context().storageState({
    path: path.join(__dirname, 'tests', '_docs-capture', '.auth', 'state.json'),
  });
  await browser.close();
}
