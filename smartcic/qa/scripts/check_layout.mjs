// 路徑／設定檔寫法的護欄（12-04）：路徑只能從 lib/paths.mjs 拿、.env 只能由 lib/env.mjs 讀。
// 還沒改完的舊檔記在 check_layout.baseline.json（只能變少）；新寫的程式違規 → check_layout.test.mjs 失敗。
//
//   node scripts/check_layout.mjs            列出違規（依規則分組）
//   node scripts/check_layout.mjs --update   改完一批後，把 baseline 更新成現況（只會刪，不該變多）
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/paths.mjs';

export const BASELINE = path.join(ROOT, 'scripts', 'check_layout.baseline.json');

// 每條規則：哪種寫法不行、該改成什麼
export const RULES = {
  'own-root': {
    re: /fileURLToPath\(import\.meta\.url\)\)?\s*,\s*['"]\.\.\/?|fileURLToPath\(new URL\(['"]\.\.?\/?['"],\s*import\.meta\.url\)\)\s*,\s*['"]\.\.|path\.resolve\(\s*(?:__dirname|HERE)\s*,\s*['"]\.\.['"]|path\.join\(\s*(?:__dirname|HERE)\s*,\s*['"]\.\.['"]/,
    fix: "自己算專案根目錄 → import { ROOT, paths } from 'scripts/lib/paths.mjs'",
  },
  'state-literal': {
    re: /['"`](?:\.\/)?(?:state|reports)\/|path\.(?:join|resolve)\([^)]*['"](?:state|reports)['"]/,
    fix: "寫死 state/、reports/ → paths.state(...)、paths.reports(...)",
  },
  dotenv: {
    re: /from\s+['"]dotenv['"]|import\(['"]dotenv['"]\)|require\(['"]dotenv['"]\)/,
    fix: "自己讀 .env → import { loadEnv } from 'scripts/lib/env.mjs'; loadEnv();",
  },
  cwd: {
    re: /process\.cwd\(\)/,
    fix: '靠目前資料夾找檔 → 用 ROOT / paths.*（從哪裡執行都一樣）',
  },
  'machine-path': {
    re: /[A-Za-z]:\\\\?Users\\\\?|['"]\/opt\/data\b/,
    fix: '寫死某台機器的路徑 → 用 ROOT，或環境變數（QA_PROJECT_ROOT、HERMES_HOME）',
  },
};

// 本來就該決定路徑／讀設定的地方
const ALLOW = new Set(['scripts/lib/paths.cjs', 'scripts/lib/paths.mjs', 'scripts/lib/env.cjs', 'scripts/lib/env.mjs', 'scripts/check_layout.mjs']);

export function codeFiles(root = ROOT) {
  const out = execFileSync('git', ['-c', 'core.quotepath=off', 'ls-files', '-co', '--exclude-standard', 'scripts', 'hermes', 'pom/lib', 'pom/recipes',
    'tests/fixtures.ts', 'tests/filter-discovery.cjs', 'tests/state-map.cjs', 'tests/config', 'playwright.config.ts', 'playwright.docs.config.ts', 'playwright.docs.global-setup.ts', 'tools'],
  { cwd: root, encoding: 'utf8' });
  return out.split('\n').filter((f) => /\.(mjs|cjs|js|ts)$/.test(f) && !f.includes('/dist/') && !ALLOW.has(f) && fs.existsSync(path.join(root, f)));
}

// 只看程式碼：整行註解跳過，免得說明文字被當違規；真的需要的（例：使用者給的相對路徑要照 cwd 解）在該行加 // layout-ok: 原因
const codeLines = (text) => text.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && !/layout-ok:/.test(l));

export function scan(root = ROOT) {
  const found = {};
  for (const f of codeFiles(root)) {
    const lines = codeLines(fs.readFileSync(path.join(root, f), 'utf8'));
    // 單元測試會用暫存資料夾、cwd，只檢查「自己算根目錄」（搬資料夾時層數一變就壞，12-04 搬 scripts 時踩過）
    const rules = /\.test\.mjs$/.test(f) ? ['own-root'] : Object.keys(RULES);
    const hit = rules.filter((r) => lines.some((l) => RULES[r].re.test(l)));
    if (hit.length) found[f] = hit;
  }
  return found;
}

export const readBaseline = () => { try { return JSON.parse(fs.readFileSync(BASELINE, 'utf8')); } catch { return {}; } };

// 跟 baseline 比：added＝新違規（要擋），fixed＝已經改好、baseline 該刪
export function compare(found, base) {
  const added = []; const fixed = [];
  for (const [f, rs] of Object.entries(found)) for (const r of rs) if (!(base[f] || []).includes(r)) added.push(`${f}  [${r}]`);
  for (const [f, rs] of Object.entries(base)) for (const r of rs) if (!(found[f] || []).includes(r)) fixed.push(`${f}  [${r}]`);
  return { added, fixed };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = scan();
  if (process.argv.includes('--update')) {
    const sorted = Object.fromEntries(Object.keys(found).sort().map((f) => [f, found[f]]));
    fs.writeFileSync(BASELINE, `${JSON.stringify(sorted, null, 1)}\n`);
    console.log(`baseline 更新：${Object.keys(found).length} 個檔還沒改完`);
  } else {
    const byRule = {};
    for (const [f, rs] of Object.entries(found)) for (const r of rs) (byRule[r] ||= []).push(f);
    for (const [r, fs_] of Object.entries(byRule)) console.log(`\n■ ${r}（${fs_.length}）— ${RULES[r].fix}\n  ${fs_.join('\n  ')}`);
    console.log(`\n共 ${Object.keys(found).length} 個檔`);
  }
}
