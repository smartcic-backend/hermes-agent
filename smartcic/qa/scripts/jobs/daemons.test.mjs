// daemons.mjs：重開間隔、掛了會重開、stop 會把程式關掉且不再重開。用假程式，不碰 Notion／Hermes。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { nextDelay, supervise, DAEMONS, daemonList } from './daemons.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('nextDelay：跑夠久才掛＝5 秒；剛開就掛＝倍增、最多 300 秒', () => {
  assert.equal(nextDelay(120000, 0), 5000);
  assert.equal(nextDelay(1000, 1), 5000);
  assert.equal(nextDelay(1000, 2), 10000);
  assert.equal(nextDelay(1000, 3), 20000);
  assert.equal(nextDelay(1000, 20), 300000);
});

test('DAEMONS：參數跟 Windows 排程一樣', () => {
  assert.deepEqual(DAEMONS.map((d) => d.args.join(' ')), [
    'scripts/notion/notion_watch.mjs --interval=60 --wake',
    'scripts/jobs/job_closer.mjs --interval=30',
  ]);
});

test('daemonList：舊做法兩支；看板模式多 qa_runner（Hermes 的 Python、-I、QA_NODE）＋每天備份看板', () => {
  assert.deepEqual(daemonList({ mode: 'direct' }).map((d) => d.name), ['notion_watch', 'job_closer']);
  const k = daemonList({ mode: 'kanban', python: () => '/opt/hermes/venv/bin/python' });
  assert.deepEqual(k.map((d) => d.name), ['notion_watch', 'job_closer', 'qa_runner', 'kanban_backup']);
  const r = k.find((d) => d.name === 'qa_runner');
  assert.equal(r.cmd, '/opt/hermes/venv/bin/python');
  assert.deepEqual(r.args, ['-I', 'scripts/runner/qa_runner.py']);
  assert.equal(r.env.QA_NODE, process.execPath);
  assert.equal(r.env.PYTHONIOENCODING, 'utf-8');
  assert.deepEqual(k.at(-1).args, ['-I', 'scripts/runner/kanban_backup.py', '--every=86400']);
});

test('d.cmd／d.env 有給就用：不是 node 的程式也顧得到', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daemons-'));
  fs.writeFileSync(path.join(dir, 'env.mjs'), "console.log('X=' + process.env.DAEMON_X); process.exit(0);");
  const logs = [];
  const k = supervise({ name: 'envy', cmd: process.execPath, args: ['env.mjs'], env: { DAEMON_X: 'ok' } }, { cwd: dir, logDir: path.join(dir, 'state'), log: (m) => logs.push(m) });
  for (let t = 0; t < 100 && !logs.some((m) => m.includes('結束碼 0')); t++) await sleep(100);
  await k.stop();
  assert.match(fs.readFileSync(path.join(dir, 'state', 'envy.log'), 'utf8'), /X=ok/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('掛了會重開；輸出寫 state/<名稱>.log；stop 後不再重開', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daemons-'));
  fs.writeFileSync(path.join(dir, 'die.mjs'), "console.log('跑了一次'); process.exit(2);");
  const logs = [];
  const k = supervise({ name: 'fake', args: ['die.mjs'] }, { cwd: dir, logDir: path.join(dir, 'state'), log: (m) => logs.push(m), opts: { base: 50, minUptime: 60000 } });
  // 等到重開 3 次（全部測試一起跑時機器很忙，開一支 node 可能要好幾百毫秒），最多 10 秒
  // 數「結束」不數「開了」：剛開的那支可能還沒寫 log 就被 stop
  const count = () => logs.filter((m) => m.includes('結束碼 2')).length;
  for (let t = 0; t < 100 && count() < 3; t++) await sleep(100);
  await k.stop();
  const opened = count();
  assert.ok(opened >= 3, `應該重開好幾次，實際 ${opened}：${logs.join(' | ')}`);
  assert.ok(logs.some((m) => m.includes('結束碼 2')));
  const out = fs.readFileSync(path.join(dir, 'state', 'fake.log'), 'utf8');
  assert.ok((out.match(/跑了一次/g) || []).length >= 3);
  const after = logs.length;
  await sleep(400);
  assert.equal(logs.length, after, 'stop 後不該再重開');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('stop 會把還在跑的程式關掉', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daemons-'));
  fs.writeFileSync(path.join(dir, 'live.mjs'), 'setInterval(() => {}, 1000);');
  const k = supervise({ name: 'live', args: ['live.mjs'] }, { cwd: dir, out: 'ignore', log: () => {} });
  await sleep(300);
  const pid = k.pid;
  assert.ok(pid);
  await k.stop();
  assert.throws(() => process.kill(pid, 0), 'stop 後程式應該已經結束');
  fs.rmSync(dir, { recursive: true, force: true });
});
