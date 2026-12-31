/**
 * AI 產生測試的驗收關卡（Playwright Test Agents 產出用）
 *
 * 2026-10-02 比較試驗發現：generator 說「已在瀏覽器驗證過」的測試，放到本專案正式環境
 * （tests/fixtures.ts 包裝、SOFT_ASSERT、工作目錄切換）卻跑不過；而且有幾類問題每產一支
 * 就會重複一次（寫死網址、自己寫登入、按完確認馬上讀值）。這支程式把那些「會重複發生」的
 * 問題寫成機械檢查，產出的測試要過這關才算數，不用每支靠人眼看。
 *
 * 檢查項目（每支測試檔）：
 *   [錯] 寫死網址或 IP（只能用相對路徑，baseURL 由 .env 的 TEST_BASE_URL 決定；文件／測試用保留網段除外，見 TEST_NET）
 *   [錯] 測試裡自己寫登入（應沿用 auth.setup.ts 存的登入狀態）
 *   [錯] waitForTimeout（固定等待，時快時慢都會出事）
 *   [警告] 按完會重新載入資料的按鈕後，緊接著就讀文字／筆數，中間沒有等待
 *   [警告] scripts/legacy/postprocess-selectors.js --dry-run 命中的規則（nth、流水號、日期…，跟錄製腳本同一套標準）
 * 加 --run 時，再用正式環境（--project=agents-trial，含 fixtures 與登入狀態）實際跑一次。
 *
 * 用法（專案根目錄執行）：
 *   node scripts/pom-gen/check_generated_tests.mjs [目錄或測試檔…，預設 tests/specs] [--run]
 * 結束代碼：有任何 [錯] 或 --run 有失敗 → 1；否則 0。
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const RUN = args.includes('--run');
// 可以給多個路徑，檔案或資料夾都行（流程 write_test.mjs 會直接丟測試檔路徑進來，11-25 修）
const TARGETS = args.filter((a) => !a.startsWith('--'));
if (!TARGETS.length) TARGETS.push('tests/specs');
const DIR = TARGETS.join(' ');
const SKIP = /(^|[\\/])(seed\.spec\.ts|auth\.setup\.ts)$/;

// 會觸發重新查詢、之後必須先等再讀的按鈕
const RELOAD_CLICK = /(確認|搜尋|清除|關閉此標籤|getByRole\(\s*['"]tab['"])/;
const READ_NOW = /\.(innerText|textContent|allInnerTexts|allTextContents|count)\(\)/;
// 只承認「跟資料有關」的等待：等查詢 API 回應、expect.poll、或直接對文字／筆數做 web-first 斷言。
// 單純 expect(某標籤).toBeVisible() 不算——標籤出現不代表表格已經重新載入（2026-10-02 試驗實例）。
const WAITS = /(waitForResponse|expect\.poll|toHaveText|toContainText|toHaveCount)/;

function listSpecs(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  if (fs.statSync(dir).isFile()) return /\.spec\.ts$/.test(dir) && !SKIP.test(dir) ? [dir] : [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listSpecs(p));
    else if (/\.spec\.ts$/.test(e.name) && !SKIP.test(p)) out.push(p);
  }
  return out;
}

const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;
// 保留給文件／測試用的網段可以寫死（IPAM 這類測試的測試資料本身就是網段）：
// 192.0.2.0/24、198.51.100.0/24、203.0.113.0/24（RFC 5737）、198.18.0.0/15（RFC 2544）。
// IPv6 文件網段 2001:db8::/32 本來就不會被上面的 IPv4 規則抓到。
// 受測系統的 IP（例如 10.11.233.x）不在這幾段裡，照樣擋。（2026-10-15 使用者決定）
const TEST_NET = /^(?:192\.0\.2|198\.51\.100|203\.0\.113|198\.1[89]\.\d{1,3})\.\d{1,3}$/;
// 子網路遮罩（255.255.255.0 這類）不是位址，換環境也不會變，不擋。（2026-11-04）
const isMask = (ip) => {
  const bits = ip.split('.').map((o) => Number(o).toString(2).padStart(8, '0')).join('');
  return bits.startsWith('1') && /^1+0*$/.test(bits);
};
// 有一段超過 255 的（999.1.1.1）是故意給的格式錯誤 IP，不可能是環境位址，不擋。
const isInvalid = (ip) => ip.split('.').some((o) => Number(o) > 255);

// 重現測試把錯吞掉（12-31 #740：匯出失敗被 catch 記成「沒有 BOM」，報缺陷還在，其實檔案根本沒下載到）：
// try/catch 的 catch 區塊沒有 throw → 擋。沒走到檢查那步要讓測試壞掉，流程才分得出「測試壞了」和「缺陷還在」。
// .catch(() => …)（關對話框、等網路這類收尾）不算
function swallowedCatches(text) {
  const out = [];
  for (const m of text.matchAll(/(?<![.\w])catch\s*(?:\([^)]*\))?\s*\{/g)) {
    let depth = 1, i = m.index + m[0].length;
    for (; i < text.length && depth; i++) depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    if (!/\bthrow\b/.test(text.slice(m.index + m[0].length, i))) out.push(text.slice(0, m.index).split('\n').length);
  }
  return out;
}

function checkFile(file) {
  const errors = [];
  const warns = [];
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((raw, i) => {
    // 去掉行尾註解，但 http:// 的 // 不能當成註解（前面是冒號的不算）
    const line = raw.replace(/(^|[^:])\/\/.*$/, '$1');
    const n = i + 1;
    if (/https?:\/\//.test(line) || (line.match(IPV4) ?? []).some((ip) => !TEST_NET.test(ip) && !isMask(ip) && !isInvalid(ip)))
      errors.push(`第 ${n} 行寫死網址或 IP，請改相對路徑：${raw.trim()}`);
    if (/(Account|帳號|Password|密碼|Welcome)/.test(line) && /(fill|getByRole\(\s*['"]textbox)/.test(line))
      errors.push(`第 ${n} 行在測試裡登入，請改用 auth.setup.ts 的登入狀態：${raw.trim()}`);
    if (/waitForTimeout\(/.test(line)) errors.push(`第 ${n} 行用了 waitForTimeout 固定等待：${raw.trim()}`);
    if (/\.click\(/.test(line) && RELOAD_CLICK.test(line)) {
      // 往後看 10 行：還沒等就先讀值 → 時序風險
      for (let j = i + 1; j < Math.min(lines.length, i + 11); j++) {
        const nxt = lines[j].replace(/(^|[^:])\/\/.*$/, '$1');
        if (WAITS.test(nxt)) break;
        if (READ_NOW.test(nxt)) {
          warns.push(`第 ${n} 行按完會重新載入的按鈕後，第 ${j + 1} 行馬上讀值，中間沒有等待`);
          break;
        }
      }
    }
  });
  if (/[\\/]_缺陷重現[\\/]/.test(file)) for (const n of swallowedCatches(lines.join('\n')))
    errors.push(`第 ${n} 行的 catch 把錯吞掉了（沒有 throw）：重現測試沒走到檢查那步（找不到按鈕、沒下載到檔…）要讓測試壞掉，不能記成缺陷還在；拿掉 try/catch，或在 catch 裡 throw`);
  // 跟錄製腳本同一套 selector 規則：只看不改（--dry-run）
  const pp = spawnSync(process.execPath, ['scripts/legacy/postprocess-selectors.js', file, '--dry-run'], { windowsHide: true, encoding: 'utf8' });
  const ppOut = `${pp.stdout || ''}${pp.stderr || ''}`.trim();
  // 後處理器只接受 tests/ 底下的檔案，其他位置回「檔案路徑不合法」屬於不適用，不算違規
  if (ppOut && !ppOut.includes('沒有比對到任何規則') && !ppOut.includes('檔案路徑不合法')) warns.push(`後處理器規則命中：\n      ${ppOut.split('\n').join('\n      ')}`);
  return { errors, warns };
}

const files = TARGETS.flatMap(listSpecs);
if (!files.length) {
  console.log(`在 ${DIR} 底下找不到要檢查的測試檔`);
  process.exit(0);
}

let errorCount = 0;
let warnCount = 0;
console.log(`🔎 檢查 ${files.length} 支 AI 產生的測試（${DIR}）\n`);
for (const f of files) {
  const { errors, warns } = checkFile(f);
  errorCount += errors.length;
  warnCount += warns.length;
  const mark = errors.length ? '❌' : warns.length ? '⚠️ ' : '✅';
  console.log(`${mark} ${path.relative(process.cwd(), f)}`); // layout-ok: 測試檔路徑是使用者給的（照 cwd 解），顯示也照 cwd
  for (const e of errors) console.log(`    [錯] ${e}`);
  for (const w of warns) console.log(`    [警告] ${w}`);
}
console.log(`\n靜態檢查：${errorCount} 個錯誤、${warnCount} 個警告`);

let runFailed = false;
if (RUN) {
  console.log('\n▶ 用正式環境實際執行（--project=agents-trial --workers=1）…');
  const r = spawnSync('npx', ['playwright', 'test', '--project=agents-trial', '--workers=1', '--retries=0', '--reporter=list', ...TARGETS.map((t) => JSON.stringify(t))], { windowsHide: true,
    encoding: 'utf8',
    shell: true,
  });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  const summary = out.split('\n').filter((l) => /^\s+(\d+ (passed|failed|flaky|skipped)|ok |x )/.test(l));
  console.log(summary.join('\n') || out.slice(-2000));
  runFailed = r.status !== 0;
  console.log(runFailed ? '❌ 正式環境執行有失敗' : '✅ 正式環境執行全部通過');
}

process.exit(errorCount > 0 || runFailed ? 1 : 0);
