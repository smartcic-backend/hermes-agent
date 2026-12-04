import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { loadEnv } from './scripts/lib/env.cjs';
import type { TestOptions } from './tests/fixtures';

loadEnv(); // server.env → .env → qa profile .env（見 scripts/lib/env.mjs）

/**
 * 「操作文件截圖」導覽腳本專用設定檔，跟正式回歸套件的 playwright.config.ts 分開執行。
 *
 * 為什麼要分開（而不是共用同一份設定檔跑）：
 * 1. 這些腳本（tests/_docs-capture/ 底下）沒有 expect() 斷言，只負責照著操作流程
 *    走一遍畫面、在關鍵畫面呼叫 captureDocShot() 截圖，語意上不是「回歸測試」。
 *    如果共用主設定檔，organize／Dashboard 會把它們當成正式測試對待，寫進
 *    state/status.json、state-map/*.json、覆寫 test-runner/logs/last-run.json，
 *    污染 Dashboard 首頁「當次執行結果」看板。主設定檔那邊已經用 testIgnore
 *    排除了 tests/_docs-capture/，這裡再單獨接手執行。
 * 2. 但腳本檔案還是刻意放在 tests/ 目錄底下（tests/_docs-capture/...），
 *    是因為 scripts/lib/alias-fixtures.cjs 的攔截邏輯（錄製腳本裡寫死的 IP/帳密
 *    自動改寫成 .env 目前的值、Element UI 穩定性修正等）判斷式只看檔案路徑
 *    是不是在 tests/ 底下，不管是被哪一份設定檔載入執行——放在 tests/ 之外的話
 *    這些穩定性修正就完全不會套用，錄製腳本會需要整個重寫。
 *
 * 執行方式（務必在專案根目錄執行，理由同 CLAUDE.md「已知的坑」#6——
 * 從子資料夾執行會讀不到這份設定檔，逾時/攔截邏輯整個退回預設值，且不會有任何警告）：
 *   npx playwright test --config=playwright.docs.config.ts --workers=1
 */
process.env.NODE_OPTIONS =
  `${process.env.NODE_OPTIONS || ''} --require ${path.join(__dirname, 'scripts', 'lib', 'alias-fixtures.cjs')}`.trim();

const { TEST_BASE_URL, TEST_USERNAME, TEST_PASSWORD } = process.env;
if (!TEST_BASE_URL || !TEST_USERNAME || !TEST_PASSWORD) {
  throw new Error(
    '缺少 .env 設定（TEST_BASE_URL / TEST_USERNAME / TEST_PASSWORD），請先設定後再執行文件截圖腳本。'
  );
}

export default defineConfig<TestOptions>({
  testDir: path.join(__dirname, 'tests', '_docs-capture'),
  testMatch: '**/*.spec.ts',
  timeout: 300000,
  expect: { timeout: 15000 },
  // 跟主套件一樣序列執行：同一顆帳號打同一台受測系統，平行跑一樣會互相干擾。
  fullyParallel: false,
  workers: 1,
  retries: 0,
  outputDir: path.join(__dirname, 'test-results', '_docs-capture'),
  // 整批文件截圖只登入一次（見 playwright.docs.global-setup.ts 註解裡實測到的
  // 成本：光是登入＋進到很重的主控台首頁＋點兩層選單，就佔掉一支腳本前段大部分
  // 時間跟 CPU）。存下來的 storageState 讓下面每一支測試開頁就已經是登入狀態，
  // 腳本可以直接用網址 hash 跳到目標頁面，不用重複登入、不用重複載入主控台首頁。
  globalSetup: path.join(__dirname, 'playwright.docs.global-setup.ts'),
  // 只留終端機文字輸出即可，不產生 allure/json 報表——避免蓋掉 test-runner 的
  // last-run.json、也不需要另外累積一份跟正式回歸無關的 Allure 歷史。
  reporter: [['list']],
  use: {
    baseURL: TEST_BASE_URL,
    username: TEST_USERNAME,
    password: TEST_PASSWORD,
    storageState: path.join(__dirname, 'tests', '_docs-capture', '.auth', 'state.json'),
    trace: 'off',
    // 截圖由 captureDocShot() 手動控制範圍（容器層級、不要全螢幕），
    // 不需要 Playwright 內建的失敗自動截圖。
    screenshot: 'off',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
