// 定時雜事（不用 AI）。12-02 整理：員工時代的「看板卡收尾、腳本卡、開失敗分類卡、triage 卡」都拿掉了——
// 工單由固定流程（LangGraph）自己跑完、自己回寫；看板模式斷了由 qa_runner 收回再認領。這支只剩：
//   1. 每 --issue-interval 秒（預設 300）：
//      - scripts/github/bug_issue.mjs：Notion「待發 issue」→ 找人在 GitHub 發好的那張接回 Notion（自己不發，12-30 使用者）
//      - scripts/github/issue_watch.mjs：讀 GitHub 看板（只讀）→ state/issue_watch.json（辦公室 Issue 追蹤；Done 後由 Issue 重測接手）
//      - scripts/round/round_summary.mjs --recent --commit：每輪結果小檔（QA_GIT=off 時不 commit）
//      - scripts/jobs/prune_files.mjs：一天一次，test-results 留 7 天、結案缺陷的 trace 刪掉（12-30 使用者）
//   2. 每 --interval 秒（預設 60）：舊的 Notion 工單模式（QA_QUEUE 不是 kanban）才做「固定流程斷了就重啟」；
//      看板模式 reviveIfStuck 直接回 'kanban'，什麼都不做。
//
//   node scripts/jobs/job_closer.mjs --once           每件事做一次就結束
//   node scripts/jobs/job_closer.mjs [--interval=60] [--issue-interval=300]   常駐
//   （內部）--close-only                          只做第 2 件（常駐時用子程序跑，慢也不擋別的）
import { spawn, spawnSync } from 'node:child_process';
import { stamp } from '../lib/clock.mjs';
import { ROOT } from '../lib/paths.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reviveIfStuck } from '../flow/start.mjs';
import { queueMode } from '../runner/kanban.mjs';

const SELF = fileURLToPath(import.meta.url);
// ROOT 用 lib/paths：以前自己退一層，搬進 jobs/ 後變成 scripts/，雜事全部「Cannot find module」、結束碼卻是 0（12-24）
const arg = (k, d) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

const json = (cmd, args) => {
  const r = spawnSync(cmd, args, { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  if (r.error) throw new Error(`${path.basename(cmd)} ${args[0]} 逾時或跑不起來：${r.error.message}`);
  if (r.status) throw new Error((r.stderr || r.stdout).trim());
  return JSON.parse(r.stdout);
};

// 舊的 Notion 工單模式：處理中的固定流程工單斷了就重啟（run_job 從斷點接續），重啟 2 次還斷 → 等人決定＋問題卡
function reviveFlows() {
  if (queueMode() === 'kanban') return; // 看板模式由 qa_runner 負責
  let jobs;
  try { jobs = json(process.execPath, ['scripts/jobs/job.mjs', 'list', '--status=處理中', '--json']); } catch (e) { console.error(`[${stamp()}] 讀不到工單：${e.message}`); return; }
  for (const j of jobs.filter((x) => /固定流程/.test(x.進度 || ''))) {
    const act = reviveIfStuck(j.id, { giveUp: (id, n) => {
      spawnSync(process.execPath, ['scripts/jobs/question_card.mjs', 'open', '--type=判斷', '--who=使用者', `--key=flow-stuck:${id}`,
        `--question=工單「${j.工單}」的固定流程斷了 ${n} 次，重啟也沒跑完，要怎麼處理？`, `--why=看 state/flows/${id}.log、${id}.jsonl`,
        `--blocks=工單 ${id}`, '--fallback=先不處理', '--options=再跑一次|不做了'], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 120000 });
      spawnSync(process.execPath, ['scripts/jobs/job.mjs', 'update', `--id=${id}`, '--status=等人決定', `--progress=固定流程斷了 ${n} 次，已開問題`], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 120000 });
    } });
    if (act === 'restarted' || act === 'gaveup') console.log(`[${stamp()}] 工單「${j.工單}」固定流程${act === 'restarted' ? '斷了 → 已重啟（從斷點接續）' : '重啟 2 次還斷 → 等人決定、已開問題'}`);
  }
}

// 背景跑一支腳本；上一輪還沒結束就跳過（不重入）。
// 有一支失敗，--once 的結束碼就是 1（其他支照跑完）：以前一律 0，沒裝 gh 失敗上百次都沒人知道（12-29）
const procs = {};
export function runBg(name, args, env = process.env) {
  const p = procs[name];
  if (p && p.exitCode === null && p.signalCode === null) return false;
  procs[name] = spawn(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true, env });
  procs[name].on('error', (e) => { console.error(`[${stamp()}] ${name} 開不起來：${e.message}`); procs[name] = null; process.exitCode = 1; });
  procs[name].on('exit', (code, signal) => {
    if (!code && !signal) return;
    console.error(`[${stamp()}] ${name} 失敗（結束碼 ${code ?? signal}）`);
    process.exitCode = 1;
  });
  return true;
}
const fake = Number(process.env.JOB_CLOSER_FAKE_CLOSE_MS || 0); // 單元測試：收尾改成睡這麼久、記一行
const startRevive = () => {
  const started = runBg('revive', fake ? ['-e', `require('fs').appendFileSync(process.env.FAKE_DIR + '/close.log', Date.now() + '\\n'); setTimeout(() => {}, ${fake})`] : [SELF, '--close-only']);
  if (!started) console.log(`[${stamp()}] 上一輪收尾還在跑，跳過這輪`);
};
const chores = () => {
  runBg('bug_issue', ['scripts/github/bug_issue.mjs']);
  runBg('issue_watch', ['scripts/github/issue_watch.mjs']);
  runBg('round_summary', ['scripts/round/round_summary.mjs', '--recent', '--commit', '--quiet']);
  runBg('prune_files', ['scripts/jobs/prune_files.mjs']); // 一天一次（自己看上次時間）：test-results 留 7 天、結案缺陷的 trace 刪掉
};

// 任何一輪丟例外都只印出來、不讓常駐程式停掉
const safe = (name, fn) => () => { try { fn(); } catch (e) { console.error(`[${stamp()}] ${name} 出錯，下一輪繼續：${e.stack || e.message}`); } };
const isMain = path.resolve(process.argv[1] || '').toLowerCase() === SELF.toLowerCase();
if (!isMain) { /* 被 import：不跑 */ }
else if (process.argv.includes('--close-only')) safe('重啟斷掉的流程', reviveFlows)();
else if (process.argv.includes('--once')) { safe('重啟斷掉的流程', reviveFlows)(); safe('定時雜事', chores)(); }
else {
  process.on('uncaughtException', (e) => console.error(`[${stamp()}] 未接住的錯誤，繼續跑：${e.stack || e.message}`));
  safe('重啟斷掉的流程', startRevive)();
  setInterval(safe('重啟斷掉的流程', startRevive), Number(arg('interval', 60)) * 1000);
  safe('定時雜事', chores)();
  setInterval(safe('定時雜事', chores), Number(arg('issue-interval', 300)) * 1000);
}
