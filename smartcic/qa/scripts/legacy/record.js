// 直接開瀏覽器錄製，錄完就是能被 dashboard 重複執行的測試——跟 `npm run guide` 的
// 「探索」模式不一樣（那個存進 tests/_exploratory/，事後還要手動搬、手動整理成正式格式）。
// 這裡固定用 --target=playwright-test（Playwright codegen 的預設值，錄出來就是
// test('...', async ({ page }) => {...}) 這種 Playwright Test 格式，不是自己開瀏覽器
// 的獨立腳本），輸出檔名也固定補上 .spec.ts，存到指定模組資料夾底下，兩件事都不用
// 使用者自己記得，也就不會再發生「錄成 .ts 忘記改副檔名」這種問題。
//
// 用法：
//   node scripts/legacy/record.js <模組資料夾>/<檔名> [起始網址]
//   例如：node scripts/legacy/record.js FW規則檢視/08新腳本
//        node scripts/legacy/record.js FW規則檢視/08新腳本 http://10.11.233.86/login
// 起始網址沒給的話，用 .env 的 TEST_BASE_URL。
'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const { ROOT } = require('../lib/paths.cjs');
const ENV_PATH = path.join(ROOT, '.env');
const TESTS_DIR = path.join(ROOT, 'tests');

function readEnvBaseUrl() {
  if (!fs.existsSync(ENV_PATH)) return '';
  for (const line of fs.readFileSync(ENV_PATH, 'utf-8').split('\n')) {
    const m = line.match(/^TEST_BASE_URL=(.*)$/);
    if (m) return m[1].trim();
  }
  return '';
}

function main() {
  const [rawTarget, rawUrl] = process.argv.slice(2);
  if (!rawTarget) {
    console.error('用法：node scripts/legacy/record.js <模組資料夾>/<檔名> [起始網址]');
    console.error('例如：node scripts/legacy/record.js FW規則檢視/08新腳本');
    process.exit(1);
  }

  const baseUrl = rawUrl || readEnvBaseUrl();
  if (!baseUrl) {
    console.error('沒有指定起始網址，.env 裡也沒有 TEST_BASE_URL，請至少擇一提供。');
    process.exit(1);
  }

  const relPath = rawTarget.replace(/\\/g, '/').replace(/\.spec\.ts$|\.ts$/i, '') + '.spec.ts';
  if (relPath.split('/').some((seg) => seg === '..' || seg === '')) {
    console.error('檔案路徑不合法');
    process.exit(1);
  }
  const target = path.resolve(TESTS_DIR, ...relPath.split('/'));
  if (!target.startsWith(TESTS_DIR)) {
    console.error('檔案路徑不合法（超出 tests/ 範圍）');
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });

  console.log(`\n=== 開啟瀏覽器錄製，操作完關閉瀏覽器視窗即可結束 ===`);
  console.log(`存檔位置：${path.relative(ROOT, target)}\n`);
  try {
    execSync(
      `npx playwright codegen "${baseUrl}" --target=playwright-test --output="${target}"`,
      { cwd: ROOT, stdio: 'inherit' }
    );
  } catch {
    // 使用者關掉錄製視窗時 codegen 也可能回非 0 exit code，不代表出錯
  }

  if (fs.existsSync(target)) {
    console.log('\n=== 套用 selector 規則清理（config/selector-rules.json）===');
    try {
      execSync(
        `node "${path.join(__dirname, 'postprocess-selectors.js')}" "${path.relative(ROOT, target)}"`,
        { cwd: ROOT, stdio: 'inherit' }
      );
    } catch {
      // 規則檔本身寫錯（例如 JSON 壞掉）才會丟例外；不擋錄製結果，讓人還是拿得到原始檔案
      console.log('（selector 規則套用失敗，已保留未套用規則的原始錄製內容，請檢查 config/selector-rules.json）');
    }

    console.log(`\n=== 完成，已存成正式測試：${path.relative(ROOT, target)} ===`);
    console.log('可以直接在 dashboard 的「選腳本」裡看到並執行。');
  } else {
    console.log('\n=== 沒有產生檔案（錄製視窗可能還沒操作就關掉了） ===');
  }
}

main();
