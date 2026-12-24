// 固定流程入口（D38）：一張 Notion 工單 → 選流程 → 跑完 → 回寫工單。
//
//   node scripts/flow/run_job.mjs --job=<工單 id 或網址>
//   node scripts/flow/run_job.mjs --job=<id> --fresh     不接續上次，從頭跑
//
// 同一張工單重跑＝從上次斷掉的那步接著做（checkpoint 在 state/flows/checkpoints.sqlite）；已做完的只印結果。
// 每步一行紀錄：state/flows/<工單>.jsonl。
// FLOW_STOP_AFTER=<步驟>：跑完那步就停（乾淨暫停；硬砍的接續由 run_job.test.mjs 驗）。
// 結束碼：0 做完（完成／等人決定）；1 失敗；2 參數不對；3 這類工單還沒有固定流程（沒動工單）；4 停在 FLOW_STOP_AFTER。
//
// 由 qa_runner 從 Hermes 看板認領來跑時（QA_QUEUE=kanban）多帶 --card=<卡> --lock=<認領鎖>：
// 開一支陪跑程序每分鐘心跳（認領沒了＝人工停止或被收回 → 它會砍掉這整棵程序樹）；跑完照結果把卡 complete（完成）或 block（其他）。
import { flowDir } from './flow_dir.mjs';
import { failSummary } from '../lib/fail_reason.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildRetest, defaultDeps as retestDeps, ROOT } from './retest.mjs';
import { buildDocCompare, DOC_RULES } from './doc_compare.mjs';
import { VARIANTS } from './variants.mjs';
import { buildUpdateDoc, UPDATE_RULES } from './update_doc.mjs';
import { buildWriteTest, WRITE_RULES } from './write_test.mjs';
import { buildIssueRetest, ISSUE_RULES } from './issue_retest.mjs';
import { kanban, startKeepalive } from '../runner/kanban.mjs';
import { writePidFile } from '../lib/proc_id.mjs';
import { syncMain } from '../github/git_sync.mjs';

const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const jobId = (arg('job') || '').replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
if (!jobId) { console.error('[run_job] 要帶 --job=<工單 id 或網址>'); process.exit(2); }
const card = arg('card');
const lock = arg('lock');
if (card && lock) startKeepalive({ card, lock, ttl: Number(process.env.QA_CLAIM_TTL || 900) });
if (card) process.env.QA_CARD = card; // ask_ai 開的 AI 子卡記上是哪張工單卡開的
// 辦公室「即時畫面」（12-08）：這張工單底下開的瀏覽器（探索、playwright 測試）把畫面寫到這裡，plugin_api /live-frame 給辦公室（scripts/lib/live_view.cjs）
process.env.QA_LIVE_FILE = path.join(flowDir(), `${jobId}_live.jpg`);
// 看板卡收尾：完成 → complete；其他（等人決定、失敗、不收）→ block 寫原因，人在看板／辦公室看得到
function settleCard(status, text) {
  if (!card || !lock) return;
  const msg = `${status}：${String(text || '').replace(/\s+/g, ' ').slice(0, 900)}`;
  const r = status === '完成' ? kanban('complete', { card, lock, summary: msg }) : kanban('block', { card, lock, reason: msg });
  if (!r.ok) console.warn(`[run_job] 看板卡 ${card} 收尾沒成功（可能已被人工停止或收回）：${r.why || ''}`);
}

// FLOW_STATE_DIR／FLOW_DEPS：只給單元測試（換暫存資料夾、換假依賴模組的 default export）
const dir = flowDir();
const deps = process.env.FLOW_DEPS ? (await import(pathToFileURL(process.env.FLOW_DEPS).href)).default : undefined;
fs.mkdirSync(dir, { recursive: true });
// 即時畫面的暫存（_live.jpg、.watch、寫到一半被砍留下的 .tmp）只在這張工單跑的時候有用；不管從哪個出口結束都清掉。
// 不補硬砍（SIGKILL）：那種沒有 exit 事件，留的檔下次這張工單重跑結束時會一起清。
process.on('exit', () => {
  const live = path.basename(process.env.QA_LIVE_FILE);
  for (const f of fs.readdirSync(dir)) if (f === live || f.startsWith(`${live}.`)) fs.rmSync(path.join(dir, f), { force: true });
});

// 拉 GitHub main 改在 scripts/flow/start.mjs 的 startFlow 做（D3，12-01）：只在沒有別的流程在跑時拉，見 scripts/github/git_sync.mjs
// 看板模式（qa_runner 帶 --card 開進來）不經 startFlow → 這兩件在這裡做：pid 檔照 proc_id 格式寫（辦公室、job_closer、git_sync 判斷死活用）、拉 main
if (card) {
  writePidFile(path.join(dir, `${jobId}.pid`), process.pid, { image: path.basename(process.execPath).toLowerCase() });
  const synced = syncMain({ except: jobId });
  if (synced) console.log(`[run_job] ${synced}`);
}
// SQLite 是原生模組，跟 npm install 時的 Node 版本綁死；用別的 Node（例：Hermes 自帶的 tools\node-26）跑會 ERR_DLOPEN_FAILED（11-13 按鈕開單實測）
let checkpointer;
try {
  const { SqliteSaver } = await import('@langchain/langgraph-checkpoint-sqlite');
  checkpointer = SqliteSaver.fromConnString(path.join(dir, 'checkpoints.sqlite'));
  await checkpointer.getTuple({ configurable: { thread_id: '_probe' } }); // 原生模組在第一次用到時才載入
} catch (e) {
  console.error(`[run_job] 用錯 Node 版本（現在 ${process.version}，路徑 ${process.execPath}）：SQLite 模組載入失敗。請用專案的 Node（安裝 node_modules 的那一個）執行；${String(e.message).split(/\r?\n/)[0]}`);
  settleCard('失敗', `用錯 Node 版本（${process.version}），SQLite 模組載入失敗`);
  process.exit(1);
}
const stopAfter = process.env.FLOW_STOP_AFTER;
// 選流程：先看工單配到哪條規則（比對文件 → doc_compare；已更版 → update_doc；variants.mjs 裡登記的 → retest 換掉幾步；其他照舊 retest，retest 自己會擋不收的規則）
let flow = 'retest';
let variant;
try {
  const j = (deps?.showJob || retestDeps.showJob)(jobId);
  const m = (deps?.matchJob || retestDeps.matchJob)({ title: j.工單, context: j.背景, page: j.頁面 });
  if (DOC_RULES.includes(m.rule)) flow = 'doc';
  else if (UPDATE_RULES.includes(m.rule)) flow = 'update';
  else if (WRITE_RULES.includes(m.rule)) flow = 'write';
  else if (ISSUE_RULES.includes(m.rule)) flow = 'issue';
  else if (VARIANTS[m.rule]) variant = VARIANTS[m.rule];
} catch { /* 讀不到工單：交給 retest 的 readJob 報錯 */ }
const build = { doc: buildDocCompare, update: buildUpdateDoc, write: buildWriteTest, issue: buildIssueRetest }[flow] || buildRetest;
const graph = build(deps, { checkpointer, logDir: dir, interruptAfter: stopAfter ? [stopAfter] : undefined, variant });

// thread＝工單；--fresh 換一個新的 thread
const threadFile = path.join(dir, `${jobId}.thread`);
let thread = fs.existsSync(threadFile) ? fs.readFileSync(threadFile, 'utf8').trim() : jobId;
if (process.argv.includes('--fresh')) { thread = `${jobId}-${Date.now()}`; fs.writeFileSync(threadFile, thread); }
// durability:'sync'：每步做完就寫進 checkpoint 再往下（預設 async 被硬砍時最後一步可能沒存，重啟後從頭跑；11-13 a9 H4）
const config = { configurable: { thread_id: thread }, durability: 'sync' };

const before = await graph.getState(config);
// 寫測試一次一張（D3）：兩張同時寫，彼此新增的測試檔會被對方當成「AI 多改的檔」擋掉，commit 也會撞。已經跑完的不用排
let releaseWrite = () => {};
if (flow === 'write' && !deps && !(before.values?.status && !before.next?.length)) {
  const { waitLock } = await import('../lib/file_lock.mjs');
  releaseWrite = await waitLock('write-test', { purpose: `寫測試工單 ${jobId}`, onWait: (h) => console.log(`[run_job] 排隊中：另一張寫測試工單在跑（PID ${h?.pid ?? '?'}，${h?.purpose || ''}），等它做完再開始`) });
}
let out;
if (before.next?.length) {
  console.log(`[run_job] 接著上次做：從「${before.next.join('、')}」開始`);
  out = await graph.invoke(null, config);
} else if (before.values?.jobId && !before.values?.status) {
  // 有做到一半的紀錄、卻看不出下一步：不從頭重跑（會重跑測試、可能重複建單），交人處理
  console.error(`[run_job] 這張工單有做到一半的紀錄，但看不出下一步，不自動重跑；要重來加 --fresh（紀錄：state/flows/${jobId}.jsonl）`);
  settleCard('等人決定', `有做到一半的紀錄但看不出下一步，不自動重跑；要重來用辦公室「從頭重跑」（紀錄 state/flows/${jobId}.jsonl）`);
  process.exit(1);
} else if (before.values?.status && card) {
  // 看板：跑完的工單又被認領＝人在看板回答／unblock 了（契約_只用Hermes看板.md 階段 2）
  const draft = kanban('q-pending', { card, key: `doc-draft-${jobId}` });
  if (draft.id) {
    // 文件草稿的問題：照答案發佈／收尾（以前辦公室回答時 todo_actions 做的事）
    console.log(`[run_job] 文件草稿的問題 ${draft.id} 已回答「${draft.answer}」→ 照答案發佈／收尾`);
    const { spawnSync } = await import('node:child_process');
    const [choice, ...note] = String(draft.answer).split(/[｜；]/);
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'flow', 'doc_publish.mjs'), `--job=${jobId}`, `--choice=${choice.trim()}`, ...(note.length ? [`--note=${note.join('；').trim()}`] : [])], { cwd: ROOT, encoding: 'utf8', timeout: 6 * 60e3 });
    kanban('q-used', { card, id: draft.id });
    const all = `${r.stdout || ''}${r.stderr || ''}`.trim();
    const text = r.status ? `發佈沒做完：${failSummary(all)}` : all || '發佈完成';
    out = { status: r.status ? '失敗' : '完成', result: text, aiCalls: 0 };
  } else {
    // 其他（寫測試要人回答、等人決定後要再跑）：換新的 thread 從頭跑；AI 會用 question_card list 讀到看板上的答案
    thread = `${jobId}-${Date.now()}`;
    fs.writeFileSync(threadFile, thread);
    config.configurable.thread_id = thread;
    console.log(`[run_job] 這張工單上次已經跑完（${before.values.status}），在看板被重新排進來 → 從頭重跑（看板上的回答 AI 讀得到）`);
    out = await graph.invoke({ jobId }, config);
  }
} else if (before.values?.status) {
  console.log(`[run_job] 這張工單已經跑完（${before.values.status}）；要重跑加 --fresh`);
  out = before.values;
} else {
  out = await graph.invoke({ jobId }, config);
}

releaseWrite();
const after = await graph.getState(config);
if (after.next?.length) { console.log(`[run_job] 停在 FLOW_STOP_AFTER=${stopAfter}，下一步「${after.next.join('、')}」；再跑一次會接著做`); process.exitCode = 4; }
else if (out.status === '不收') { console.log(`[run_job] ${out.result}（沒動工單）`); settleCard('不收', out.result); process.exitCode = 3; }
else {
  console.log(`[run_job] ${out.status}｜AI ${out.aiCalls ?? 0} 次\n${out.result}`);
  settleCard(out.status, out.result);
  process.exitCode = out.status === '失敗' ? 1 : 0;
}
