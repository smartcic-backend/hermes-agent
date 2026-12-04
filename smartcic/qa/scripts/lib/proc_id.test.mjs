// proc_id.mjs 的驗證：node --test scripts/lib/proc_id.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { bootId, hostId, liveness, parsePid, pidRecord, readPidFile, writePidFile } from './proc_id.mjs';

test('舊格式（純數字）讀得懂；亂碼、空的回 null', () => {
  assert.deepEqual(parsePid('1234\n'), { pid: 1234 });
  assert.equal(parsePid(''), null);
  assert.equal(parsePid('abc'), null);
  assert.equal(parsePid('{"x":1}'), null);
});

test('寫進去再讀出來：有 pid、host、boot', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'procid-')), 'x.pid');
  writePidFile(f, process.pid);
  const r = readPidFile(f);
  assert.equal(r.pid, process.pid);
  assert.equal(r.host, hostId());
  assert.ok(r.boot != null);
  assert.equal(liveness(r), 'alive');
});

test('自己這支程序：活著；舊格式（沒 boot）也算活著', () => {
  assert.equal(liveness(pidRecord(process.pid)), 'alive');
  assert.equal(liveness({ pid: process.pid }), 'alive');
});

test('上一次開機寫的：就算 PID 剛好有人在用也算死的', () => {
  const old = typeof bootId() === 'number' ? bootId() - 3600e3 : 'other-boot-id';
  assert.equal(liveness({ ...pidRecord(process.pid), boot: old }), 'dead');
});

test('Windows 開機時間每次算有幾秒誤差：2 分鐘內當同一次開機', () => {
  if (typeof bootId() !== 'number') return;
  assert.equal(liveness({ ...pidRecord(process.pid), boot: bootId() + 30e3 }), 'alive');
});

test('PID 被重用（啟動時間對不上）：死的', () => {
  const rec = { ...pidRecord(process.pid), start: '111' };
  assert.equal(liveness(rec, { start: () => '222' }), 'dead');
  assert.equal(liveness(rec, { start: () => '111' }), 'alive');
  assert.equal(liveness(rec, { start: () => null }), 'alive'); // 這台拿不到啟動時間就不比
});

test('別台主機寫的：other-host；QA_HOST_ID 蓋過主機名稱', () => {
  assert.equal(liveness({ ...pidRecord(process.pid), host: 'some-other-host' }), 'other-host');
  const keep = process.env.QA_HOST_ID;
  process.env.QA_HOST_ID = 'qa-112';
  try {
    assert.equal(hostId(), 'qa-112');
    assert.equal(liveness({ pid: process.pid, host: 'qa-112' }), 'alive');
  } finally { if (keep === undefined) delete process.env.QA_HOST_ID; else process.env.QA_HOST_ID = keep; }
});

test('程序結束了：死的', () => {
  assert.equal(liveness({ ...pidRecord(process.pid), pid: 999999 }, { alive: () => false }), 'dead');
  assert.equal(liveness(null), 'dead');
});
