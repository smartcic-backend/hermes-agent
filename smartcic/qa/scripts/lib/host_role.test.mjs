// host_role.mjs（D1）的驗證：node --test scripts/lib/host_role.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { acceptsJobs } from './host_role.mjs';
import { paths } from './paths.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'host-role-'));
const envFile = path.join(tmp, '.env');

test('沒設＝接；0／false／off＝不接；環境變數優先於 .env', () => {
  assert.equal(acceptsJobs({ env: {}, envFile }), true);
  for (const v of ['0', 'false', 'OFF', ' no ']) assert.equal(acceptsJobs({ env: { QA_ACCEPT_JOBS: v }, envFile }), false, v);
  assert.equal(acceptsJobs({ env: { QA_ACCEPT_JOBS: '1' }, envFile }), true);
  fs.writeFileSync(envFile, 'X=1\nQA_ACCEPT_JOBS=0 # 轉換期\n');
  assert.equal(acceptsJobs({ env: {}, envFile }), false);
  assert.equal(acceptsJobs({ env: { QA_ACCEPT_JOBS: '1' }, envFile }), true);
});

test('不接單時 startFlow 丟錯、reviveIfStuck 回 not-accepting、接單（flow/intake.mjs）什麼都不動', async () => {
  const flows = path.join(tmp, 'flows');
  fs.mkdirSync(flows);
  const env = { ...process.env, QA_ACCEPT_JOBS: '0', FLOW_STATE_DIR: flows, FLOW_STUCK_MIN: '0', FLOW_RUN_JOB: path.join(tmp, 'never.mjs') };
  const code = `import { startFlow, reviveIfStuck } from ${JSON.stringify(new URL('../flow/start.mjs', import.meta.url).href)};
    let err = ''; try { startFlow('${'a'.repeat(32)}'); } catch (e) { err = e.message; }
    console.log(JSON.stringify({ err, revive: reviveIfStuck('${'b'.repeat(32)}') }));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env, encoding: 'utf8' });
  const o = JSON.parse(r.stdout.trim());
  assert.match(o.err, /QA_ACCEPT_JOBS=0/);
  assert.equal(o.revive, 'not-accepting');
  assert.equal(fs.readdirSync(flows).length, 0, '不接單不能留下任何 pid／log');
  const jobs = path.join(tmp, 'jobs.json');
  fs.writeFileSync(jobs, JSON.stringify([{ source: '工單', pageId: 'c'.repeat(32), title: 'x' }]));
  const w = spawnSync(process.execPath, [paths.scripts('flow', 'intake.mjs')], { env: { ...env, AI_JOBS_FILE: jobs, NOTION_TOKEN: 'x', NOTION_API_BASE: 'http://127.0.0.1:9' }, encoding: 'utf8', timeout: 30000 });
  assert.equal(w.status, 0, w.stderr);
  assert.match(w.stdout, /不接單/);
});

test('沒有螢幕（QA_OPEN_MODE=web）：headless；open_job 把看畫面拿掉', async () => {
  const { headless } = await import('./host_role.mjs');
  assert.equal(headless({ env: {}, envFile: path.join(tmp, 'none') }), false);
  assert.equal(headless({ env: { QA_OPEN_MODE: 'web' } }), true);
  assert.equal(headless({ env: { QA_OPEN_MODE: 'local' } }), false);
  const { parseArgs } = await import('../flow/open_job.mjs');
  const keep = process.env.QA_OPEN_MODE;
  try {
    process.env.QA_OPEN_MODE = 'web';
    assert.equal(parseArgs(['--type=retest', '--headed=1']).headed, false);
    process.env.QA_OPEN_MODE = 'local';
    assert.equal(parseArgs(['--type=retest', '--headed=1']).headed, true);
  } finally { if (keep === undefined) delete process.env.QA_OPEN_MODE; else process.env.QA_OPEN_MODE = keep; }
});

test('AI 自動 push（12-01）：沒設＝不推；QA_AUTO_PUSH=1 才推；.env 也認', async () => {
  const { autoPush } = await import('./host_role.mjs');
  assert.equal(autoPush({ env: {}, envFile: path.join(tmp, 'none') }), false);
  assert.equal(autoPush({ env: { QA_AUTO_PUSH: '1' } }), true);
  assert.equal(autoPush({ env: { QA_AUTO_PUSH: '0' } }), false);
  const f = path.join(tmp, 'push.env');
  fs.writeFileSync(f, 'QA_AUTO_PUSH=on\n');
  assert.equal(autoPush({ env: {}, envFile: f }), true);
});

test('QA_GIT=off（12-02）：沒設＝照舊動 git；off／0 才關；.env 也認', async () => {
  const { gitOff } = await import('./host_role.mjs');
  assert.equal(gitOff({ env: {}, envFile: path.join(tmp, 'none') }), false);
  assert.equal(gitOff({ env: { QA_GIT: 'off' } }), true);
  assert.equal(gitOff({ env: { QA_GIT: 'on' } }), false);
  const f = path.join(tmp, 'git.env');
  fs.writeFileSync(f, 'QA_GIT=0\n');
  assert.equal(gitOff({ env: {}, envFile: f }), true);
});
