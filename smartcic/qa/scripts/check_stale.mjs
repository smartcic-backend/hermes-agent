// 防回頭檢查（契約_清理舊做法與改名.md 第 0 步，12-03）：已停用的做法不准再出現在畫面、skill、流程程式、設定文件。
//   node scripts/check_stale.mjs        → 有違規就列出來、結束碼 1
//   單元測試 scripts/check_stale.test.mjs 跟全套一起跑（node --test "scripts/**/*.test.mjs"）。
//
// 兩種檢查：
//   1. 字樣黑名單（TERMS）：掃 SCAN 列的檔。strict＝連註解也不放（畫面、skill、手動設定文件，人會直接讀到）；
//      其他（流程程式、plugin_api.py、setup.sh）註解行放過。流程程式的 *.test.mjs 不掃（斷言跟著程式改）。
//   2. 路徑黑名單（STALE_PATHS）：清理時刪掉／搬走的檔與資料夾，又出現就紅。
// 例外寫在 ALLOW，一定要附原因。pending: N ＝契約第 N 步才處理，先放過；做完那步就把 pending 拿掉。
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');

export const TERMS = [
  'Notion 工單', '問題卡', '交總管', '已交給總管', '自動推', 'push main', 'git push origin main',
  '工作排程器', '貼到自己電腦的 Claude Code', '叫不到 Claude', 'qachief', 'qaexplorer',
  "'總管'", "'探索員'", '.claude/skills',
];

// 要掃的地方（相對 qa 資料夾）。dir＋ext 會往下找；同一份東西搬家前後的位置都列，不存在的跳過。
export const SCAN = [
  { file: '員工/hermes/plugins/qa-map/ui.js', strict: true },
  { file: 'hermes/plugins/qa-map/ui.js', strict: true },
  { file: '員工/hermes/plugins/qa-map/dashboard/plugin_api.py' },
  { file: 'hermes/plugins/qa-map/dashboard/plugin_api.py' },
  { dir: '.claude/skills', ext: '.md', strict: true },
  { dir: 'skills', ext: '.md', strict: true },
  { dir: 'scripts/flow', ext: '.mjs', skipTests: true },
  { file: 'scripts/flow/flow_steps.json', strict: true }, // 辦公室顯示的步驟名
  { file: '手動設定Hermes.md', strict: true },
  { file: 'setup.sh' },
];

// 例外：file 是相對路徑（/ 分隔）的開頭，term 是哪個字樣
export const ALLOW = [
  { file: 'scripts/flow/hermes_update.mjs', term: '工作排程器', why: 'win32 分支：本機桌面版的修法真的是開工作排程器（Linux 容器走另一支）' },
  { file: '.claude/skills/classify-failure/', term: '問題卡', why: '整個 skill 是死碼', pending: 3 },
  { file: 'skills/classify-failure/', term: '問題卡', why: '整個 skill 是死碼', pending: 3 },
  { file: '手動設定Hermes.md', term: '.claude/skills', why: 'skill 搬到 skills/', pending: 2 },
];

// 刪掉／搬走的路徑：存在就紅
export const STALE_PATHS = [
  // 第 2 步：改名、搬位置
  { path: '.claude/skills', pending: 2 },
  { path: '員工/hermes', pending: 2 },
  { path: '員工/文件員/docs-capture', pending: 2 },
  { path: '員工/總管派工對照表.json', pending: 2 },
  { path: '員工', pending: 2 },
  // 第 3 步：死碼
  ...[
    'skills/classify-failure', 'scripts/wake_chief.mjs', 'scripts/cards/dispatch_job.mjs',
    'scripts/script_card_runner.mjs', 'scripts/script_card_runner.test.mjs', 'scripts/cards/update_card.mjs',
    'scripts/flow_impact_card.mjs', 'scripts/explore_page_card.mjs', 'scripts/retest_card.mjs',
    'scripts/doc_update_check.mjs', 'scripts/selftest_run.mjs', 'scripts/selftest_status.mjs',
    'scripts/selftest_fixtures.mjs', 'scripts/install_job_closer_task.ps1', 'scripts/install_notion_watch_task.ps1',
    'scripts/install_platform_task.ps1', 'scripts/install_qa_runner_task.ps1', 'scripts/restart_hermes_desktop.ps1',
    'scripts/run_round.ps1', '系統知識/待問開發.md', '系統知識/探索操作手冊.md', '系統知識/更版SOP.md',
    '系統知識/測試優先度_資產管理.md', '系統知識/功能清單', 'scripts/extract_manual_features.mjs',
    'scripts/compare_features_vs_explore.mjs',
  ].map((path) => ({ path, pending: 3 })),
  // 第 4 步：業務流程、業務規則文件
  { path: '系統知識/業務流程', pending: 4 },
  { path: '系統知識/業務規則', pending: 4 },
  { path: '系統知識/AI產生測試規則.md', pending: 4 },
  { path: '系統知識/測試分層策略.md', pending: 4 },
  // 第 5 步
  { path: '文件中心_Markdown文件', pending: 5 },
];

const toPosix = (p) => p.split(sep).join('/');

function walk(dir, ext, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__pycache__') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, ext, out);
    else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}

/** 要掃的檔：[{ rel, abs, strict }] */
export function scanFiles(root = ROOT, scan = SCAN) {
  const out = [];
  for (const s of scan) {
    if (s.file) {
      const abs = join(root, s.file);
      if (existsSync(abs)) out.push({ rel: s.file, abs, strict: !!s.strict });
    } else {
      const d = join(root, s.dir);
      if (!existsSync(d)) continue;
      for (const abs of walk(d, s.ext)) {
        if (s.skipTests && abs.endsWith('.test.mjs')) continue;
        out.push({ rel: toPosix(relative(root, abs)), abs, strict: !!s.strict });
      }
    }
  }
  return out;
}

// 非 strict 檔：整行註解跳過、行尾註解切掉（JS 的 //、Python／shell 的 #）
export function codePart(line, rel) {
  const t = line.trim();
  const hash = /\.(py|sh)$/.test(rel);
  if (hash ? t.startsWith('#') : (t.startsWith('//') || t.startsWith('/*') || t.startsWith('*'))) return '';
  return hash ? line.replace(/(^|\s)#.*$/, '') : line.replace(/(^|\s)\/\/.*$/, '');
}

const allowed = (rel, term, allow) => allow.some((a) => rel.startsWith(a.file) && a.term === term);

/** 回 { hits: [{ file, line, term, text }], stalePaths: [path], scanned: n } */
export function check({ root = ROOT, scan = SCAN, terms = TERMS, allow = ALLOW, stalePaths = STALE_PATHS } = {}) {
  const hits = [];
  const files = scanFiles(root, scan);
  for (const f of files) {
    const lines = readFileSync(f.abs, 'utf8').split(/\r?\n/);
    lines.forEach((text, i) => {
      const body = f.strict ? text : codePart(text, f.rel);
      if (!body) return;
      for (const term of terms) {
        if (body.includes(term) && !allowed(f.rel, term, allow)) hits.push({ file: f.rel, line: i + 1, term, text: text.trim().slice(0, 160) });
      }
    });
  }
  const stale = stalePaths.filter((s) => !s.pending && existsSync(join(root, s.path))).map((s) => s.path);
  return { hits, stalePaths: stale, scanned: files.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = check();
  for (const h of r.hits) console.log(`${h.file}:${h.line} 「${h.term}」 ${h.text}`);
  for (const p of r.stalePaths) console.log(`已刪／搬走的路徑又出現：${p}`);
  const n = r.hits.length + r.stalePaths.length;
  console.log(n ? `\n${n} 處違規（掃了 ${r.scanned} 個檔）` : `沒有違規（掃了 ${r.scanned} 個檔）`);
  process.exit(n ? 1 : 0);
}
