// office_panels.mjs 的驗證：node --test scripts/flow/office_panels.test.mjs
// 12-01 從 plugin_api.py 搬來時跟舊版逐項比過（dashboard＋office 1,070 項全同；round-progress 跑完／跑到一半兩種情況全同，含預計完成時間），
// 那是一次性的；這裡用假的 Hermes 資料夾（config.yaml＋state.db）、假的報告資料夾守住行為。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'office-panels-'));
process.env.HERMES_HOME = path.join(tmp, 'hermes');
process.env.QA_REPORTS_DIR = path.join(tmp, 'proj', 'reports');
process.env.QA_STATE_DIR = path.join(tmp, 'proj', 'state');
process.env.QA_CACHE_DIR = path.join(tmp, 'cache');
const P = await import('./office_panels.mjs');
const { DatabaseSync } = await import('node:sqlite');

// 假的 qaflow：模型、今天花了 0.12345、最後一則是工具呼叫（正在跑指令）
const prof = path.join(process.env.HERMES_HOME, 'profiles', 'qaflow');
fs.mkdirSync(prof, { recursive: true });
fs.writeFileSync(path.join(prof, 'config.yaml'), 'model:\n  provider: x\n  default: "gpt-x"\ndisplay:\n  pet: {}\n');
const db = new DatabaseSync(path.join(prof, 'state.db'));
db.exec('create table messages (id integer primary key, session_id text, role text, content text, tool_calls text, timestamp real); create table sessions (started_at real, estimated_cost_usd real)');
const t = Date.now() / 1000;
db.prepare('insert into sessions values (?, ?)').run(t - 60, 0.12345);
db.prepare('insert into sessions values (?, ?)').run(t - 3 * 86400, 9);
const ins = db.prepare('insert into messages (session_id, role, content, tool_calls, timestamp) values (?, ?, ?, ?, ?)');
ins.run('s1', 'user', '[IMPORTANT: 系統通知…', null, t - 30);
ins.run('s1', 'assistant', '', JSON.stringify([{ function: { name: 'terminal', arguments: JSON.stringify({ command: 'npx playwright test' }) } }]), t - 10);
db.close();

test('一輪進度：今天沒跑；跑到業務流程一半（數 list reporter）；跑完看 results.json', () => {
  assert.match(P.roundProgress().none, /今天還沒開跑/);
  const pad = (n) => String(n).padStart(2, '0'), d = new Date();
  const dir = path.join(process.env.QA_REPORTS_DIR, `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, 'round-x_120000');
  fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now() / 1000 - 1800;
  ['0.5_種子_系統設定.log', '3_專門測試.log', '3b_業務流程.log'].forEach((f, i) => { fs.writeFileSync(path.join(dir, f), ''); fs.utimesSync(path.join(dir, f), t0 + i * 300, t0 + i * 300); });
  fs.writeFileSync(path.join(dir, '3b_業務流程.log'), 'Running 4 tests\n  ok 1 [a] › x\n  ✘ 2 [a] › y\n');
  fs.utimesSync(path.join(dir, '3b_業務流程.log'), t0 + 600, t0 + 600);
  let r = P.roundProgress();
  assert.deepEqual(r.steps.map((s) => s.state), ['done', 'skip', 'skip', 'skip', 'done', 'doing']);
  assert.deepEqual([r.steps[5].pass, r.steps[5].fail, r.steps[5].total], [1, 1, 4]);
  assert.match(r.eta, /^\d\d:\d\d$/);
  fs.mkdirSync(path.join(dir, '3b_業務流程'));
  fs.writeFileSync(path.join(dir, '3b_業務流程', 'results.json'), JSON.stringify({ stats: { expected: 3, unexpected: 0, flaky: 1, skipped: 0 } }));
  fs.writeFileSync(path.join(dir, '3b_資產管理API覆蓋率.md'), '');
  r = P.roundProgress();
  assert.equal(r.eta, null);
  assert.deepEqual([r.steps[5].state, r.steps[5].pass, r.steps[5].note], ['done', 4, '不穩 1']);
});
