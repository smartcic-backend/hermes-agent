// 每輪測試結果的小檔（11-27 使用者：資料之後都放 GitHub、不依賴本機）：
//   reports/<日期>/round*/ 的 results.json（幾十 MB、含 trace／影片，不進 repo）→ results/rounds/<日期>-<名稱>.json（進 repo）
//   只記：各步驟筆數、哪些通過、哪些失敗＋失敗訊息；trace／截圖只留相對 reports/ 的路徑（本機有才開得到）。
//   辦公室「這輪的問題」、趨勢、③ 輪次都讀這些小檔（scripts/dashboard_data.mjs），不再讀 reports/、不再靠 5180 平台服務。
//
//   node scripts/round_summary.mjs --dir=reports/2026-11-26/round [--commit]   整理一輪
//   node scripts/round_summary.mjs --recent --commit --quiet                   最近兩天、10 分鐘沒新檔的輪次（job_closer 常駐每 5 分鐘叫）
//   node scripts/round_summary.mjs --all [--commit]                            reports/ 底下全部重整（補舊的）
//
// --commit：只 commit results/rounds/ 這次寫的檔，推 origin main；推不上去（遠端比較新、沒網路）只留本機 commit、印警告，下一輪再推。
//   本機還有別的沒推 commit（動到 results/rounds 以外）就只 commit 不推，不替別人推半成品。
// 結束碼：0 成功；1 參數錯或讀不到；2 寫好了但 commit／push 失敗
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { withLockSync } from './file_lock.mjs';
import { autoPush, gitOff, GIT_OFF } from './host_role.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPORTS = path.join(ROOT, 'reports');
export const OUT = path.join(ROOT, 'results', 'rounds');
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const stripAnsi = (s) => String(s || '').replace(/\u001b\[[0-9;]*m/g, '');
const rel = (f) => path.relative(REPORTS, path.resolve(f)).replace(/\\/g, '/');

export const fileOf = (date, name) => path.join(OUT, `${date}-${name}.json`);

// 這輪最後一次有檔案變動的時間（看一層＋各步驟資料夾那層）；超過 QUIET_MS 沒動＝跑完或停掉了
const QUIET_MS = 10 * 60 * 1000;
function lastTouched(dir) {
  let t = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    try { t = Math.max(t, fs.statSync(p).mtimeMs); } catch { /* 剛被刪 */ }
    if (e.isDirectory()) for (const x of fs.readdirSync(p)) { try { t = Math.max(t, fs.statSync(path.join(p, x)).mtimeMs); } catch { /* 剛被刪 */ } }
  }
  return t;
}

/** 一輪資料夾 → 小檔內容（null＝不是一輪、或還沒有任何步驟跑完） */
export function summarize(dir) {
  const name = path.basename(dir), date = path.basename(path.dirname(dir));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^round/.test(name) || !isDir(dir)) return null;
  const stepNames = new Set();
  for (const e of fs.readdirSync(dir)) {
    if (isDir(path.join(dir, e)) && /^\d/.test(e)) stepNames.add(e);
    else if (/^\d.*\.log$/.test(e)) stepNames.add(e.replace(/\.log$/, ''));
  }
  const steps = [], failures = [], passed = {};
  for (const step of [...stepNames].sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true }))) {
    const j = readJson(path.join(dir, step, 'results.json'));
    const s = j?.stats;
    steps.push({ name: step, done: !!j, startTime: s?.startTime || null, duration: s?.duration || 0,
      passed: s?.expected || 0, failed: s?.unexpected || 0, flaky: s?.flaky || 0, skipped: s?.skipped || 0 });
    if (!j) continue;
    const walk = (suite, titles) => {
      for (const sub of suite.suites || []) {
        const isFile = sub.file && sub.title.replace(/\\/g, '/') === sub.file.replace(/\\/g, '/');
        walk(sub, isFile ? titles : [...titles, sub.title]);
      }
      for (const spec of suite.specs || []) {
        const file = String(spec.file || '').replace(/\\/g, '/');
        const title = [...titles, spec.title].join(' › ');
        for (const t of spec.tests || []) {
          if (t.status === 'expected') { (passed[file] ||= []).push(title); continue; }
          if (t.status !== 'unexpected' && t.status !== 'flaky') continue;
          // 偶發的最後一次是通過的，錯誤與附件要拿最後一次失敗的那次
          const rs = t.results || [];
          const last = t.status === 'flaky' ? [...rs].reverse().find((x) => x.status !== 'passed') || rs[rs.length - 1] : rs[rs.length - 1];
          const msg = stripAnsi(last?.error?.message || last?.errors?.[0]?.message || '');
          failures.push({ step, file, title,
            status: t.status === 'flaky' ? '偶發' : last?.status === 'timedOut' ? '逾時' : '失敗',
            error: msg.split('\n').find((l) => l.trim()) || '',
            errorFull: msg.slice(0, 1500), // 分類要看 Expected／Received
            retries: Math.max(0, rs.length - 1),
            // 本機才有的附件：相對 reports/ 的路徑（畫面在本機有檔時才給按鈕）
            attachments: (last?.attachments || []).filter((a) => a.path && path.resolve(a.path).startsWith(REPORTS + path.sep))
              .map((a) => ({ name: a.name, type: a.contentType, p: rel(a.path) })) });
        }
      }
    };
    walk(j, []);
  }
  if (!steps.some((s) => s.done)) return null;
  const sum = (k) => steps.reduce((n, s) => n + s[k], 0);
  const starts = steps.map((s) => s.startTime).filter(Boolean).sort();
  return {
    v: 1, id: `${date}/${name}`, date, name,
    scope: name.replace(/_\d{4,6}$/, '').replace(/^round_?-?/, '') || '全部模組', // _HHmm（10-28 手動）或 _HHmmss（11-27 起 run_round 每輪帶開跑時間）
    startTime: starts[0] || null, duration: sum('duration'),
    passed: sum('passed'), failed: sum('failed'), flaky: sum('flaky'), skipped: sum('skipped'),
    total: sum('passed') + sum('failed') + sum('flaky') + sum('skipped'),
    complete: steps.filter((s) => !/^0\.5/.test(s.name)).every((s) => s.done),
    steps, failures, passedTests: passed,
  };
}

/** 寫一輪；回寫的檔（沒變就回 ''、不是一輪回 null） */
export function writeRound(dir) {
  const s = summarize(dir);
  if (!s) return null;
  const f = fileOf(s.date, s.name);
  const text = JSON.stringify(s, null, 1) + '\n';
  if (fs.existsSync(f) && fs.readFileSync(f, 'utf8') === text) return '';
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(f, text, 'utf8');
  return f;
}

const git = (args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000 });

// 拿 git 鎖才做（D3）：寫測試工單同時在 commit＋push、或開工單在拉 main 時不要撞在一起
function commit(files) {
  if (gitOff()) return '';
  try { return withLockSync('git', () => commitLocked(files), { waitMs: 10 * 60e3, purpose: '輪次結果 commit' }); } catch (e) { return `沒 commit（${e.message}），下一輪再試`; }
}
function commitLocked(files) {
  const rels = files.map((f) => path.relative(ROOT, f).replace(/\\/g, '/'));
  if (rels.length) {
    let r = git(['add', '--', ...rels]);
    if (r.status !== 0) return `git add 失敗：${r.stderr.trim()}`;
    // 只 commit 這幾個檔（別人改到一半的不帶進來）
    r = git(['commit', '-m', `輪次結果：${rels.map((x) => path.basename(x, '.json')).join('、').slice(0, 200)}`, '--', ...rels]);
    if (r.status !== 0 && !/nothing to commit|沒有/.test(r.stdout + r.stderr)) return `git commit 失敗：${(r.stderr || r.stdout).trim().split('\n')[0]}`;
  }
  // 12-01 使用者：AI 自動 push 先關掉（QA_AUTO_PUSH=1 才推），只 commit 在本機、由人推
  if (!autoPush()) return '';
  // 上一輪沒推上去的也一起推；但本機還有別人沒推的 commit（動到 results/rounds 以外）就不推，免得替別人推半成品
  const ahead = git(['log', 'origin/main..HEAD', '--name-only', '--format=']);
  const pend = ahead.stdout.split('\n').map((x) => x.trim()).filter(Boolean);
  if (ahead.status === 0 && !pend.length) return '';
  const others = pend.filter((x) => !x.startsWith('results/rounds/'));
  if (others.length) return `本機有其他還沒推的 commit（${others.slice(0, 3).join('、')}…），這次只 commit 不推`;
  const p = git(['push', 'origin', 'HEAD:main']);
  return p.status === 0 ? '' : `push 失敗（已 commit 在本機，下一輪再推）：${(p.stderr || '').trim().split('\n').pop()}`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const quiet = process.argv.includes('--quiet');
  const dirs = [];
  const all = process.argv.includes('--all'), recent = process.argv.includes('--recent');
  if (all || recent) {
    const days = isDir(REPORTS) ? fs.readdirSync(REPORTS).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort() : [];
    for (const d of all ? days : days.slice(-2))
      for (const n of fs.readdirSync(path.join(REPORTS, d)).filter((x) => /^round/.test(x))) {
        const dir = path.join(REPORTS, d, n);
        if (isDir(dir) && (all || Date.now() - lastTouched(dir) > QUIET_MS)) dirs.push(dir);
      }
  } else if (arg('dir')) dirs.push(path.resolve(ROOT, arg('dir')));
  else { console.error('用法：node scripts/round_summary.mjs --dir=reports/<日期>/round [--commit] | --all | --recent [--commit] [--quiet]'); process.exit(1); }
  const written = [];
  for (const d of dirs) {
    const f = writeRound(d);
    if (f === null) { if (!all && !recent) { console.error(`[round_summary] ${d} 不是一輪、或還沒有步驟跑完`); process.exitCode = 1; } continue; }
    if (f) { written.push(f); console.log(`[round_summary] 寫了 ${path.relative(ROOT, f)}（${(fs.statSync(f).size / 1024).toFixed(1)} KB）`); }
  }
  if (!quiet || written.length) console.log(`[round_summary] ${dirs.length} 輪，更新 ${written.length} 個檔`);
  if (process.argv.includes('--commit')) {
    const err = commit(written);
    if (err) { console.error(`[round_summary] ${err}`); process.exitCode = 2; } else if (!quiet || written.length) console.log(`[round_summary] ${gitOff() ? GIT_OFF : autoPush() ? '已推 GitHub' : '已 commit 在本機（沒推）'}`);
  }
}
