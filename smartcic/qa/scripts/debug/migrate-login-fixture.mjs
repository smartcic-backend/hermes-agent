// 一次性（但可重複執行、具冪等性）程式：把 codegen 錄製腳本裡「寫死的登入網址／帳密」，
// 改成吃 tests/fixtures.ts 提供的 username/password fixture ＋ 相對路徑導向（走 baseURL）。
// 只動「開頭登入那幾行」，其餘操作步驟完全不碰，不需要手動一支一支改。
//
// 用法：node scripts/debug/migrate-login-fixture.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../lib/paths.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const TESTS_DIR = path.join(ROOT, 'tests');

function readEnvValue(name) {
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return null;
  const txt = fs.readFileSync(envFile, 'utf8');
  const m = txt.match(new RegExp(`^${name}=(.*)$`, 'm'));
  return m ? m[1].trim() : null;
}

const RECORDED_HOST = readEnvValue('TEST_RECORDED_HOST');
if (!RECORDED_HOST) {
  console.error('[migrate-login-fixture] .env 找不到 TEST_RECORDED_HOST，無法判斷錄製腳本裡寫死的登入網址，中止。');
  process.exit(1);
}

const gotoRe = new RegExp(`page\\.goto\\('http://${RECORDED_HOST.replace(/\./g, '\\.')}(/[^']*)?'\\)`);
// 要求引號內至少 1 個字元：codegen 錄製常見「click → fill('') → press CapsLock → fill('admin')」
// 這種中途空字串的雜訊步驟，若用 [^']* 會讓非 global 的 replace 誤中那個空字串、放過真正的帳密那行。
const accountFillRe = /(getByRole\('textbox',\s*\{\s*name:\s*'Account'\s*\}\)\.fill\()'[^']+'(\))/;
const passwordFillRe = /(getByRole\('textbox',\s*\{\s*name:\s*'Password'\s*\}\)\.fill\()'[^']+'(\))/;
const importRe = /import \{ test, expect \} from '@playwright\/test';/;
const signatureRe = /test\('test', async \(\{ page \}\) =>/;

function walk(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      walk(full, results);
    } else if (entry.name.endsWith('.spec.ts')) {
      results.push(full);
    }
  }
  return results;
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function relForLog(f) {
  return toPosix(path.relative(ROOT, f));
}

const files = walk(TESTS_DIR);
let changed = 0;
let skippedNoLogin = 0;
let skippedAlreadyMigrated = 0;
const warnings = [];

for (const file of files) {
  const original = fs.readFileSync(file, 'utf8');

  if (!gotoRe.test(original)) {
    skippedNoLogin++;
    continue; // 不是這種寫死登入網址的錄製腳本（例如 login/ 底下手寫的驗證測試），不動
  }
  if (!importRe.test(original)) {
    skippedAlreadyMigrated++; // import 已經不是預設樣式，八成是先前跑過這支程式了
    continue;
  }

  let content = original;

  let fixturesImportPath = toPosix(path.relative(path.dirname(file), path.join(TESTS_DIR, 'fixtures')));
  if (!fixturesImportPath.startsWith('.')) fixturesImportPath = './' + fixturesImportPath;
  content = content.replace(importRe, `import { test, expect } from '${fixturesImportPath}';`);

  if (signatureRe.test(content)) {
    content = content.replace(signatureRe, `test('test', async ({ page, username, password }) =>`);
  } else {
    warnings.push(`${relForLog(file)}：測試函式簽名不是預期的 async ({ page }) =>，簽名沒自動加 username/password，要手動補`);
  }

  content = content.replace(gotoRe, (_m, p1) => `page.goto('${p1 || '/'}')`);

  if (accountFillRe.test(content)) content = content.replace(accountFillRe, '$1username$2');
  else warnings.push(`${relForLog(file)}：找不到 Account 欄位的 fill()，帳號沒換成 fixture`);

  if (passwordFillRe.test(content)) content = content.replace(passwordFillRe, '$1password$2');
  else warnings.push(`${relForLog(file)}：找不到 Password 欄位的 fill()，密碼沒換成 fixture`);

  fs.writeFileSync(file, content, 'utf8');
  changed++;
}

console.log(`共掃描 ${files.length} 支 *.spec.ts`);
console.log(`改寫：${changed} 支`);
console.log(`不是錄製登入開頭、跳過：${skippedNoLogin} 支`);
if (skippedAlreadyMigrated) console.log(`看起來已經改過、跳過：${skippedAlreadyMigrated} 支`);
if (warnings.length) {
  console.log('\n⚠ 警告（需要人工檢查的檔案）：');
  warnings.forEach((w) => console.log('  - ' + w));
}
