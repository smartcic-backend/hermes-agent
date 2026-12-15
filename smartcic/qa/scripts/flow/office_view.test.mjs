// office_view.mjs 的驗證：node --test scripts/flow/office_view.test.mjs
// 暫存資料夾當 state/flows、真的開一支 node 程序當「正在跑的固定流程」；Notion、看板指到不存在的地方（讀不到不擋畫面）。
// 跟舊 plugin_api.py 的逐項比對（12-01 搬家時 1,485 項全同）是一次性的，這裡只守住行為。
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'office-view-'));
const flows = path.join(tmp, 'flows');
fs.mkdirSync(flows);
const env = { ...process.env, FLOW_STATE_DIR: flows, QA_CACHE_DIR: path.join(tmp, 'cache'), NOTION_TOKEN: 'x', NOTION_API_BASE: 'http://127.0.0.1:9', NOTION_RETRY_MS: '1',
  HERMES_BIN: path.join(tmp, 'no-hermes'), HERMES_HOME: tmp };
const run = (cmd) => {
  const r = spawnSync(process.execPath, [path.join(HERE, 'office_view.mjs'), cmd], { env, encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  return JSON.parse(r.stdout.trim().split('\n').at(-1));
};
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32);
const jsonl = (id, steps) => fs.writeFileSync(path.join(flows, `${id}.jsonl`), steps.map((s) => JSON.stringify({ step: s, at: '2026-12-01T10:00:00', title: `標題${id[0]}` })).join('\n') + '\n');
let live;
before(() => {
  live = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { stdio: 'ignore' });
  // A：活著、跑到一半（固定流程（寫測試）），log 印了「[check] … 開始」
  fs.writeFileSync(path.join(flows, `${A}.pid`), String(live.pid));
  fs.writeFileSync(path.join(flows, `${A}.meta.json`), JSON.stringify({ title: '寫測試：IPAM 網段' }));
  fs.writeFileSync(path.join(flows, `${A}.status.json`), JSON.stringify({ progress: '固定流程（寫測試）：跑測試', eta: 3 }));
  jsonl(A, ['readJob', 'write']);
  fs.writeFileSync(path.join(flows, `${A}.log`), '[readJob] 讀工單 開始 10:00\n[check] 機械檢查＋跑測試 開始 10:05\n正在跑第 2 支\n');
  // B：pid 檔在，但程序早就結束
  fs.writeFileSync(path.join(flows, `${B}.pid`), '999999');
  jsonl(B, ['readJob']);
  // C：活著但已經走到 close（PID 被重用的情況）
  fs.writeFileSync(path.join(flows, `${C}.pid`), String(live.pid));
  jsonl(C, ['readJob', 'runTests', 'checkKnown', 'close']);
});
after(() => { live.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('jobs：只列活著、還沒收尾的；步驟照 log 的「[步驟] 開始」判斷正在做哪步，askHuman 被跳過', () => {
  const { jobs } = run('jobs');
  assert.deepEqual(jobs.map((j) => j.id), [A]);
  const j = jobs[0];
  assert.equal(j.title, '寫測試：IPAM 網段');
  assert.equal(j.flow, true);
  assert.equal(j.eta, 3);
  assert.equal(typeof j.since, 'number');
  assert.deepEqual(j.cards.map((c) => `${c.what}:${c.raw}`),
    ['讀工單:done', 'AI 寫兩版測試:done', '開問題:skipped', '機械檢查＋跑測試:running', 'AI 修紅的:todo', 'commit 進 repo:todo', '回寫工單:todo']);
  assert.equal(j.live.text, '正在跑第 2 支');
  assert.equal(j.live.step.name, '機械檢查＋跑測試');
});

test('jobs：Notion、看板都讀不到也回得出來（不擋畫面）', () => {
  assert.ok(Array.isArray(run('jobs').jobs));
});

test('board：三張都在、C 已收尾；沒寫 flow／rule 的照重測流程猜下一格', () => {
  const b = run('board');
  assert.ok(b.graph.some((g) => g.flow === '寫測試'));
  const byId = Object.fromEntries(b.jobs.map((j) => [j.id, j]));
  assert.equal(byId[C].running, false);
  assert.equal(byId[B].running, true); // 兩小時內有動靜、沒 close＝看板當在跑（跟舊版一樣，看板不看 pid）
  // A 的 jsonl 沒寫 flow／rule＝重測流程；它的步驟表沒有 check，所以不採用 log 的「[check] 開始」，猜做完的下一格
  assert.equal(byId[A].step, 'seed'); // 12-15 拿掉確認畫面：讀工單之後是補種子
});

test('參數不對：結束碼 2', () => {
  const r = spawnSync(process.execPath, [path.join(HERE, 'office_view.mjs'), 'nope'], { env, encoding: 'utf8' });
  assert.equal(r.status, 2);
});
