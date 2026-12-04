// startFlow／isRunning：背景啟動、同一張不重開、跑完判斷為沒在跑。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-start-'));
const fake = path.join(tmp, 'fake_run_job.mjs');
fs.writeFileSync(fake, "setTimeout(() => { console.log('done', process.argv[2]); }, 4000);\n"); // 4 秒：Windows 查程式名稱（tasklist）忙的時候要 1～2 秒
process.env.FLOW_STATE_DIR = tmp;
process.env.FLOW_RUN_JOB = fake;
const { startFlow, isRunning } = await import('./start.mjs');
const JOB = 'c'.repeat(32);

test('背景啟動 → 在跑；同一張不重開；跑完 → 沒在跑、log 有輸出', async () => {
  const pid = startFlow(JOB);
  assert.ok(pid > 0);
  assert.equal(isRunning(JOB), true);
  assert.equal(startFlow(JOB), null);
  await new Promise((r) => setTimeout(r, 5500));
  assert.equal(isRunning(JOB), false);
  assert.match(fs.readFileSync(path.join(tmp, `${JOB}.log`), 'utf8'), new RegExp(`done --job=${JOB}`));
});

test('reviveIfStuck：在跑不動、剛動過不動、斷 15 分重啟、超過 2 次放棄一次', async () => {
  const { reviveIfStuck, STUCK_MS } = await import('./start.mjs');
  const id = 'd'.repeat(32);
  const starts = [];
  const gave = [];
  const opts = (now, running = false) => ({ now, running: () => running, start: (x) => { starts.push(x); fs.writeFileSync(path.join(tmp, `${x}.pid`), '0'); }, giveUp: (x, n) => gave.push(n) });
  fs.writeFileSync(path.join(tmp, `${id}.jsonl`), '{}\n');
  const t0 = fs.statSync(path.join(tmp, `${id}.jsonl`)).mtimeMs;
  assert.equal(reviveIfStuck(id, opts(t0 + STUCK_MS * 2, true)), 'running');
  assert.equal(reviveIfStuck(id, opts(t0 + 1000)), 'recent');
  const later = Date.now() + STUCK_MS * 2; // start() 會更新 pid 檔，所以每次要更晚
  assert.equal(reviveIfStuck(id, opts(later)), 'restarted');
  assert.equal(reviveIfStuck(id, opts(later + STUCK_MS * 2)), 'restarted');
  assert.equal(reviveIfStuck(id, opts(later + STUCK_MS * 4)), 'gaveup');
  assert.equal(reviveIfStuck(id, opts(later + STUCK_MS * 6)), 'gaveup-done');
  assert.equal(starts.length, 2);
  assert.deepEqual(gave, [2]);
});

test('stopFlow：砍掉在跑的流程、記人工停止；revive 不會自動重啟；--fresh 會帶參數', async () => {
  const { startFlow, stopFlow, isRunning, reviveIfStuck } = await import('./start.mjs');
  const id = 'f'.repeat(32);
  const pid = startFlow(id, { fresh: true }); // 假腳本帶 --fresh 會跑 60 秒
  assert.ok(pid > 0);
  assert.equal(isRunning(id), true);
  assert.equal(stopFlow(id), true);
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(isRunning(id), false);
  assert.equal(stopFlow(id), false);
  assert.equal(reviveIfStuck(id, { now: Date.now() + 3600e3 }), 'stopped');
});

test('reportOf：讀 _run.json 給絕對路徑；沒跑過回 null', async () => {
  const { reportOf } = await import('./start.mjs');
  const id = '1'.repeat(32);
  assert.equal(reportOf(id), null);
  fs.writeFileSync(path.join(tmp, `${id}_run.json`), JSON.stringify({ trace: 'test-results/x', report: 'test-results/x/results.json', passed: 3, failed: ['a'] }));
  const r = reportOf(id);
  assert.ok(path.isAbsolute(r.trace) && r.trace.endsWith(path.join('test-results', 'x')));
  assert.equal(r.passed, 3);
  assert.equal(r.failed, 1);
});

test('重開機後的舊 pid 檔：PID 剛好有人在用也不算在跑（D2）；別台主機寫的當在跑、不重開', async () => {
  const { pidRecord } = await import('../lib/proc_id.mjs');
  const id = 'e'.repeat(32);
  const f = path.join(tmp, `${id}.pid`);
  const rec = pidRecord(process.pid);
  fs.writeFileSync(f, JSON.stringify({ ...rec, boot: typeof rec.boot === 'number' ? rec.boot - 86400e3 : 'old-boot' }));
  assert.equal(isRunning(id), false);
  fs.writeFileSync(f, JSON.stringify({ ...rec, host: 'other-host' }));
  assert.equal(isRunning(id), true);
  assert.equal(startFlow(id), null);
  fs.writeFileSync(f, String(process.pid)); // 舊格式照讀
  assert.equal(isRunning(id), true);
});
