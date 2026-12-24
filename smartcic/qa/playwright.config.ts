import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { loadEnv } from './scripts/lib/env.cjs';
import { paths } from './scripts/lib/paths.cjs';
import type { TestOptions } from './tests/fixtures';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
loadEnv(); // server.env → .env → qa profile .env（見 scripts/lib/env.mjs）

/**
 * 讓錄製腳本連 import 那行都不用改：透過 NODE_OPTIONS 在每個 worker process 啟動時
 * 自動載入 scripts/lib/alias-fixtures.cjs，把 tests/ 底下任何檔案對 '@playwright/test' 的
 * import 偷偷導去 tests/fixtures.ts。這裡設定的 NODE_OPTIONS 會被之後由這個主 process
 * 產生的 worker process 繼承（Node 預設子行程繼承環境變數）。細節見那支檔案的註解。
 */
process.env.NODE_OPTIONS =
  `${process.env.NODE_OPTIONS || ''} --require ${path.join(__dirname, 'scripts', 'lib', 'alias-fixtures.cjs')}`.trim();

/**
 * 統一從 .env 讀取 baseURL 與帳密，缺任何一個就在載入設定檔當下直接失敗，
 * 避免測試跑到一半才因為環境變數缺失而報錯。
 */
const { TEST_BASE_URL, TEST_USERNAME, TEST_PASSWORD } = process.env;

/**
 * 直接錄製（codegen）的腳本裡，登入那一行是 page.goto('http://<固定IP>/login') 這種絕對網址、
 * 帳密也是寫死的字串，不會跟著 .env 換。這兩件事都改成在 tests/fixtures.ts 的 page fixture裡
 * 用 page.route() 在網路層攔截處理（IP 轉址 + 登入 API 帳密改寫），不用改任何錄製腳本文字，
 * 也不用 Chromium 的 --host-resolver-rules（那個只換得了連線目的地、換不了 Host 表頭，
 * 對方若靠 Host 判斷站台會導不過去）。細節見 tests/fixtures.ts 的註解。
 */

/**
 * playwright-report/ 是「這次執行」的官方 HTML 報表（見下方 reporter 設定裡的
 * html reporter）：每次 `playwright test` 都直接覆寫同一份，不跨執行累積、
 * 不用挑日期——單次快照，跟 test-runner 首頁看板用的 json reporter 同一個目的。
 * 要看跨執行的歷史趨勢，改看 allure-report/（Allure 官方單一報表，內建 History 趨勢圖，
 * 見 allure-results 底下不分日期、每次執行都往同一份裡累加）。
 */
const REPORT_DATE = new Date().toISOString().slice(0, 10); // YYYY-MM-DD，只給 test-results 的 outputDir 用
// 每次執行自己一個子資料夾（11-26）：Playwright 開跑先清空 outputDir，同一天共用 test-results/<日期> 時，
// 兩張工單同時跑會清掉對方的截圖／trace，或 Windows 上刪不掉被占用的檔直接 ENOTEMPTY 一支都沒跑。
// 放環境變數：config 在主程序和每個 worker 都會再載一次，worker 繼承環境，算出來的路徑才會一樣
process.env.PW_RUN_ID ||= `${new Date(Date.now() + 8 * 3600e3).toISOString().slice(11, 19).replace(/:/g, '')}_${process.pid}`;
const RUN_DIR = `./test-results/${REPORT_DATE}/${process.env.PW_RUN_ID}`;
// AI 用 Playwright MCP 實點畫面（12-18 使用者：要能事後看它做了什麼）：那個測試停在最後一步不會「通過／失敗」，
// 「失敗才保留」等於永遠不留，所以 MCP 執行時影片和 trace 全程錄，檔案在 test-results/_mcp-session/
const MCP_SESSION = process.env.PW_MCP_SESSION === '1';
const ALLURE_RESULTS_DIR = path.join(__dirname, 'allure-results');

// Dashboard 跑的（server.mjs 的 /api/run 會帶 RUNNER_RUN_ID）跟 VS Code／終端機直接跑的，
// json／html 報表分開放。2026-09-22 實測踩過：在 VS Code 直接重跑 1 支測試，因為沒帶
// RUNNER_RUN_ID、沒帶 PLAYWRIGHT_*_OUTPUT 環境變數，就用了跟 Dashboard 一樣的預設路徑，
// 把 Dashboard 的 last-run.json 和 playwright-report/ 整個蓋掉——Dashboard 從「3 失敗 13 通過」
// 變成「16 失敗 1 通過」（其餘 16 支被當成未執行補成失敗），「查看附件」也全部連不到。
// Allure（allure-results/）刻意不分：兩邊都照常累積進跨執行的歷史趨勢／熱力圖。
const IS_DASHBOARD_RUN = !!process.env.RUNNER_RUN_ID;
const DEFAULT_JSON_REPORT = IS_DASHBOARD_RUN
  ? paths.reports('last-run.json')
  : path.join(__dirname, `${RUN_DIR}-results.json`); // 11-27：跟 outputDir、html 並排，每次一份（以前固定 reports/last-run-external.json，誰最後跑完留誰的）
const DEFAULT_HTML_REPORT_DIR = IS_DASHBOARD_RUN
  ? path.join(__dirname, 'playwright-report')
  : path.join(__dirname, `${RUN_DIR}-html`); // 同上：html 報表開跑也會清，跟 outputDir 並排（不能放進 outputDir 裡，Playwright 會擋）

// 見下方 reporter 陣列的說明——用一般陣列组好再指派，避免 defineConfig 的 tuple 型別
// 推斷跟條件式 spread 搭在一起產生奇怪的型別錯誤。
const reporters: any[] = [
  ['list'],
  // resultsDir 不分日期、不清空，allure-results/ 會持續累積——跨執行的 Allure
  // 報表改由常駐的 `allure watch`（見 test-runner/server.mjs）即時盯著這個資料夾
  // 自動更新，不需要 Playwright 這邊自己再另外觸發一次 generate。
  ['allure-playwright', { resultsDir: ALLURE_RESULTS_DIR }],
  // 給 test-runner 首頁「當次執行結果」看板直接讀取用：不用事後回頭猜是哪次跑的，
  // 每次執行都覆寫同一份檔案，跑完當下這份就是「這次」的完整結果。
  // 預設路徑依 Dashboard／外部執行分流，見上方 IS_DASHBOARD_RUN 的說明。
  ['json', { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE || DEFAULT_JSON_REPORT }],
  // Playwright 官方 HTML 報表（含 trace/截圖/影片檢視器），支援以環境變數指定不同批次目錄保留歷史快照
  ['html', { outputFolder: process.env.PLAYWRIGHT_HTML_OUTPUT_DIR || DEFAULT_HTML_REPORT_DIR, open: 'never' }],
];
// Dashboard 選腳本右側的即時執行列表用——只有從 Dashboard 按執行時（server.mjs 的
// /api/run 會設定 RUNNER_RUN_ID 環境變數）才加進來，不然連你在 VS Code 或終端機直接
// 跑測試都會多載入這支 reporter。見 封存/test-runner/dashboard-reporter.cjs 的說明（Dashboard 已停用）。
if (process.env.RUNNER_RUN_ID) {
  reporters.push([path.join(__dirname, '封存', 'test-runner', 'dashboard-reporter.cjs')]);
}

const missing = [
  !TEST_BASE_URL && 'TEST_BASE_URL',
  !TEST_USERNAME && 'TEST_USERNAME',
  !TEST_PASSWORD && 'TEST_PASSWORD',
].filter(Boolean);

if (missing.length) {
  throw new Error(
    `缺少環境變數：${missing.join(', ')}，請先在 .env 設定後再執行測試。`
  );
}

export default defineConfig<TestOptions>({
  testDir: './tests',
  timeout: 240000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // 預設 1：直接 npx playwright test 不會意外平行。唯讀測試要平行時由呼叫端指定（run_round.mjs --workers、Dashboard 模組間分行程）。
  workers: 1,
  // Playwright Test Agents 用的 MCP 伺服器（.mcp.json 設 PW_MCP_SESSION=1）寫到自己的資料夾：
  // 它會一直開著 trace/影片檔，跟一般執行共用同一個資料夾的話，一般執行開始時要清空資料夾，
  // 在 Windows 上刪不掉被占用的檔案，整個卡住、沒有任何輸出（2026-10-02 實測）。
  outputDir: MCP_SESSION ? './test-results/_mcp-session' : RUN_DIR,
  reporter: reporters,
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('')`. 統一從 .env 的 TEST_BASE_URL 讀入 */
    baseURL: TEST_BASE_URL,

    // 2026-08-18 發現原本設成 'on-first-retry' 但這個專案 retries: 0（不重試），
    // 兩者湊在一起等於「只有永遠不會發生的情況才錄」，trace 形同虛設。改成
    // retain-on-failure：跟下面 screenshot/video 同一套邏輯，每支測試都先錄，
    // 通過就丟掉、失敗才保留，失敗時才會真的有 trace.zip 可以用 Trace Viewer
    // 一步一步回放每個動作當下的畫面/DOM/網路，不是只有最後一張失敗截圖。
    trace: MCP_SESSION ? 'on' : 'retain-on-failure',

    /* 帳密統一從 .env 讀入，測試檔透過 fixture（{ username, password }）取得 */
    username: TEST_USERNAME,
    password: TEST_PASSWORD,

    // 僅在測試失敗時自動截圖
    screenshot: 'only-on-failure',
    // 僅在測試失敗時自動錄影
    video: MCP_SESSION ? 'on' : 'retain-on-failure',
    // AI 用 MCP 操作時，點到被蓋住的東西 5 秒就報錯，它才能換方法；不設的話會無限等，後面整個卡死
    actionTimeout: MCP_SESSION ? 5000 : 0,
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      // AI 產生的試驗測試（tests/specs/）由下面兩個 project 負責，這裡排除，
      // 避免 Dashboard 跑全部腳本時把它們用「沒有登入狀態」的方式也跑一次。
      testIgnore: /[\\/]tests[\\/]specs[\\/]/,
    },

    // ── Playwright Test Agents 比較試驗（feature/playwright-agents-trial）──
    // agents-setup 只登入一次存登入狀態，agents-trial 的測試直接沿用，測試檔不用寫登入。
    {
      name: 'agents-setup',
      testMatch: /[\\/]tests[\\/]specs[\\/]auth\.setup\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'agents-trial',
      testMatch: /[\\/]tests[\\/]specs[\\/].+\.spec\.ts/,
      dependencies: ['agents-setup'],
      // 絕對路徑：測試執行時工作目錄會被切到測試檔所在資料夾（autoChdirToTestFile），相對路徑會找錯地方
      use: { ...devices['Desktop Chrome'], storageState: path.join(__dirname, 'playwright', '.auth', 'agents-admin.json') },
    },



    /*{
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },*/

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Run your local dev server before starting the tests */
  // webServer: {
  //   command: 'npm run start',
  //   url: 'http://localhost:3000',
  //   reuseExistingServer: !process.env.CI,
  // },
});