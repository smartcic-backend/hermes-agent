// 「重拍＋跟更版前比」（update_page_check）每次執行的產出路徑：一次一份、不互蓋（11-27 使用者：結果不要被蓋掉，分模組、分頁）。
// 寫的：update_page_check.mjs；讀的：flow/update_doc.mjs、flow/batch2.mjs promotePom。
//   一次執行＝一個 run：<模組代碼>_<時分秒>[_<工單後 6 碼>]（同一秒撞名加 -2、-3）
//   快照      state/page-snapshots/_update/<日期>/<run>/<頁檔>.yaml（＋index.json，只有這次的頁）
//   候選      pom/候選/<日期>/<run>/{models,pages,review,smoke}/
//   每頁報告  reports/<日期>/更版比對/<頁名>_<run>.md；頁面物件清單 _頁面物件清單_<run>.md
//   結構化結果 <快照資料夾>/結果.json（每頁 url、name、change、file、ok、hasModel）
// 以前（11-27 前）是 _update/<日期>/、pom/候選/<日期>/、更版比對/<頁名>.md 同一天共用（P1、P3、P4）；找檔的函式兩種都認。
import fs from 'node:fs';
import { hms } from './clock.mjs';
import path from 'node:path';
import { ROOT, paths } from './paths.mjs';

export const safeName = (s) => String(s).replace(/[\\/:*?"<>|]/g, '_');
const hmsCompact = (d) => hms(d).replace(/:/g, '');

export function runTag({ code = 'x', job = '', at = new Date() } = {}) {
  return `${code}_${hmsCompact(at)}${job && job !== 'fresh' ? `_${String(job).slice(-6)}` : job === 'fresh' ? '_fresh' : ''}`;
}

// 回的是「相對專案根」的路徑（呼叫端會 path.join(root, …)、也會寫進報告文字），位置從 paths 拿（QA_STATE_DIR／QA_REPORTS_DIR 換了也跟著走）
const fromRoot = (abs) => path.relative(ROOT, abs);
export function updatePaths(day, run) {
  return {
    snap: fromRoot(paths.state('page-snapshots', '_update', day, run)),
    cand: fromRoot(paths.pom('候選', day, run)),
    reportDir: fromRoot(paths.reports(day, '更版比對')),
    report: (name) => fromRoot(paths.reports(day, '更版比對', `${safeName(name)}_${run}.md`)),
    pomList: fromRoot(paths.reports(day, '更版比對', `_頁面物件清單_${run}.md`)),
  };
}

// 同一秒（或同一個 tag 重跑）已經有東西 → 加 -2、-3，保證不蓋到別次
export function uniqueRun(root, day, run) {
  const used = (r) => { const p = updatePaths(day, r); return fs.existsSync(path.join(root, p.snap)) || fs.existsSync(path.join(root, p.cand)); };
  if (!used(run)) return run;
  for (let i = 2; ; i++) if (!used(`${run}-${i}`)) return `${run}-${i}`;
}

// 某頁某天的更版比對報告（新的在前）：<頁名>_<run>.md，舊格式 <頁名>.md 也算；有給 job 只留內文寫了這張工單的
export function findUpdateReports(root, day, name, job = '') {
  const dir = path.join(root, fromRoot(paths.reports(day, '更版比對')));
  let files = [];
  try { files = fs.readdirSync(dir); } catch { return []; }
  const base = safeName(name);
  return files.filter((f) => f === `${base}.md` || (f.startsWith(`${base}_`) && f.endsWith('.md') && !f.startsWith('_')))
    .map((f) => ({ f: path.join(dir, f), t: fs.statSync(path.join(dir, f)).mtimeMs }))
    .filter((x) => !job || fs.readFileSync(x.f, 'utf8').includes(job))
    .sort((a, b) => b.t - a.t).map((x) => x.f);
}

// 某天有這頁快照的 _update 資料夾（新的在前）：<日期>/<run>/ 跟舊的 <日期>/ 本身都看
export function findUpdateSnapDirs(root, day, file) {
  const base = path.join(root, fromRoot(paths.state('page-snapshots', '_update', day)));
  let subs = [];
  try { subs = fs.readdirSync(base, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(base, e.name)); } catch { return []; }
  return [...subs, base].filter((d) => fs.existsSync(path.join(d, file)))
    .sort((a, b) => fs.statSync(path.join(b, file)).mtimeMs - fs.statSync(path.join(a, file)).mtimeMs);
}
