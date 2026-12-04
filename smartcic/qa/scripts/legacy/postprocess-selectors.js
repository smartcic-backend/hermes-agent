// 對剛用 Playwright codegen 錄好的 .spec.ts 做規則式清理：已知一定會壞掉的
// selector pattern（動態 class、寫死日期字串等）自動改寫成穩定寫法；規則沒把握
// 自動判斷對錯的（例如 accessible name 帶流水號、固定索引 .nth()），只在該行
// 後面加一則 TODO 註解交人工複查，不會亂猜著自動改，避免把原本沒問題的 selector
// 改壞。
//
// 純規則比對（逐行套用 regex），不呼叫任何 AI/LLM，作法跟
// scripts/legacy/convert-recording.js 一致，方便維護的人不用學兩套邏輯。
//
// 規則定義在 config/selector-rules.json，新增/調整規則改那份檔案即可，
// 不用碰這支程式本身。
//
// 用法：
//   node scripts/legacy/postprocess-selectors.js <tests/xxx/yyy.spec.ts> [--dry-run]
//   node scripts/legacy/postprocess-selectors.js --all [--dry-run]
//
// --all：規則檔（config/selector-rules.json）只在「錄製當下」被 record.js
// 自動套用一次；規則檔本身會隨時間持續長大（新遇到的脆弱 pattern 就加一條），
// 但舊腳本錄完之後不會自己回頭補套新規則，久了規則跟腳本就會兜不起來。
// --all 把 tests/ 底下所有 .spec.ts 重新跑一次目前最新的規則，補齊舊腳本漏掉
// 的自動修正／複查標記；規則本身是 regex-replace/flag-only 兩種都設計成
// 重複套用不會累加或壞掉（flag-only 套用前會檢查註解是否已存在，regex-replace
// 改寫後就不會再命中同一條 pattern），所以可以放心定期整批重跑，不用擔心
// 對已經處理過的行重複套用出錯。建議時機：改完 selector-rules.json 之後。
'use strict';

const fs = require('fs');
const path = require('path');

const { ROOT, paths } = require('../lib/paths.cjs');
const RULES_PATH = paths.config('selector-rules.json');
const TESTS_DIR = path.join(ROOT, 'tests');

function findAllSpecFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findAllSpecFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.spec.ts')) {
      results.push(full);
    }
  }
  return results;
}

function loadRules() {
  const raw = fs.readFileSync(RULES_PATH, 'utf8');
  const rules = JSON.parse(raw);
  if (!Array.isArray(rules)) {
    throw new Error(`${path.relative(ROOT, RULES_PATH)} 內容必須是陣列`);
  }
  return rules;
}

// 逐行套用規則。刻意用「逐行」而不是整份檔案一次比對，是因為 codegen 錄出來的
// 每個操作固定是一行一句，逐行處理可以確保 replace 只影響單一敘述，不會不小心
// 跨行吃掉不相干的程式碼；代價是如果之後手動把某個 locator 拆成多行寫，規則就
// 比對不到了——遇到這種手動格式化過的檔案，改用 --dry-run 確認一下比對結果。
function applyRulesToLine(line, rules, warnings, lineNo) {
  let result = line;
  for (const rule of rules) {
    if (rule.type === 'row-scope-insert') continue; // 這個 type 需要看前一行，另外在 applyRowScopeInsertion 處理，不走逐行迴圈
    if (rule.type === 'truncate-name-to-prefix-regex') continue; // 這個 type 的實際邏輯在 applyNumericNameHandling，這裡只是文件用途，不走逐行迴圈
    const re = new RegExp(rule.pattern, rule.flags ?? 'g');
    if (!re.test(result)) continue;

    if (rule.type === 'regex-replace') {
      result = result.replace(new RegExp(rule.pattern, rule.flags ?? 'g'), rule.replace);
      warnings.push({ lineNo, kind: 'fix', id: rule.id });
    } else if (rule.type === 'flag-only') {
      if (!result.includes(rule.comment)) {
        result = `${result}  ${rule.comment}`;
        warnings.push({ lineNo, kind: 'flag', id: rule.id });
      }
    } else {
      throw new Error(`未知的規則 type：${rule.type}（規則 id: ${rule.id}）`);
    }
  }
  return result;
}

// 2026-09-09：description 撞名按鈕的「插入 row scope」——這個轉換需要看「前一行」的
// 內容才能判斷，跟上面逐行 regex 的模型不一樣（一次只看一行），所以獨立寫成一個函式，
// 不硬塞進 selector-rules.json 的逐行規則格式。在 selector-rules.json 裡對應的規則
// entry（type: "row-scope-insert"）只放說明文件用，實際判斷邏輯在這裡。
//
// 判斷條件（跟使用者討論定案，兩者都成立才自動插入）：
//   1. 目前這一行符合「description 撞名按鈕」特徵：page.getByRole('button', { ...
//      description: '...' }) ——跟 flag-tooltip-description-locator 同一種 pattern。
//   2. 往前最多兩行內，能找到一行是 getByText('...').click() 這種純文字點擊（不是
//      getByRole('button'|'link'...) 這種有語意角色的控制項）——這是「點一下識別文字
//      看清楚在操作哪筆資料」的訊號，不是「觸發功能」。往前找兩行是因為常見的錄製
//      習慣會連點兩次識別欄位（例如先點申請序號、再點申請說明），第一行不一定能用
//      （例如含括號等正則特殊字元），第二行才是真正安全能用的識別字。
//
// 2026-09-11 跟使用者討論後放寬：原本 getByText(...) 後面只要接 .first()/.nth() 就整個
// 跳過不當識別字候選，因為沒辦法分辨這是「同一列裡好幾個欄位剛好顯示同樣文字」（安全，
// 像機房地點管理的「H94601恆春次線機房」、作業系統管理的「Juniper」——同一筆資料自己
// 欄位重複，不影響 row scope 的唯一性）還是「不同列剛好有同名資料」（不安全，用來當
// row scope 會同時比對到好幾列）。這兩種情況原始碼長得一模一樣，工具本來就無法分辨，
// 過去選擇保守跳過。使用者明確決定改成人工在錄製當下就避開「不同列同名資料」這個情境
// （錄製前用畫面上的搜尋框確認一下識別文字在整張表格裡是不是唯一），把這個判斷責任
// 從工具轉移到錄製當下的人工把關，因此放寬：.first()/.nth() 後面接 .click() 也視為
// 有效的識別字候選，不再跳過。
// 兩者都成立，才把找到的 getByText() 文字當成 row 識別字，插入
// page.getByRole('row', { name: /識別文字/ }) 這層 scope。這是「新增」一層 scope，
// 不刪除、不改動任何原本的行——就算判斷錯了（前一行文字其實不是真正的識別碼），
// 頂多是 row 找不到、測試清楚失敗在那一行，不會悄悄產生邏輯錯誤但看似通過的結果。
//
// 2026-09-11：原本插入的是 /識別字/ 這種 JS 正則「字面量」，識別字裡只要帶
// 正則特殊字元（`.`「10.0.0.1」、`(` `)`「bingweiwu(吳炳緯)」、`/`「新增SMR1/SMR2」…）
// 就有兩種壞法：可能直接弄壞字面量語法（`/` 提前截斷），也可能語法沒壞但語意跑掉
// （`(` `)` 在正則裡是分組，不是字面上的括號，比對結果不等於使用者以為的字面括號）。
// 一直靠「列出已知會壞的字元清單」在補洞，每踩到一種新的字元就要再加一條，治標不治本。
//
// 改成插入純字串（{ name: '識別字' }）而不是正則字面量，從根本避開整類問題：
// Playwright 的 accessible name 對字串本身就是不分大小寫、忽略多餘空白的子字串比對，
// 跟原本 /識別字/ 這種非 exact 正則的比對寬鬆程度一致，不需要正則就能達到同樣效果。
// 字串字面量唯一真的會壞語法的字元只剩單引號（就是拿來當字串邊界的那個字元）跟
// 反斜線，這兩個直接 escape 掉即可，不用再維護一份「已知特殊字元」的排除清單、
// 也不用再因為新踩到一種字元就要回來加規則。
const DESCRIPTION_BUTTON_RE = /page\.getByRole\((['"])([a-zA-Z]+)\1,\s*\{[^}]*\bdescription:/;
const ALREADY_ROW_SCOPED_RE = /getByRole\(['"]row['"]/;
const PREV_TEXT_CLICK_RE = /getByText\((['"])((?:(?!\1).)+)\1\)(?:\.first\(\)|\.nth\(\d+\))?\.click\(\);\s*$/;

function escapeForSingleQuotedString(str) {
  return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

// 2026-09-11 實測踩過的 bug（tests/資產管理/IP資產管理者功能/編輯資料/03_網段管理.spec.ts）：
// 純字串子字串比對沒有邊界，IP 這種「純數字+點號」組成的識別字會被更長的 IP 包含比對到——
// 「10.0.0.1」會誤中「10.0.0.10」「10.0.0.11」「110.0.0.1」這些同一個畫面上可能同時存在、
// 剛好多一碼/少一碼的其他 IP，等於 row scope 沒有真的縮小到唯一一列。中文/含括號的識別字
// （例如「bingweiwu(吳炳緯)」）不適用同一招——\b 邊界判斷是以 \w（英數底線）字元為準，中文字元
// 本身就不算 \w，硬加 \b 在中文或標點結尾的識別字前後，反而會讓正常情況比對不到（因為
// 邊界兩側常常都是「非 \w」，判斷不出轉換點），所以只對純數字+點號的識別字加這道防護。
const PURE_IP_LIKE_RE = /^[\d.]+$/;
const REGEX_SPECIAL_CHARS_FOR_BOUNDARY_RE = /[.*+?^${}()|[\]\\]/g;

function buildIpBoundaryRegexLiteral(ip) {
  const escaped = ip.replace(REGEX_SPECIAL_CHARS_FOR_BOUNDARY_RE, '\\$&');
  return `/\\b${escaped}\\b/`;
}

function buildRowNameLiteral(identifier) {
  if (PURE_IP_LIKE_RE.test(identifier)) {
    return buildIpBoundaryRegexLiteral(identifier);
  }
  return `'${escapeForSingleQuotedString(identifier)}'`;
}

// 2026-09-10 實測踩過的 bug：flag-tooltip-description-locator 的 TODO 註解文字裡，
// 本身就寫著「請補上 getByRole('row', ...)」這種建議字樣——如果直接對整行字串（含
// 註解）做 ALREADY_ROW_SCOPED_RE 這種「有沒有出現 getByRole('row'」的檢查，會被
// 註解裡的說明文字騙過，誤判成「已經 scope 過了」而整個跳過、明明還沒修好卻什麼都
// 不做（tests/test-19.spec.ts 實測案例）。這裡砍掉行內第一個 `//` 之後的內容
// （這個專案的錄製腳本沒有在字串字面量裡放 `//` 的慣例，用簡單切法足夠安全），
// 只拿「真正的程式碼部分」去檢查，不會被註解裡的文字誤導。
function codeOnly(line) {
  const idx = line.indexOf('//');
  return idx === -1 ? line : line.slice(0, idx);
}

function findRowIdentifier(lines, lineIndex) {
  for (let back = 1; back <= 2; back++) {
    const idx = lineIndex - back;
    if (idx < 0) break;
    const m = lines[idx].match(PREV_TEXT_CLICK_RE);
    if (!m) continue;
    return m[2];
  }
  return null;
}

function applyRowScopeInsertion(lines, rules, warnings) {
  const rule = rules.find((r) => r.type === 'row-scope-insert');
  if (!rule) return { lines, fixedLineIndexes: new Set() };

  const fixedLineIndexes = new Set();
  const outLines = lines.map((line, i) => {
    if (!DESCRIPTION_BUTTON_RE.test(line)) return line;
    if (ALREADY_ROW_SCOPED_RE.test(codeOnly(line))) return line; // 已經手動或自動 scope 過，不重複插入

    const identifier = findRowIdentifier(lines, i);
    if (identifier === null) return line;

    const scopedLine = line.replace(
      DESCRIPTION_BUTTON_RE,
      (matched) => `page.getByRole('row', { name: ${buildRowNameLiteral(identifier)} }).${matched.slice('page.'.length)}`
    );
    fixedLineIndexes.add(i);
    warnings.push({ lineNo: i + 1, kind: 'fix', id: rule.id });
    return scopedLine;
  });

  return { lines: outLines, fixedLineIndexes };
}

// getByRole(role, { name: '字串' }) 裡的 name 只要帶數字，就有兩種完全不同的成因，
// 需要兩種完全不同的處理方式——這支函式統一處理這兩種情況，不管識別字掛在哪個 role
// 上（row／cell／button…）都套用同一套判斷，不是針對個別 role 各自補丁：
//
// 1. IP（純數字+點號組成，例如「10.0.0.128」）：這是穩定、不會逐日變動的完整位址，
//    唯一的風險是子字串比對可能誤中其他前後多一碼的 IP（10.0.0.1 誤中 10.0.0.10）。
//    處理方式：套用跟 buildRowNameLiteral 同一支 buildIpBoundaryRegexLiteral，加上
//    \b 邊界保護，不截斷、不流失任何一碼。
// 2. 日期流水號（例如「ip申請核可-A20260909-」，隔天序號就換了，寫死會找不到）：
//    手動修法一直都是「保留數字前面穩定的中文/固定文字，數字那段換成不管內容的
//    正則」。處理方式：找出字串裡第一段連續 3 碼以上的數字（跟既有
//    flag-suspicious-accessible-name 用同一個門檻），切在那裡，前面留著當正則前綴，
//    後面全部丟掉不管。前綴太短（少於 2 個字元）代表剩下的辨識度不夠，不自動改、
//    退回只標記 TODO。
//
// 2026-09-11 實測踩過的教訓（先後兩次，見 tests/資產管理/IP資產管理者功能/編輯資料/
// 03_網段管理.spec.ts 與 tests/資產管理/資產盤點/資產盤點確認.spec.ts）：一開始只針對
// 「role === 'row' 時跳過截斷」補丁，因為當下看到的具體案例剛好是 row scope 的 IP
// 被誤傷；但這條規則本來就不是只處理 row，任何 role 都會被掃到，第二次在
// getByRole('cell', ...) 上又踩到同一種截斷 bug。改成一開始就判斷「是不是 IP」，
// 不管 role 是什麼都先分流到 IP 專用處理，才是真正治本、以後不會因為換一個 role
// 又要重新補一次的做法。role 是 'row' 但不是 IP 的情況（識別字是錄製當下直接從畫面
// 抓下來的完整文字，例如人名、機房代號），也不套用日期流水號截斷——那從來就不是
// 這條規則要處理的情境，跟是不是 IP 無關。
const GET_BY_ROLE_NAME_RE = /getByRole\((['"])([a-zA-Z]+)\1,\s*\{\s*name:\s*(['"])([^'"]*)\3\s*\}\)/;
const DIGIT_RUN_RE = /\d{3,}/;
const REGEX_SPECIAL_CHARS_FOR_NAME_RE = /[.*+?^${}()|[\]\\/]/g;

function applyNumericNameHandling(lines, rules, warnings) {
  const rule = rules.find((r) => r.type === 'truncate-name-to-prefix-regex');
  if (!rule) return { lines, fixedLineIndexes: new Set() };

  const fixedLineIndexes = new Set();
  const outLines = lines.map((line, i) => {
    const m = line.match(GET_BY_ROLE_NAME_RE);
    if (!m) return line;
    const [full, roleQuote, role, , nameStr] = m;

    if (PURE_IP_LIKE_RE.test(nameStr)) {
      const replaced = line.replace(
        full,
        `getByRole(${roleQuote}${role}${roleQuote}, { name: ${buildIpBoundaryRegexLiteral(nameStr)} })`
      );
      fixedLineIndexes.add(i);
      warnings.push({ lineNo: i + 1, kind: 'fix', id: rule.id });
      return replaced;
    }

    if (role === 'row') return line;

    const digitRun = nameStr.match(DIGIT_RUN_RE);
    if (!digitRun) return line;

    const prefix = nameStr.slice(0, digitRun.index);
    if (prefix.length < 2) return line; // 前綴太短，不安全，退回標記 TODO

    const escapedPrefix = prefix.replace(REGEX_SPECIAL_CHARS_FOR_NAME_RE, '\\$&');
    const replaced = line.replace(
      full,
      `getByRole(${roleQuote}${role}${roleQuote}, { name: /^${escapedPrefix}/ })`
    );
    fixedLineIndexes.add(i);
    warnings.push({ lineNo: i + 1, kind: 'fix', id: rule.id });
    return replaced;
  });

  return { lines: outLines, fixedLineIndexes };
}

// 處理單一檔案，回傳 warnings 供呼叫端（單檔模式／--all 彙總模式）各自決定
// 要怎麼印。真的寫檔案這件事也在這裡做，dryRun 時跳過。
function processFile(filePath, rules, dryRun) {
  const original = fs.readFileSync(filePath, 'utf8');
  const warnings = [];

  const { lines: afterRowScope, fixedLineIndexes: rowScopeFixed } = applyRowScopeInsertion(
    original.split('\n'),
    rules,
    warnings
  );
  const { lines: afterNamePrefix, fixedLineIndexes: namePrefixFixed } = applyNumericNameHandling(
    afterRowScope,
    rules,
    warnings
  );

  // 已經被自動修好的行，不用再套用對應的 flag-only 規則——那些規則的用意是提醒
  // 「這裡需要人工處理」，已經處理好的行再標記只是噪音。這裡直接檢查「這一行現在
  // 長什麼樣子」，不只看這次執行才修的行：不然像是人工手動改過的行（例如已經手動
  // 補好 scope 的舊檔案），每次重跑 --all 都會被誤標記一次 TODO，跟規則本身的用意矛盾。
  //
  // 2026-09-10 實測踩過的另一個坑（tests/test-19.spec.ts）：這個「不重複加」只防得住
  // 「這次執行不再新增」，防不住「上一次執行（規則升級成自動修好之前）已經加在那一行
  // 的舊註解」——那則舊 TODO 不會自己消失，行為已經修好了，畫面上卻還留著一句
  // 「請人工確認」，反而讓人誤會。這裡在排除規則的同時，也把該規則對應的舊註解字串
  // 從行裡砍掉，不只是不再新增而已。
  const excludeRuleIds = ['flag-tooltip-description-locator', 'flag-suspicious-accessible-name'];
  const commentByRuleId = new Map(
    excludeRuleIds
      .map((id) => rules.find((r) => r.id === id))
      .filter(Boolean)
      .map((r) => [r.id, r.comment])
  );

  const outLines = afterNamePrefix.map((line, i) => {
    const alreadyRowScoped = rowScopeFixed.has(i) || ALREADY_ROW_SCOPED_RE.test(codeOnly(line));
    const alreadyNamePrefixed = namePrefixFixed.has(i) || /name:\s*\/\^/.test(codeOnly(line));
    const excludeIds = [
      ...(alreadyRowScoped ? ['flag-tooltip-description-locator'] : []),
      ...(alreadyNamePrefixed ? ['flag-suspicious-accessible-name'] : []),
    ];

    let cleanedLine = line;
    for (const id of excludeIds) {
      const comment = commentByRuleId.get(id);
      if (comment && cleanedLine.includes(comment)) {
        cleanedLine = cleanedLine.replace(`  ${comment}`, '');
      }
    }

    const rulesForThisLine = excludeIds.length
      ? rules.filter((r) => !excludeIds.includes(r.id))
      : rules;
    return applyRulesToLine(cleanedLine, rulesForThisLine, warnings, i + 1);
  });
  const result = outLines.join('\n');

  if (warnings.length > 0 && !dryRun) {
    fs.writeFileSync(filePath, result, 'utf8');
  }
  return warnings;
}

function runSingle(filePath, rules, dryRun) {
  if (!fs.existsSync(filePath)) {
    console.error(`找不到檔案：${filePath}`);
    process.exit(1);
  }
  const relTarget = path.relative(ROOT, filePath);
  const warnings = processFile(filePath, rules, dryRun);

  if (warnings.length === 0) {
    console.log(`[postprocess-selectors] ${relTarget}：沒有比對到任何規則，檔案未變動。`);
    return;
  }

  console.log(`=== [postprocess-selectors] ${relTarget} ===`);
  for (const w of warnings) {
    const label = w.kind === 'fix' ? '自動修正' : '標記待人工複查';
    console.log(` - 第 ${w.lineNo} 行：${label}（規則「${w.id}」）`);
  }

  if (dryRun) {
    console.log('\n--dry-run，未寫入檔案。');
    return;
  }
  console.log(`\n已寫入：${relTarget}`);
}

function runAll(rules, dryRun) {
  const files = findAllSpecFiles(TESTS_DIR).sort();
  let touchedFiles = 0;
  let totalFix = 0;
  let totalFlag = 0;

  for (const filePath of files) {
    const warnings = processFile(filePath, rules, dryRun);
    if (warnings.length === 0) continue;

    touchedFiles += 1;
    const relTarget = path.relative(ROOT, filePath);
    const fixCount = warnings.filter((w) => w.kind === 'fix').length;
    const flagCount = warnings.filter((w) => w.kind === 'flag').length;
    totalFix += fixCount;
    totalFlag += flagCount;
    console.log(`${relTarget}：自動修正 ${fixCount} 筆、標記待複查 ${flagCount} 筆`);
  }

  console.log(
    `\n=== 共掃描 ${files.length} 支腳本，${touchedFiles} 支有變動（自動修正共 ${totalFix} 筆、標記待複查共 ${totalFlag} 筆）===`
  );
  if (dryRun) {
    console.log('--dry-run，未寫入任何檔案。');
  }
}

function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const all = args.includes('--all');
  const target = args.find((a) => !a.startsWith('--'));

  if (!all && !target) {
    console.error('用法：node scripts/legacy/postprocess-selectors.js <spec 檔路徑> [--dry-run]');
    console.error('      node scripts/legacy/postprocess-selectors.js --all [--dry-run]');
    process.exit(1);
  }

  const rules = loadRules();

  if (all) {
    runAll(rules, dryRun);
    return;
  }

  const filePath = path.resolve(ROOT, target);
  if (!filePath.startsWith(ROOT)) {
    console.error('檔案路徑不合法');
    process.exit(1);
  }
  runSingle(filePath, rules, dryRun);
}

main();
