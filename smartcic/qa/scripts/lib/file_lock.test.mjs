// file_lock.mjs、git_sync.mjs 的驗證：node --test scripts/lib/file_lock.test.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'file-lock-'));
process.env.QA_LOCK_DIR = path.join(tmp, 'locks');
process.env.FLOW_STATE_DIR = path.join(tmp, 'flows');
fs.mkdirSync(process.env.FLOW_STATE_DIR);
const { tryLock, holder, withLockSync, waitLock, lockFile } = await import('./file_lock.mjs');
const { runningFlows, syncMain } = await import('../github/git_sync.mjs');
const { pidRecord } = await import('./proc_id.mjs');

test('拿到後別人拿不到；放掉後拿得到', () => {
  const r = tryLock('a', { purpose: '測試' });
  assert.ok(r);
  assert.equal(tryLock('a'), null);
  assert.equal(holder('a').purpose, '測試');
  r();
  assert.equal(holder('a'), null);
  const r2 = tryLock('a');
  assert.ok(r2);
  r2();
});

test('持有程序死了（或上一次開機的）＝殘留，直接接手', () => {
  fs.writeFileSync(lockFile('b'), JSON.stringify({ ...pidRecord(process.pid), pid: 999999 }));
  const r = tryLock('b');
  assert.ok(r, '死掉的持有者應該被接手');
  r();
  fs.writeFileSync(lockFile('b'), String(999999)); // 舊格式
  const r2 = tryLock('b');
  assert.ok(r2);
  r2();
});

test('別台主機拿的不碰', () => {
  fs.writeFileSync(lockFile('c'), JSON.stringify({ ...pidRecord(process.pid), host: 'other-host' }));
  assert.equal(tryLock('c'), null);
  fs.rmSync(lockFile('c'));
});

test('withLockSync：做完放鎖；fn 丟錯也放鎖；等太久丟錯', () => {
  assert.equal(withLockSync('d', () => 42), 42);
  assert.equal(holder('d'), null);
  assert.throws(() => withLockSync('d', () => { throw new Error('壞'); }), /壞/);
  assert.equal(holder('d'), null);
  const r = tryLock('d');
  assert.throws(() => withLockSync('d', () => 1, { waitMs: 300, pollMs: 50 }), /等「d」鎖太久/);
  r();
});

test('waitLock：排隊，前一個放掉就拿到；只通知一次在等', async () => {
  const r = tryLock('e');
  let told = 0;
  const p = waitLock('e', { pollMs: 50, onWait: () => told++ });
  await new Promise((res) => setTimeout(res, 200));
  r();
  const r2 = await p;
  assert.equal(told, 1);
  assert.ok(holder('e'));
  r2();
});

test('git_sync：有別的固定流程在跑就不拉；自己那張不算', async () => {
  const live = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'ignore' });
  try {
    const A = 'a'.repeat(32);
    fs.writeFileSync(path.join(process.env.FLOW_STATE_DIR, `${A}.pid`), JSON.stringify(pidRecord(live.pid)));
    fs.writeFileSync(path.join(process.env.FLOW_STATE_DIR, `${'b'.repeat(32)}.pid`), '999999');
    assert.deepEqual(runningFlows(), [A]);
    assert.deepEqual(runningFlows({ except: A }), []);
    assert.match(syncMain(), /還有 1 張工單的固定流程在跑，先不拉/);
    process.env.FLOW_NO_PULL = '1';
    assert.match(syncMain({ except: A }), /FLOW_NO_PULL/);
  } finally { delete process.env.FLOW_NO_PULL; live.kill(); }
});
