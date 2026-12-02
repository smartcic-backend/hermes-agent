// hermesUpdateState／waitHermesReady／askAI 被更新擋住時的訊息（11-26 qaflow 沒回答事件）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { hermesUpdateState } from './hermes_update.mjs';
import { waitHermesReady, askAI } from './ask_ai.mjs';

const mkHome = () => fs.mkdtempSync(path.join(os.tmpdir(), 'flow-hermes-'));
const NOW = Date.now();
const marker = (home, body) => fs.writeFileSync(path.join(home, '.hermes-update-in-progress'), body);
const pending = (home) => {
  fs.mkdirSync(path.join(home, 'installs', 'abc'), { recursive: true });
  fs.writeFileSync(path.join(home, 'installs', 'abc', 'source-completion-pending'), '');
};

test('沒有任何標記＝ok', () => {
  assert.equal(hermesUpdateState({ home: mkHome() }).state, 'ok');
});

test('標記檔的 pid 活著＝updating；死了＝不算', () => {
  const home = mkHome();
  marker(home, `4242\n${Math.floor(NOW / 1000) - 60}\nct:1.0\n`);
  assert.equal(hermesUpdateState({ home, alive: () => true, now: NOW }).state, 'updating');
  assert.equal(hermesUpdateState({ home, alive: () => false, now: NOW }).state, 'ok');
});

test('更新超過 30 分鐘＝unfinished（卡住）', () => {
  const home = mkHome();
  marker(home, `4242\n${Math.floor(NOW / 1000) - 3600}\n`);
  const s = hermesUpdateState({ home, alive: () => true, now: NOW });
  assert.equal(s.state, 'unfinished');
  assert.match(s.detail, /HermesDashboard/);
});

test('剛建立的空標記檔＝updating；放久的空檔＝不算', () => {
  const home = mkHome();
  marker(home, '');
  assert.equal(hermesUpdateState({ home, now: Date.now() }).state, 'updating');
  assert.equal(hermesUpdateState({ home, now: Date.now() + 120_000 }).state, 'ok');
});

test('更新做到一半（source-completion-pending）＝unfinished，講怎麼修', () => {
  const home = mkHome();
  pending(home);
  const s = hermesUpdateState({ home });
  assert.equal(s.state, 'unfinished');
  assert.match(s.detail, /HermesDashboard/);
});

test('正在更新時 pending 也在＝算 updating（更新本來就會先放 pending）', () => {
  const home = mkHome();
  pending(home);
  marker(home, `4242\n${Math.floor(NOW / 1000)}\n`);
  assert.equal(hermesUpdateState({ home, alive: () => true, now: NOW }).state, 'updating');
});

test('waitHermesReady：更新中會等，好了就放行', async () => {
  const seq = ['updating', 'updating', 'ok'];
  let slept = 0;
  await waitHermesReady({ state: () => ({ state: seq.shift() }), sleep: async () => { slept++; } });
  assert.equal(slept, 2);
});

test('waitHermesReady：卡在一半直接停；等太久也停', async () => {
  await assert.rejects(waitHermesReady({ state: () => ({ state: 'unfinished', detail: '更新做到一半' }) }), /更新做到一半/);
  await assert.rejects(waitHermesReady({ waitMs: 0, state: () => ({ state: 'updating' }), sleep: async () => {} }), /還沒好/);
});

test('askAI：hermes 被更新擋住（stdout 有 update_paused）→ 錯誤訊息講更新、講怎麼修', async () => {
  const dir = mkHome();
  const fake = path.join(dir, 'fake_hermes.mjs');
  fs.writeFileSync(fake, [
    "process.stderr.write('hermes: source-update completion failed: [WinError 5] 存取被拒。\\n');",
    "process.stdout.write('Hermes 無法建立模型連線：Gateway draining: update_paused。你的訊息未送出。\\n');",
    'process.exit(1);'
  ].join('\n'));
  process.env.HERMES_BIN = fake;
  process.env.FLOW_HERMES_HOME = mkHome(); // 乾淨的假 Hermes 資料夾：事前檢查放行，才跑得到 hermes
  try {
    await assert.rejects(askAI('qaflow', '好'), (e) => /更新沒做完/.test(e.message) && /HermesDashboard/.test(e.message));
  } finally {
    delete process.env.HERMES_BIN;
    delete process.env.FLOW_HERMES_HOME;
  }
});

test('11-26：AI 做到時間上限被停掉 → 講逾時，不能因為每次都印的更新警告誤判成「更新擋掉」', async () => {
  const dir = mkHome();
  const fake = path.join(dir, 'fake_hermes.mjs');
  fs.writeFileSync(fake, [
    "process.stderr.write('hermes: source-update completion failed: [WinError 5] 存取被拒。\\n');",
    'setTimeout(() => {}, 60000);',
  ].join('\n'));
  process.env.HERMES_BIN = fake;
  process.env.FLOW_HERMES_HOME = mkHome();
  try {
    await assert.rejects(askAI('qaflow', '好', { timeoutMs: 1500 }), (e) => /時間上限/.test(e.message) && !/更新沒做完/.test(e.message));
  } finally {
    delete process.env.HERMES_BIN;
    delete process.env.FLOW_HERMES_HOME;
  }
});

test('11-26：只有每次都印的更新警告、沒有 update_paused → 不算被更新擋掉', async () => {
  const { BLOCKED_BY_UPDATE } = await import('./hermes_update.mjs');
  assert.equal(BLOCKED_BY_UPDATE.test('hermes: source-update completion failed: [WinError 5] 存取被拒。'), false);
  assert.equal(BLOCKED_BY_UPDATE.test('Gateway draining: update_paused'), true);
});

test('askAI：更新卡在一半時根本不叫 hermes', async () => {
  const home = mkHome();
  pending(home);
  const dir = mkHome();
  const called = path.join(dir, 'called');
  const fake = path.join(dir, 'fake_hermes.mjs');
  fs.writeFileSync(fake, `require('fs').writeFileSync(${JSON.stringify(called)}, '1'); console.log('好');`.replace("require('fs')", "(await import('node:fs')).default"));
  process.env.HERMES_BIN = fake;
  process.env.FLOW_HERMES_HOME = home;
  try {
    await assert.rejects(askAI('qaflow', '好'), /更新做到一半/);
    assert.equal(fs.existsSync(called), false);
  } finally {
    delete process.env.HERMES_BIN;
    delete process.env.FLOW_HERMES_HOME;
  }
});
