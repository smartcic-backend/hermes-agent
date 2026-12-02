// askAI 走看板子卡（QA_AI_VIA=kanban）：暫存 HERMES_HOME，假 AI＝直接把子卡 complete／block（真的派工另外實測）。
//   node --test scripts/runner/ask_kanban.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-ask-'));
Object.assign(process.env, { HERMES_HOME: path.join(tmp, 'hermes'), QA_BOARD: 'qa', QA_AI_VIA: 'kanban', QA_CARD: 't_parent', PYTHONIOENCODING: 'utf-8' });
const { hermesPython } = await import('./kanban.mjs');
const { askAI, aiVia } = await import('../flow/ask_ai.mjs');
const ready = { state: () => ({ state: 'ok' }) };

// 假 AI：找最新一張指派給 profile 的卡，照 how 交回
function fakeAI(profile, how, text) {
  const code = `
import sys, os; sys.path.insert(0, ${JSON.stringify(HERE)})
import kanban_adapter as ka
c = ka.conn()
t = [x for x in ka.kb.list_tasks(c) if x.assignee == ${JSON.stringify(profile)} and x.status == 'ready'][-1]
print(t.id, t.body.count('kanban_complete'), t.title)
if ${JSON.stringify(how)} == 'done': ka.kb.complete_task(c, t.id, result=${JSON.stringify(text)}, summary=${JSON.stringify(text)})
else: ka.kb.block_task(c, t.id, reason=${JSON.stringify(text)})
`;
  return spawnSync(hermesPython(), ['-I', '-c', code], { encoding: 'utf8', env: process.env });
}
const later = (fn) => new Promise((r) => setTimeout(() => r(fn()), 1500));

test('沒設 QA_AI_VIA 時跟著 QA_QUEUE；設了照設的', () => {
  assert.equal(aiVia(), 'kanban');
});

test('AI 交回一行 → askAI 回那一行；子卡內文有交回規則', async () => {
  const p = askAI('qadefect', '分類這條失敗，只回一行 JSON', { ready, pollMs: 300, timeoutMs: 60000 });
  const fake = await later(() => fakeAI('qadefect', 'done', '{"類別":"既有缺陷","動作":"還在"}'));
  assert.equal(fake.status, 0, fake.stderr);
  assert.match(fake.stdout, / 1 【AI 判斷】分類這條失敗/);
  const r = await p;
  assert.equal(r.text, '{"類別":"既有缺陷","動作":"還在"}');
  assert.match(r.card, /^t_/);
});

test('AI 舉手（kanban_block）→ askAI 失敗、訊息帶原因', async () => {
  const p = askAI('qadocs', '這頁文件要不要改', { ready, pollMs: 300, timeoutMs: 60000 });
  await later(() => fakeAI('qadocs', 'block', '畫面多了兩個欄位，要人決定是不是刻意改版'));
  await assert.rejects(p, /舉手要人決定.*刻意改版/);
});

test('逾時 → askAI 失敗、子卡被停住（不會晚點又被叫醒做白工）', async () => {
  await assert.rejects(askAI('qaflow', '沒人接的卡', { ready, pollMs: 300, timeoutMs: 2000 }), /時間上限/);
  const code = `
import sys; sys.path.insert(0, ${JSON.stringify(HERE)})
import kanban_adapter as ka
c = ka.conn()
print([x.status for x in ka.kb.list_tasks(c) if x.assignee == 'qaflow'])`;
  assert.match(spawnSync(hermesPython(), ['-I', '-c', code], { encoding: 'utf8', env: process.env }).stdout, /'blocked'/);
});

test('子卡一直沒人接（gateway 沒開）→ 停掉子卡、改 oneshot', async () => {
  process.env.HERMES_BIN = path.join(tmp, 'fake_hermes2.mjs');
  fs.writeFileSync(process.env.HERMES_BIN, "console.log('退回 oneshot 的回答');");
  const r = await askAI('qadocs', '沒人派工的子卡', { ready, pollMs: 300, timeoutMs: 60000, unclaimedMs: 1000 });
  delete process.env.HERMES_BIN;
  assert.equal(r.text, '退回 oneshot 的回答');
  assert.equal(r.fallback, 'oneshot');
  const code = `
import sys; sys.path.insert(0, ${JSON.stringify(HERE)})
import kanban_adapter as ka
c = ka.conn()
print([(x.title, x.status) for x in ka.kb.list_tasks(c) if '沒人派工' in (x.title or '')])`;
  assert.match(spawnSync(hermesPython(), ['-I', '-c', code], { encoding: 'utf8', env: process.env }).stdout, /'blocked'/);
});

test('帶 toolsets（看圖）照舊 oneshot，不開子卡', async () => {
  process.env.HERMES_BIN = path.join(tmp, 'fake_hermes.mjs');
  fs.writeFileSync(process.env.HERMES_BIN, "console.log('oneshot 回答');");
  const r = await askAI('qadocs', '看圖', { ready, toolsets: 'vision' });
  assert.equal(r.text, 'oneshot 回答');
  delete process.env.HERMES_BIN;
});
