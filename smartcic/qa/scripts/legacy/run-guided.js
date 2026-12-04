// 互動式引導：依序完成「填帳密設定 → 選模組 → 選腳本 → 執行」，
// 讓不熟悉這個專案的人不用自己去開 .env 檔手動編輯，改成用問答輸入。
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { execSync } = require('child_process');

// readline/promises 的 question() 在非互動式（管線）輸入下，第二次以後會遺失資料，
// 改用傳統 callback 版 readline 包一層 Promise，兩種輸入方式都能正常運作。
function question(rl, query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

const { ROOT } = require('../lib/paths.cjs');
const ENV_PATH = path.join(ROOT, '.env');
const TESTS_DIR = path.join(ROOT, 'tests');
const EXPLORATORY_DIR = path.join(ROOT, 'tests', '_exploratory');
const ENV_KEYS = ['TEST_BASE_URL', 'TEST_USERNAME', 'TEST_PASSWORD', 'TEST_MODULE', 'TEST_RETRIES'];

function readEnvValues() {
  const values = {};
  if (fs.existsSync(ENV_PATH)) {
    for (const line of fs.readFileSync(ENV_PATH, 'utf-8').split('\n')) {
      const match = line.match(/^([A-Z_]+)=(.*)$/);
      if (match) values[match[1]] = match[2].trim();
    }
  }
  return values;
}

function writeEnvValues(values) {
  const lines = ENV_KEYS.map((key) => `${key}=${values[key] ?? ''}`);
  fs.writeFileSync(ENV_PATH, lines.join('\n') + '\n', 'utf-8');
}

async function ask(rl, label, defaultValue, hint) {
  const suffix = hint ?? (defaultValue ? '（Enter 沿用目前值）' : '');
  const answer = await question(rl, `${label}${suffix}：`);
  return answer.trim() || defaultValue || '';
}

function listModules() {
  return fs
    .readdirSync(TESTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'pages' && entry.name !== '_exploratory')
    .map((entry) => entry.name)
    .filter((name) => listSpecs(name).length > 0);
}

function listSpecs(moduleName) {
  const dir = path.join(TESTS_DIR, moduleName);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.spec.ts') && name !== 'seed.spec.ts');
}

async function chooseFromList(rl, title, options, { allowAll = true } = {}) {
  console.log(`\n${title}`);
  options.forEach((option, i) => console.log(`  ${i + 1}) ${option}`));
  if (allowAll) console.log('  0) 全部一起跑');
  const answer = await question(rl, '請輸入編號：');
  const index = Number(answer.trim());
  const minIndex = allowAll ? 0 : 1;
  if (!Number.isInteger(index) || index < minIndex || index > options.length) {
    console.log('輸入無效，請重新輸入。');
    return chooseFromList(rl, title, options, { allowAll });
  }
  return index === 0 ? null : options[index - 1];
}

async function chooseMode(rl) {
  console.log('\n=== 今天要做什麼？ ===');
  console.log('  1) 跑現有測試腳本（正式流程：選模組 → 選腳本 → 執行 → 報表）');
  console.log('  2) 模糊測試／探索（還沒有正式腳本，先錄一段操作存成參考腳本，之後再整理成正式測試）');
  const answer = await question(rl, '請輸入編號：');
  const index = Number(answer.trim());
  if (index !== 1 && index !== 2) {
    console.log('輸入無效，請重新輸入。');
    return chooseMode(rl);
  }
  return index;
}

async function runExistingTests(rl, retries) {
  const modules = listModules();
  if (modules.length === 0) {
    console.error('tests/ 底下找不到任何模組（含 .spec.ts 的資料夾），無法繼續。');
    process.exit(1);
  }
  const chosenModule = await chooseFromList(rl, '=== 選擇要測試的模組 ===', modules);

  let target;
  if (chosenModule === null) {
    target = 'tests';
  } else {
    const specs = listSpecs(chosenModule);
    const chosenSpec = await chooseFromList(rl, `=== 選擇「${chosenModule}」底下要跑的腳本 ===`, specs);
    target = chosenSpec ? `tests/${chosenModule}/${chosenSpec}` : `tests/${chosenModule}`;
  }
  rl.close();

  console.log(`\n=== 執行：${target} ===\n`);
  const retriesFlag = retries ? ` --retries=${retries}` : '';
  try {
    // 不要加 --reporter=list：那會整組覆蓋掉 config 裡的 reporter 陣列，
    // 連帶讓 blob 報表與自動合併機制失效（config 裡本來就有 list 可以看終端機進度）。
    execSync(`npx playwright test "${target}" --project=chromium${retriesFlag}`, {
      cwd: ROOT,
      stdio: 'inherit',
    });
  } catch (e) {
    // 有測試失敗時 execSync 會丟非 0 exit code，但報表一樣會產生，不算腳本本身出錯
  }

  const today = new Date().toISOString().slice(0, 10);
  console.log('\n=== 完成 ===');
  console.log(`報表位置：playwright-report/${today}/index.html`);
  console.log('報表索引：playwright-report/index.html');
}

async function recordExploratory(rl, baseUrl) {
  fs.mkdirSync(EXPLORATORY_DIR, { recursive: true });
  const existingRecordings = fs.readdirSync(EXPLORATORY_DIR).filter((name) => name.endsWith('.spec.ts'));

  if (existingRecordings.length > 0) {
    const choice = await chooseFromList(
      rl,
      '=== 已經有錄過的參考腳本，要用現成的還是重新錄一份？ ===',
      ['用現成的', '錄一份新的'],
      { allowAll: false }
    );
    if (choice === '用現成的') {
      const chosenFile = await chooseFromList(rl, '=== 選擇要用哪一份 ===', existingRecordings, { allowAll: false });
      rl.close();
      const target = path.join(EXPLORATORY_DIR, chosenFile);
      console.log('\n=== 完成（沿用現有錄製檔，沒有重新錄製）===');
      console.log(`參考腳本位置：${path.relative(ROOT, target)}`);
      return;
    }
  }

  const defaultName = `explore-${Date.now()}.spec.ts`;
  const fileName = await ask(
    rl,
    '參考腳本要存成什麼檔名？（存在 tests/_exploratory/ 底下）',
    defaultName,
    `（Enter 用預設檔名 ${defaultName}）`
  );
  const target = path.join(EXPLORATORY_DIR, fileName.endsWith('.spec.ts') ? fileName : `${fileName}.spec.ts`);
  rl.close();

  console.log(`\n=== 開啟瀏覽器錄製，操作完關閉瀏覽器視窗即可結束 ===`);
  console.log(`（這份只是探索用的參考腳本，之後要正式納入測試需另外整理成 tests/<模組>/*.spec.ts）\n`);
  try {
    execSync(
      `npx playwright codegen "${baseUrl}" --target=playwright-test --output="${target}"`,
      { cwd: ROOT, stdio: 'inherit' }
    );
  } catch (e) {
    // 使用者關掉錄製視窗時 codegen 也可能回非 0 exit code，不代表出錯
  }

  console.log('\n=== 完成 ===');
  console.log(`參考腳本位置：${path.relative(ROOT, target)}`);
}

async function main() {
  const existing = readEnvValues();
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  console.log('=== 測試前置設定 ===');
  const baseUrl = await ask(rl, '測試網址 (TEST_BASE_URL)', existing.TEST_BASE_URL);
  const username = await ask(rl, '帳號 (TEST_USERNAME)', existing.TEST_USERNAME);
  const password = await ask(rl, '密碼 (TEST_PASSWORD)', existing.TEST_PASSWORD);
  const retries = await ask(rl, '失敗時要重試幾次？（不確定就直接 Enter，用專案預設值）', existing.TEST_RETRIES);

  writeEnvValues({
    TEST_BASE_URL: baseUrl,
    TEST_USERNAME: username,
    TEST_PASSWORD: password,
    TEST_MODULE: existing.TEST_MODULE || '',
    TEST_RETRIES: retries,
  });
  console.log('已更新 .env，之後重跑這個精靈會自動帶出這次填的值。');

  const mode = await chooseMode(rl);
  if (mode === 1) {
    await runExistingTests(rl, retries);
  } else {
    await recordExploratory(rl, baseUrl);
  }
}

main();
