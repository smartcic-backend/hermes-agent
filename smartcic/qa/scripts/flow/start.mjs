// 背景啟動固定流程（D38）：接單（scripts/flow/intake.mjs）、job_closer 接回斷掉的都用這支。
//   startFlow(jobId)  → 背景跑 run_job.mjs（detached，輸出到 state/flows/<id>.log），回 pid；已經在跑就不重開、回 null
//   isRunning(jobId)  → 這張工單的 run_job 還活著嗎（看 state/flows/<id>.pid）
//   lastActivity(jobId) → state/flows/<id>.jsonl 最後一次寫入的時間（ms），沒有＝0
//   stopFlow(jobId)   → 砍掉這張工單的 run_job 整棵程序樹（含 playwright），回 true／false（辦公室「停掉」按鈕）
//   reportOf(jobId)   → 這次測試的 trace 資料夾與 results.json 絕對路徑（辦公室「看報告」按鈕）
// FLOW_RUN_JOB 換掉要跑的腳本（單元測試用）。
//
// QA_QUEUE=kanban（契約_統一用Hermes看板.md）：startFlow 只在 Hermes「qa」看板排一張工單卡，由 scripts/runner/qa_runner.py 認領、開 run_job；
// 同一張工單排兩次只會有一張卡、斷了由 Hermes 收回再認領、停掉＝block 那張卡。沒設＝舊做法（這裡直接開 run_job、看 pid 檔）。
import { flowDir } from './flow_dir.mjs';
import { liveness, readPidFile, writePidFile } from '../lib/proc_id.mjs';
import { syncMain } from '../github/git_sync.mjs';
import { acceptsJobs, NOT_ACCEPTING } from '../lib/host_role.mjs';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kanban, queueMode } from '../runner/kanban.mjs';
import { usesAI } from '../jobs/dispatch_table.mjs';
import { ROOT } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';

const dir = () => flowDir();
const idOf = (j) => String(j).replace(/-/g, '');

const viaKanban = () => queueMode() === 'kanban';

// 看板上的工單卡怎麼開跑（12-08 使用者：有 AI 的走看板，其他直接跑 LangGraph）。卡都照建（工單紀錄、辦公室列表、停掉／重跑都靠它）：
//   規則會叫 AI（scripts/jobs/job_types.mjs 的「用AI」）＝排隊等 qa_runner，叫它馬上跑一輪（照同時上限 QA_RUNNER_MAX）；
//   不叫 AI ＝開單就跑：qa_runner --card 只認領這一張、開 run_job。
// 都走跟排程同一支 qa-cron.sh（環境、機密、log 一樣）。叫不起來就等排程那輪（Hermes 的「每 1 分」實際每 2 分），不擋開單。
// 單元測試不叫（會認領真的看板卡）；Windows 沒有 bash，照舊等排程
function kickCard(card, rule) {
  if (process.env.NODE_TEST_CONTEXT || process.platform === 'win32') return;
  const args = usesAI(rule) ? ['runner'] : ['runner', `--card=${card}`];
  const p = spawn('bash', [path.join(ROOT, 'scripts', 'cron', 'qa-cron.sh'), ...args], { cwd: ROOT, detached: true, stdio: 'ignore' });
  p.on('error', () => {});
  p.unref();
}
const metaOf = (id) => { try { return JSON.parse(fs.readFileSync(path.join(dir(), `${id}.meta.json`), 'utf8')); } catch { return {}; } };

// 本機 pid 檔那份還活著才回 pid（kanban 模式下 pid 檔是 qa_runner 開 run_job 時寫的）
function localPid(id) {
  const rec = readPidFile(path.join(dir(), `${id}.pid`));
  return rec && liveness(rec, { image: 'node' }) === 'alive' ? rec.pid : null;
}

// pid 檔格式見 scripts/lib/proc_id.mjs（D2）：重開機、容器重建後 PID 被重用都認得出是死的；
// 別台主機寫的當成在跑——寧可不接回，也不要同一張單跑兩次。kanban 模式看卡片狀態
export function isRunning(jobId) {
  if (viaKanban()) return ['ready', 'running', 'todo'].includes(kanban('find', { job: idOf(jobId) }).status);
  const rec = readPidFile(path.join(dir(), `${idOf(jobId)}.pid`));
  return !!rec && liveness(rec, { image: 'node' }) !== 'dead';
}

export function lastActivity(jobId) {
  const f = path.join(dir(), `${idOf(jobId)}.jsonl`);
  return fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0;
}

/** 重跑時人選的 { hint 補充給 AI 的話, model 用哪個模型 }（12-29 使用者）：跟著工單存，下次重跑帶出來改（explore_flow.mjs 讀兩個；write_test.mjs 只讀 hint，12-31） */
const againFile = (id) => path.join(dir(), `${idOf(id)}.again.json`);
export function readAgain(id) { try { return JSON.parse(fs.readFileSync(againFile(id), 'utf8')); } catch { return {}; } }
export function saveAgain(id, more) {
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(againFile(id), JSON.stringify({ ...readAgain(id), ...more }));
}

export function startFlow(jobId, { fresh = false } = {}) {
  const id = idOf(jobId);
  if (viaKanban()) {
    const cur = kanban('find', { job: id });
    // 已經在排隊或在跑。辦公室開單時 job.mjs open 就建好 ready 卡了（走的是這條，不是下面的 enqueue）：排隊中也要叫 runner
    if (cur.card) { if (cur.status === 'ready') kickCard(cur.card, metaOf(id).rule); return null; }
    fs.mkdirSync(dir(), { recursive: true });
    fs.rmSync(path.join(dir(), `${id}.stopped`), { force: true });
    // 從頭重跑：換一個新的 checkpoint thread（run_job 讀 <id>.thread）
    if (fresh) fs.writeFileSync(path.join(dir(), `${id}.thread`), `${id}-${Date.now()}`);
    const meta = metaOf(id); // 沒 meta 就用 id 當標題、當成會叫 AI（排隊）
    const r = kanban('enqueue', { job: id, title: meta.title || '' });
    if (!r.card) throw new Error(`排進 Hermes 看板失敗：${r.why || JSON.stringify(r)}`);
    kickCard(r.card, meta.rule);
    return r.card;
  }
  if (isRunning(id)) return null;
  if (!acceptsJobs()) throw new Error(NOT_ACCEPTING); // D1：轉換期只讓一台跑
  fs.mkdirSync(dir(), { recursive: true });
  // 重新開始：拿掉「人工停止」記號；從頭重跑連重啟次數一起歸零
  fs.rmSync(path.join(dir(), `${id}.stopped`), { force: true });
  if (fresh) for (const x of ['.restarts', '.restarts.gaveup']) fs.rmSync(path.join(dir(), `${id}${x}`), { force: true });
  // 開跑前拉 GitHub main（D43；D3 起從 run_job 搬到這裡）：沒有別的流程在跑才拉。單元測試（FLOW_RUN_JOB 換掉腳本）不拉
  const synced = process.env.FLOW_RUN_JOB ? '' : syncMain({ except: id });
  if (synced) fs.appendFileSync(path.join(dir(), `${id}.log`), `[start] ${synced}\n`);
  const log = fs.openSync(path.join(dir(), `${id}.log`), 'a');
  const script = process.env.FLOW_RUN_JOB || path.join(ROOT, 'scripts', 'flow', 'run_job.mjs');
  const p = spawn(process.execPath, [script, `--job=${id}`, ...(fresh ? ['--fresh'] : [])], { cwd: ROOT, detached: true, windowsHide: true, stdio: ['ignore', log, log] });
  p.unref();
  fs.closeSync(log);
  writePidFile(path.join(dir(), `${id}.pid`), p.pid, { image: path.basename(process.execPath).toLowerCase() });
  return p.pid;
}

export function stopFlow(jobId) {
  const id = idOf(jobId);
  if (viaKanban()) {
    // block 那張卡：run_job 的陪跑程序下一次心跳發現認領沒了，會砍整棵程序樹；同一台的話這裡先直接砍，不用等一分鐘
    // 卡在 running 才砍本機 pid（pid 檔是 runner 上次開的；卡只是排隊時那個 pid 可能早就被別的程式重用）
    const running = kanban('find', { job: id }).status === 'running';
    // 使用者自己停的算「退回」（不做了，要可以再按重跑），不算失敗（12-18 #32 使用者決定）；「退回：」開頭看板會照這個給狀態
    const r = kanban('stop', { job: id, reason: '退回：你按了「停掉」' });
    const pid = running ? localPid(id) : null;
    if (pid) killTree(pid);
    if (!r.ok && !pid) return false;
    fs.writeFileSync(path.join(dir(), `${id}.stopped`), new Date().toISOString());
    return true;
  }
  const rec = readPidFile(path.join(dir(), `${id}.pid`));
  if (!rec || liveness(rec, { image: 'node' }) !== 'alive') return false; // 別台主機的砍不到
  const { pid } = rec;
  // Windows：/T 連子程序（run-flow-card → run_locked → playwright → 瀏覽器）一起砍；環境鎖的持有程序死了，下一個人會自動接手（env_lock 看 PID）
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  else try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch { /* 已經結束 */ } }
  fs.writeFileSync(path.join(dir(), `${id}.stopped`), new Date().toISOString());
  return true;
}

// Windows：/T 連子程序（run-flow-card → run_locked → playwright → 瀏覽器）一起砍；環境鎖的持有程序死了，下一個人會自動接手（env_lock 看 PID）
function killTree(pid) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  else try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch { /* 已經結束 */ } }
}

export function reportOf(jobId) {
  const f = path.join(dir(), `${idOf(jobId)}_run.json`);
  if (!fs.existsSync(f)) return null;
  const r = JSON.parse(fs.readFileSync(f, 'utf8'));
  const abs = (x) => (x ? path.resolve(ROOT, x) : null);
  return { trace: abs(r.trace), report: abs(r.report), passed: r.passed, failed: (r.failed || []).length };
}

export const STUCK_MS = Number(process.env.FLOW_STUCK_MIN ?? 15) * 60e3; // FLOW_STUCK_MIN：自測時調短
export const MAX_RESTARTS = 2;
/**
 * job_closer 每輪對「處理中、進度寫固定流程」的工單呼叫：流程斷了就重啟（run_job 會從斷點接續）。
 * 回 'running'｜'stopped'｜'recent'｜'restarted'｜'gaveup'｜'gaveup-done'｜'not-accepting'（這台 QA_ACCEPT_JOBS=0）。重啟超過 MAX_RESTARTS 次 → giveUp(job) 一次（工單等人決定＋問題卡）。
 * 「最後動作」＝jsonl 和 pid 檔較新的那個（剛啟動還沒寫 jsonl 時不會被當成斷掉）。
 */
export function reviveIfStuck(jobId, { now = Date.now(), giveUp = () => {}, start = startFlow, running = isRunning } = {}) {
  const id = idOf(jobId);
  if (viaKanban()) return 'kanban'; // 斷了由 Hermes 收回、qa_runner 再認領；收回太多次由 runner 開問題卡
  if (running(id)) return 'running';
  if (start === startFlow && !acceptsJobs()) return 'not-accepting'; // 這台不接單：斷掉的交給另一台（D1）
  if (fs.existsSync(path.join(dir(), `${id}.stopped`))) return 'stopped'; // 人工停掉的不自動重啟
  const pidFile = path.join(dir(), `${id}.pid`);
  const last = Math.max(lastActivity(id), fs.existsSync(pidFile) ? fs.statSync(pidFile).mtimeMs : 0);
  if (now - last < STUCK_MS) return 'recent';
  const cntFile = path.join(dir(), `${id}.restarts`);
  const n = fs.existsSync(cntFile) ? Number(fs.readFileSync(cntFile, 'utf8')) : 0;
  if (n >= MAX_RESTARTS) {
    if (fs.existsSync(`${cntFile}.gaveup`)) return 'gaveup-done';
    giveUp(id, n);
    fs.writeFileSync(`${cntFile}.gaveup`, String(now));
    return 'gaveup';
  }
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(cntFile, String(n + 1));
  start(id);
  return 'restarted';
}

// CLI（總管在 Hermes 終端機、辦公室按鈕都用；終端機有 600 秒上限，不要直接跑 run_job）
//   node scripts/flow/start.mjs --job=<id>            背景啟動（斷了會接續）
//   node scripts/flow/start.mjs --job=<id> --fresh    從頭重跑
//   node scripts/flow/start.mjs --job=<id> --fresh --hint="<補充給 AI 的話>" --model=<ai_models.mjs 的代號>   照這些重跑（hint 空的＝拿掉；model 只有探索用）
//   node scripts/flow/start.mjs --job=<id> --show-again   印上次的補充和模型（JSON）
//   node scripts/flow/start.mjs --job=<id> --stop     停掉（工單改「退回」：使用者自己停的）
//   node scripts/flow/start.mjs --job=<id> --report   印出報告路徑（JSON）
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  loadEnv(); // QA_HOST_ID 在 server.env：沒讀的話 pid 檔會被當成別台寫的，--stop 只封存卡、流程沒停（12-29 容器）
  const argv = process.argv.slice(2);
  const id = (argv.find((a) => a.startsWith('--job=')) || '').slice(6).replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
  if (!id) { console.error('用法：node.exe scripts/flow/start.mjs --job=<工單 id> [--fresh|--stop|--report]'); process.exit(2); }
  const again = Object.fromEntries(['hint', 'model'].flatMap((k) => { const v = argv.find((a) => a.startsWith(`--${k}=`)); return v ? [[k, v.slice(k.length + 3).trim()]] : []; }));
  if (Object.keys(again).length) saveAgain(id, again);
  if (argv.includes('--show-again')) {
    console.log(JSON.stringify(readAgain(id)));
  } else if (argv.includes('--report')) {
    const r = reportOf(id);
    console.log(JSON.stringify(r));
    process.exit(r ? 0 : 1);
  } else if (argv.includes('--stop')) {
    const ok = stopFlow(id);
    // 流程被砍、來不及回報：辦公室員工列會一直停在「第 2/7 步」→ 代它回報做完（11-13 實測）
    if (ok) spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'office', 'ai_status.mjs'), 'done', '--role=業務流程員', '--note=固定流程人工停止'], { cwd: ROOT, windowsHide: true, timeout: 15000 });
    // 結果寫停在哪：做完的步驟（jsonl）＋停掉前的進度＋做到一半的檔案在哪（11-18 使用者：停掉要有紀錄）
    let where = '';
    try {
      const steps = fs.readFileSync(path.join(dir(), `${idOf(id)}.jsonl`), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).step).filter(Boolean);
      const st = JSON.parse(fs.readFileSync(path.join(dir(), `${idOf(id)}.status.json`), 'utf8'));
      where = `；停掉前進度：${st.progress || '—'}；做完的步驟：${steps.join('→') || '還沒有'}；做到一半的檔案：state/flows/${idOf(id)}_work`;
    } catch { /* 沒紀錄就只寫人工停止 */ }
    if (ok) spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'jobs', 'job.mjs'), 'update', `--id=${id}`, '--status=退回', `--result=你按了「停掉」，沒做完${where}`, '--progress=固定流程：已停掉'], { cwd: ROOT, windowsHide: true, timeout: 120000 });
    console.log(ok ? '已停掉，工單改「退回」' : '這張工單的固定流程沒在跑');
    process.exit(ok ? 0 : 1);
  } else {
    let pid;
    try { pid = startFlow(id, { fresh: argv.includes('--fresh') }); } catch (e) { console.log(e.message); process.exit(1); }
    if (viaKanban()) console.log(pid ? `已排進 Hermes 看板（卡 ${pid}），qa_runner 會接手跑${argv.includes('--fresh') ? '（從頭重跑）' : ''}；log：state/flows/${id}.log` : '這張工單已經在看板上排隊或在跑，不用再開');
    else console.log(pid ? `已在背景開始固定流程${argv.includes('--fresh') ? '（從頭重跑）' : ''}（pid ${pid}），工單會自己回寫進度與結果；log：state/flows/${id}.log` : '這張工單的固定流程已經在跑，不用再開');
  }
}
