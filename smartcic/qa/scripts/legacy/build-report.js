const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { injectBackButton } = require('../inject-back-button');

const { ROOT } = require('../lib/paths.cjs');
const ALLURE_RESULTS_DIR = path.join(ROOT, 'allure-results');
const ALLURE_REPORT_DIR = path.join(ROOT, 'allure-report');

// 手動一次性重新產生 Allure 報表用的工具。平常測試跑完不需要手動跑這支——
// test-runner/server.mjs 會啟動常駐的 `allure watch`，即時盯著 allure-results/
// 自動更新報表。這支只有在沒有跑 watch（例如只是想很快看一眼目前的結果）時
// 才需要手動執行；跟 watch 同時對同一個 allure-report/ 動手會互相打架
// （這支會整個資料夾砍掉重生，watch 的即時伺服器正服務著同一份資料夾），
// 兩者不要同時跑。
//
// allure-results/ 不清空、不分日期，讓 watch 隨時能重新掃描重建狀態
// （watch 啟動時會整包重讀一次 resultsDir）。
function generateReport() {
  if (!fs.existsSync(ALLURE_RESULTS_DIR) || fs.readdirSync(ALLURE_RESULTS_DIR).length === 0) {
    console.log('尚無 Allure 結果可產生報表，先跑一次測試。');
    return;
  }
  console.log(`產生 Allure 報表 -> ${ALLURE_REPORT_DIR}`);
  // 這個 `allure` 套件的 generate 指令不吃 --clean，所以先手動清掉舊的輸出資料夾，
  // 再 generate。
  fs.rmSync(ALLURE_REPORT_DIR, { recursive: true, force: true });
  const cli = path.join(ROOT, 'node_modules', 'allure', 'cli.js');
  execSync(`node "${cli}" generate "${ALLURE_RESULTS_DIR}" -o "${ALLURE_REPORT_DIR}"`, {
    cwd: ROOT,
    stdio: 'inherit',
  });
  injectBackButton(path.join(ALLURE_REPORT_DIR, 'index.html'));
}

module.exports = { buildReports: generateReport };

if (require.main === module) {
  generateReport();
}
