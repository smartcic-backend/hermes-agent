// 看板模式（QA_QUEUE=kanban）整合測試：暫存 HERMES_HOME 的 qa 看板＋真的 qa_runner.py＋真的 run_job.mjs（假依賴），不碰 Notion／.89。
//   node --test scripts/runner/runner.test.mjs
// 驗：同一張排兩次只一張卡；runner 認領 → run_job 跑完 → 卡 done；停掉 → 卡 blocked、程序沒了；
//     run_job 被硬砍 → 認領過期被收回 → 再認領 → 從斷點接著跑、測試只跑一次。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { hermesPython } from './kanban.mjs';
import { ROOT } from '../lib/paths.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-runner-'));
const home = path.join(tmp, 'hermes');
const deps = path.join(tmp, 'deps.mjs');
const calls = path.join(tmp, 'calls.txt');
fs.writeFileSync(deps, `import fs from 'node:fs';
const log = (k) => fs.appendFileSync(${JSON.stringify(calls)}, k + String.fromCharCode(10));
const killOnce = ${JSON.stringify(path.join(tmp, 'killed-once'))};
export default {
  showJob: () => ({ 工單: '重測資產管理的網段', 背景: '', 頁面: '' }),
  updateJob: (id, f) => log(id.slice(0, 4) + ' update ' + (f.status || '')),
  ensureFresh: (m) => ({ note: m }),
  matchJob: () => { log('matchJob'); return { rule: '重測功能', steps: [process.env.NO_TESTS ? '業務流程員|x|' : '業務流程員|x|tests/a.spec.ts'] }; },
  runTests: (j) => {
    log('runTests');
    if (process.env.SLOW_RUN) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.SLOW_RUN));
    return { tests: ['tests/a.spec.ts'], scope: 'assetsmanager', passed: 2, skipped: 0, failed: [], failedSig: [], trace: 't', report: 'r.json' };
  },
  loadKnown: () => { if (process.env.KILL_ONCE && !fs.existsSync(killOnce)) { fs.writeFileSync(killOnce, '1'); process.exit(9); } return {}; },
  report: () => {},
};
`);
const env = (extra = {}) => ({
  ...process.env, HERMES_HOME: home, QA_QUEUE: 'kanban', QA_BOARD: 'qa', FLOW_STATE_DIR: path.join(tmp, 'flows'), FLOW_DEPS: deps,
  FLOW_NO_PULL: '1', QA_NODE: process.execPath, PYTHONIOENCODING: 'utf-8', QA_ACCEPT_JOBS: '1', ...extra,
});
const py = (args, extra) => spawnSync(hermesPython(), ['-I', ...args], { encoding: 'utf8', env: env(extra), cwd: ROOT, timeout: 120_000 });
const adapter = (args, extra) => { const r = py([path.join(HERE, 'kanban_adapter.py'), ...args], extra); return JSON.parse(r.stdout.trim().split('\n').pop()); };
const runnerOnce = (extra) => py([path.join(HERE, 'qa_runner.py'), '--once'], extra);
const start = (job, args = [], extra) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'flow', 'start.mjs'), `--job=${job}`, ...args], { encoding: 'utf8', env: env(extra), cwd: ROOT, timeout: 120_000 });
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function waitCard(card, want, ms = 60_000) {
  const end = Date.now() + ms;
  let s;
  while (Date.now() < end) { s = adapter(['show', `--card=${card}`]); if (want.includes(s.status)) return s; sleep(500); }
  assert.fail(`卡 ${card} 等不到 ${want}，最後是 ${JSON.stringify(s)}`);
}
const runs = () => (fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8').split('\n').filter((l) => l === 'runTests').length : 0);

test('排兩次只有一張卡 → runner 認領 → run_job 跑完 → 卡 done、工單完成', () => {
  const job = 'a'.repeat(32);
  const s1 = start(job);
  const s2 = start(job);
  assert.equal(s1.status, 0, s1.stderr);
  assert.match(s1.stdout, /已排進 Hermes 看板/);
  assert.match(s2.stdout, /已經在看板上排隊或在跑/);
  const card = adapter(['find', `--job=${job}`]).card;
  assert.ok(card);
  const r = runnerOnce();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`認領 ${card}`));
  const done = waitCard(card, ['done', 'blocked']);
  assert.equal(done.status, 'done', JSON.stringify(done));
  assert.match(done.result, /^完成/);
  assert.match(fs.readFileSync(calls, 'utf8'), /aaaa update 完成/);
  // 跑完再排 → 新的一張（重跑）
  start(job);
  assert.notEqual(adapter(['find', `--job=${job}`]).card, card);
});

test('停掉：卡 blocked、run_job 程序沒了、不會被再認領', () => {
  const job = 'b'.repeat(32);
  start(job);
  const card = adapter(['find', `--job=${job}`]).card;
  runnerOnce({ SLOW_RUN: '60000' });
  waitCard(card, ['running']);
  sleep(2000);
  // run_job 自己寫的 pid 檔（proc_id 格式：JSON，含 boot、image）
  const rec = JSON.parse(fs.readFileSync(path.join(tmp, 'flows', `${job}.pid`), 'utf8'));
  assert.match(String(rec.image), /node/);
  const pid = rec.pid;
  const st = start(job, ['--stop'], { SLOW_RUN: '60000' });
  assert.equal(st.status, 0, st.stdout + st.stderr);
  assert.equal(adapter(['show', `--card=${card}`]).status, 'blocked');
  sleep(2000);
  let alive = true;
  try { process.kill(pid, 0); } catch { alive = false; }
  assert.equal(alive, false, 'run_job 應該被砍掉');
  const again = runnerOnce();
  assert.doesNotMatch(again.stdout, new RegExp(`認領 ${card}`));
});

test('run_job 被硬砍 → 認領過期被收回 → 再認領、從 checkKnown 接著跑、測試只跑一次', () => {
  const job = 'c'.repeat(32);
  const before = runs();
  start(job);
  const card = adapter(['find', `--job=${job}`]).card;
  runnerOnce({ KILL_ONCE: '1', QA_CLAIM_TTL: '3' });
  // 第一次在 checkKnown 被砍（結束碼 9），沒收尾 → 卡還是 running，陪跑程序跟著結束、不再心跳
  sleep(6000);
  assert.equal(adapter(['show', `--card=${card}`]).status, 'running');
  const r = runnerOnce({ KILL_ONCE: '1', QA_CLAIM_TTL: '60' });
  assert.match(r.stdout, /收回 1 張過期的認領/, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`認領 ${card}`));
  const done = waitCard(card, ['done', 'blocked']);
  assert.equal(done.status, 'done', JSON.stringify(done));
  assert.equal(runs() - before, 1, '測試只能跑一次（從斷點接續）');
  assert.match(fs.readFileSync(path.join(tmp, 'flows', `${job}.log`), 'utf8'), /接著上次做：從「checkKnown」開始/);
});

test('一直斷 → 收回 2 次後 Hermes 停住（gave_up）→ 開問題卡、工單等人決定，只開一次', () => {
  const job = 'd'.repeat(32);
  const notify = path.join(tmp, 'notify.txt');
  const x = { KILL_ALWAYS: '1', QA_CLAIM_TTL: '2', QA_RUNNER_NOTIFY_LOG: notify };
  fs.writeFileSync(deps.replace('deps.mjs', 'deps_always.mjs'), fs.readFileSync(deps, 'utf8').replace("process.env.KILL_ONCE && !fs.existsSync(killOnce)", 'process.env.KILL_ALWAYS'));
  x.FLOW_DEPS = deps.replace('deps.mjs', 'deps_always.mjs');
  start(job);
  const card = adapter(['find', `--job=${job}`]).card;
  let s;
  for (let i = 0; i < 8; i++) {
    runnerOnce(x);
    sleep(4000);
    s = adapter(['show', `--card=${card}`]);
    if (s.status === 'blocked') break;
  }
  assert.equal(s.status, 'blocked', JSON.stringify(s));
  runnerOnce(x);
  runnerOnce(x);
  const lines = fs.readFileSync(notify, 'utf8').trim().split('\n');
  assert.equal(lines.filter((l) => l.startsWith('scripts/jobs/question_card.mjs')).length, 1, lines.join('\n'));
  assert.match(lines.join('\n'), new RegExp(`scripts/jobs/job.mjs update --id=${job} --status=等人決定`));
});

test('流程跑完停住（等人決定）不算「斷太多次」，不開問題卡', () => {
  const job = 'f'.repeat(32);
  const notify = path.join(tmp, 'notify2.txt');
  start(job);
  const card = adapter(['find', `--job=${job}`]).card;
  const got = adapter(['claim', `--card=${card}`, '--ttl=60']);
  adapter(['block', `--card=${card}`, `--lock=${got.lock}`, '--reason=等人決定：有新失敗']);
  runnerOnce({ QA_RUNNER_NOTIFY_LOG: notify });
  assert.equal(fs.existsSync(notify), false);
});

test('等人決定 → 人在看板 unblock → runner 再認領、run_job 從頭重跑（不是印「已經跑完」）', () => {
  const job = '9'.repeat(32);
  const x = { NO_TESTS: '1' };
  start(job, [], x);
  const card = adapter(['find', `--job=${job}`]).card;
  runnerOnce(x);
  const first = waitCard(card, ['blocked', 'done']);
  assert.equal(first.status, 'blocked', JSON.stringify(first));
  assert.match(first.reason, /^等人決定：這個功能沒有畫面版的測試/);
  const before = fs.readFileSync(calls, 'utf8').split('\n').filter((l) => l === 'matchJob').length;
  py([path.join(HERE, 'kanban_adapter.py'), 'q-list']); // 暖機
  spawnSync(hermesPython(), ['-I', '-c', `import sys; sys.path.insert(0, ${JSON.stringify(HERE)})\nimport kanban_adapter as ka\nc = ka.conn()\nka.kb.unblock_task(c, ${JSON.stringify(card)})`], { env: env(x), encoding: 'utf8' });
  const r = runnerOnce(x);
  assert.match(r.stdout, new RegExp(`認領 ${card}`), r.stdout + r.stderr);
  // 同一個原因 unblock 後又停住：Hermes 移到 triage（BLOCK_RECURRENCE_LIMIT=2），等人看
  const second = waitCard(card, ['blocked', 'triage', 'done']);
  assert.equal(second.status, 'triage');
  assert.match(second.reason, /等人決定/);
  const after = fs.readFileSync(calls, 'utf8').split('\n').filter((l) => l === 'matchJob').length;
  assert.ok(after > before, '第二次有真的重跑 readJob');
  assert.match(fs.readFileSync(path.join(tmp, 'flows', `${job}.log`), 'utf8'), /在看板被重新排進來 → 從頭重跑/);
  // triage 的卡按重跑（start）→ 同一張重新排隊，不另開新卡
  start(job, [], x);
  assert.equal(adapter(['show', `--card=${card}`]).status, 'ready');
  assert.equal(adapter(['find', `--job=${job}`]).card, card);
});

test('QA_ACCEPT_JOBS=0（這台不接單）→ 不認領、卡留在 ready；拿掉就認領', () => {
  const job = '7'.repeat(32);
  start(job);
  const card = adapter(['find', `--job=${job}`]).card;
  for (const v of ['0', 'off', ' FALSE ']) {
    const r = runnerOnce({ QA_ACCEPT_JOBS: v });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /QA_ACCEPT_JOBS=0（不接單）/);
    assert.doesNotMatch(r.stdout, new RegExp(`認領 ${card}`));
    assert.equal(adapter(['show', `--card=${card}`]).status, 'ready');
  }
  const r = runnerOnce();
  assert.match(r.stdout, new RegExp(`認領 ${card}`), r.stdout + r.stderr);
  assert.equal(waitCard(card, ['done', 'blocked']).status, 'done');
});

test('同時開兩支 runner：第二支直接結束', () => {
  const lock = path.join(tmp, 'flows', 'qa_runner.lock');
  fs.writeFileSync(lock, String(process.pid)); // 假裝有一支活著的 runner（這個測試程序）
  const r = runnerOnce();
  assert.match(r.stdout, /另一支 qa_runner 在跑/);
  fs.rmSync(lock);
});

// 12-08 使用者：不叫 AI 的工單開單就跑（start.mjs 叫 qa_runner --card），不等排程那輪、不動別張排隊中的卡
test('--card：只認領那一張 → 跑完 done；別張還在排隊', () => {
  const [a, b] = ['c'.repeat(32), 'd'.repeat(32)];
  start(a); start(b);
  const [ca, cb] = [a, b].map((j) => adapter(['find', `--job=${j}`]).card);
  const r = py([path.join(HERE, 'qa_runner.py'), `--card=${ca}`]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`開單就跑：認領 ${ca}`));
  assert.equal(waitCard(ca, ['done', 'blocked']).status, 'done');
  assert.equal(adapter(['show', `--card=${cb}`]).status, 'ready');
  // 已經不是 ready 的卡：認領不到，不重開
  const again = py([path.join(HERE, 'qa_runner.py'), `--card=${ca}`]);
  assert.match(again.stdout, /認領不到/);
});
