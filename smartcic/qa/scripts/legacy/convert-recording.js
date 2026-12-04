// 把 Playwright codegen 直接錄出的 .ts 腳本，去掉開頭的登入步驟、換成專案共用的
// authedPage fixture，存成可以直接放進 tests/ 底下執行的 spec 檔——純規則比對，
// 不呼叫任何 AI/LLM。前提是輸入檔案本身已經是合法的 TypeScript（用 Playwright
// codegen 錄製，不是 Python）；語法轉換不是這支腳本要處理的問題。
//
// 用法：
//   node scripts/legacy/convert-recording.js --in <錄製檔路徑> --out <tests/xxx/yyy.spec.ts>
//   node scripts/legacy/convert-recording.js --in a.ts --out tests/foo/bar.spec.ts --dry-run
'use strict';

const fs = require('fs');
const path = require('path');

const { ROOT } = require('../lib/paths.cjs');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') { out.dryRun = true; continue; }
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const val = argv[i + 1];
      out[key] = val;
      i++;
    }
  }
  return out;
}

// 登入步驟的識別規則——只認這幾種，寧可漏抓（留在檔案裡讓人手動刪）也不要抓錯。
// 對應 tests/fixtures.ts 裡 authedPage fixture 實際做的事：
//   1. page.goto('.../login')
//   2. 填 Account/帳號、Password/密碼 這兩個 textbox（click 或 fill 都算）
//   3. 按名稱含 Login/登入 的按鈕
function isLoginStatement(stmt) {
  const s = stmt.replace(/\s+/g, ' ').trim();
  if (/\.goto\(\s*[`'"][^`'"]*\/login[^`'"]*[`'"]/.test(s)) return true;
  if (/getByRole\(\s*['"]textbox['"]\s*,\s*\{\s*name:\s*(['"][^'"]*(Account|帳號|Password|密碼)[^'"]*['"]|\/[^/]*(Account|帳號|Password|密碼)[^/]*\/)/i.test(s)) return true;
  if (/getByRole\(\s*['"]button['"]\s*,\s*\{\s*name:\s*['"][^'"]*(Login|登入)[^'"]*['"]/i.test(s)) return true;
  return false;
}

// 把一段程式碼依「頂層分號」切成一個個敘述（statement），正確處理巢狀括號跟字串，
// 不會被字串裡的分號或括號裡的分號誤判。
function splitStatements(code) {
  const statements = [];
  let depth = 0;
  let current = '';
  let inString = null; // null 或 目前字串使用的引號字元
  let escaped = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    current += ch;

    if (inString) {
      if (escaped) { escaped = false; }
      else if (ch === '\\') { escaped = true; }
      else if (ch === inString) { inString = null; }
      continue;
    }
    if (ch === '\'' || ch === '"' || ch === '`') { inString = ch; continue; }
    if (ch === '(' || ch === '{' || ch === '[') { depth++; continue; }
    if (ch === ')' || ch === '}' || ch === ']') { depth--; continue; }
    if (ch === ';' && depth === 0) {
      statements.push(current);
      current = '';
    }
  }
  if (current) statements.push(current);
  return statements;
}

// 找出 test('...', async ({ page }) => { ... }) 這種區塊，把 { page } 換成
// { authedPage: page }，並移除函式本體「開頭那段連續的登入敘述」。
// 只處理最單純、最常見的 { page } 參數寫法——其餘寫法（例如已經自訂過 fixture）
// 一律跳過不動，避免誤判。
function convertBody(source) {
  const paramPattern = /(async\s*\(\s*\{\s*)page(\s*\}\s*\)\s*=>\s*\{)/g;
  let removedTotal = 0;
  let matchedAny = false;

  // 逐一找出每個 async ({ page }) => { 的起點，手動找到對應的結尾大括號，
  // 因為函式本體裡也有大括號巢狀，不能只靠 regex 抓到結尾。
  let result = '';
  let cursor = 0;
  let m;
  paramPattern.lastIndex = 0;
  while ((m = paramPattern.exec(source))) {
    matchedAny = true;
    const bodyStart = paramPattern.lastIndex; // 函式本體開頭大括號之後
    // 從 bodyStart 往後找對應的結尾 }，用深度計數（同樣要跳過字串內容）
    let depth = 1;
    let i = bodyStart;
    let inString = null;
    let escaped = false;
    for (; i < source.length && depth > 0; i++) {
      const ch = source[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === inString) inString = null;
        continue;
      }
      if (ch === '\'' || ch === '"' || ch === '`') { inString = ch; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
    }
    const bodyEnd = i - 1; // 對應的結尾 } 的位置
    const body = source.slice(bodyStart, bodyEnd);

    const statements = splitStatements(body);
    let firstNonLoginIdx = 0;
    while (firstNonLoginIdx < statements.length && !statements[firstNonLoginIdx].trim()) firstNonLoginIdx++;
    let cut = firstNonLoginIdx;
    while (cut < statements.length && isLoginStatement(statements[cut])) cut++;
    removedTotal += (cut - firstNonLoginIdx);
    const kept = statements.slice(cut).join('');

    result += source.slice(cursor, m.index);
    result += m[1] + 'authedPage: page' + m[2];
    result += (cut > firstNonLoginIdx
      ? '\n    // authedPage 已完成登入，原始錄製中的登入步驟已由 scripts/legacy/convert-recording.js 自動移除\n'
      : '') + kept;
    cursor = bodyEnd; // 從結尾 } 開始繼續（保留這個 }）
    paramPattern.lastIndex = bodyEnd;
  }
  result += source.slice(cursor);

  return { code: result, removedTotal, matchedAny };
}

function replaceImport(source, outFile) {
  const outDir = path.dirname(path.resolve(ROOT, outFile));
  const fixturesPath = path.resolve(ROOT, 'tests', 'fixtures');
  let rel = path.relative(outDir, fixturesPath).split(path.sep).join('/');
  if (!rel.startsWith('.')) rel = './' + rel;

  const importPattern = /import\s*\{\s*test\s*,\s*expect\s*\}\s*from\s*['"]@playwright\/test['"]\s*;?/;
  if (importPattern.test(source)) {
    return source.replace(importPattern, `import { test, expect } from '${rel}';`);
  }
  // 找不到標準的 import 寫法就在最前面補一行，不動原本內容
  return `import { test, expect } from '${rel}';\n\n${source}`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.in || !args.out) {
    console.error('用法：node scripts/legacy/convert-recording.js --in <錄製檔路徑> --out <tests/xxx/yyy.spec.ts> [--dry-run]');
    process.exit(1);
  }

  const inPath = path.resolve(process.cwd(), args.in); // layout-ok: --in 是使用者在命令列給的路徑，照執行位置解
  if (!fs.existsSync(inPath)) {
    console.error(`找不到輸入檔案：${inPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(inPath, 'utf8');
  const { code: withoutLogin, removedTotal, matchedAny } = convertBody(raw);
  const final = replaceImport(withoutLogin, args.out);

  if (!matchedAny) {
    console.warn('警告：沒有找到 `async ({ page }) => { ... }` 這種標準寫法，檔案內容原樣保留（只換了 import），請手動確認登入步驟。');
  } else if (removedTotal === 0) {
    console.warn('警告：有找到測試函式，但開頭沒有偵測到任何登入步驟——可能登入步驟寫法跟預期不同，或這支腳本本來就不含登入，請手動確認。');
  } else {
    console.log(`已移除 ${removedTotal} 個登入相關敘述，換成 authedPage fixture。`);
  }

  if (args.dryRun) {
    console.log('--- dry-run，以下是轉換後內容（未寫入檔案）---');
    console.log(final);
    return;
  }

  const outPath = path.resolve(ROOT, args.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, final, 'utf8');
  console.log(`已寫入：${path.relative(ROOT, outPath)}`);
}

main();
