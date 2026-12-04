// 工單本體在看板（QA_QUEUE=kanban 時 scripts/jobs/job.mjs 改走看板）：暫存 HERMES_HOME，不碰 Notion。
//   node --test scripts/runner/jobs.test.mjs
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-jobs-'));
const env = { ...process.env, HERMES_HOME: path.join(tmp, 'hermes'), QA_QUEUE: 'kanban', QA_BOARD: 'qa', PYTHONIOENCODING: 'utf-8', NOTION_TOKEN: '' };
const job = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'jobs', 'job.mjs'), ...a], { encoding: 'utf8', env, cwd: ROOT, timeout: 60_000 });
const json = (...a) => { const r = job(...a, '--json'); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
const py = (code) => spawnSync(hermesPython(), ['-I', '-c', `import sys; sys.path.insert(0, ${JSON.stringify(HERE)})\nimport kanban_adapter as ka\nc = ka.conn()\n${code}`], { encoding: 'utf8', env, timeout: 60_000 });
const idOf = (out) => out.replace(/-/g, '').match(/[0-9a-f]{32}/)[0];

test('open → show → list：欄位跟 Notion 版一樣，不需要 NOTION_TOKEN', () => {
  const r = job('open', '--title=重測資產管理的網段', '--kind=其他', '--module=資產管理', '--page=網段', '--background=人工點測試', '--by=辦公室按鈕', '--source=人工點測試');
  assert.equal(r.status, 0, r.stderr);
  const id = idOf(r.stdout);
  const j = json('show', `--id=${id}`);
  assert.equal(j.id, id);
  assert.equal(j.工單, '重測資產管理的網段');
  assert.equal(j.狀態, '待接單');
  assert.deepEqual(j.模組, ['資產管理']);
  assert.equal(j.頁面, '網段');
  assert.equal(j.背景, '人工點測試');
  assert.ok(json('list').some((x) => x.id === id));
});

test('open／show／update／list 的 --json 都符合 job_schema（呼叫端用 jobFromStdout 讀）', async () => {
  const { checkJob, jobFromStdout } = await import('../jobs/job_schema.mjs');
  const o = job('open', '--title=重測資產管理的機房', '--kind=其他', '--module=資產管理', '--json');
  assert.equal(o.status, 0, o.stderr);
  const j = jobFromStdout(o.stdout); // 格式不對會丟錯
  assert.match(j.card, /^t_/);
  assert.deepEqual(checkJob(json('show', `--id=${j.id}`)), []);
  const u = job('update', `--id=${j.id}`, '--progress=第 1/7 步', '--json');
  assert.deepEqual(checkJob(JSON.parse(u.stdout)), []);
  for (const x of json('list', '--status=all')) assert.deepEqual(checkJob(x), [], JSON.stringify(x));
});

test('update：進度、結果寫留言；卡沒在跑時改狀態＝直接改卡', () => {
  const id = idOf(job('open', '--title=跑一輪資產管理').stdout);
  assert.equal(job('update', `--id=${id}`, '--progress=第 2/7 步').status, 0);
  assert.equal(json('show', `--id=${id}`).進度, '第 2/7 步');
  assert.equal(job('update', `--id=${id}`, '--status=等人決定', '--result=配不到規則').status, 0);
  const j = json('show', `--id=${id}`);
  assert.equal(j.狀態, '等人決定');
  assert.match(j.結果, /配不到規則/);
  assert.ok(json('list', '--status=等人決定').some((x) => x.id === id));
  assert.equal(job('update', `--id=${id}`, '--status=退回').status, 0);
  assert.equal(json('show', `--id=${id}`).狀態, '退回');
});

test('開成等人決定（寫測試單）→ 卡停住，不會被 runner 認領', () => {
  const id = idOf(job('open', '--title=寫測試：IP配發', '--status=等人決定').stdout);
  assert.equal(json('show', `--id=${id}`).狀態, '等人決定');
  assert.match(py(`print([t.status for t in ka.qa_cards(c) if ka.job_of(t) == ${JSON.stringify(id)}])`).stdout, /blocked/);
});

test('參數不對照舊擋（結束碼 2）', () => {
  assert.equal(job('open').status, 2);
  assert.equal(job('open', '--title=x', '--kind=亂填').status, 2);
  assert.equal(job('update', '--id=' + 'a'.repeat(32)).status, 2);
});

test('人直接在看板新增、指派留空的卡 → adopt 補工單 id、指派 qa-runner；指派員工的不碰（人要 AI 做）', () => {
  const made = py(`a = ka.kb.create_task(c, title='重測弱點管理的弱點清單', body='上週改版後重測')
b = ka.kb.create_task(c, title='重測資產管理的機房', body='', assignee='qaflow')
print(a, b)`);
  assert.equal(made.status, 0, made.stderr);
  const [a, b] = made.stdout.trim().split(' ');
  const did = py('print(ka.adopt(c))');
  assert.match(did.stdout, new RegExp(`${a} 收進來當工單`));
  assert.doesNotMatch(did.stdout, new RegExp(b));
  const after = py(`ta = ka.kb.get_task(c, ${JSON.stringify(a)}); tb = ka.kb.get_task(c, ${JSON.stringify(b)})
print(ka.job_of(ta), ta.title, ta.assignee, tb.assignee, len(ka.kb.list_comments(c, ${JSON.stringify(b)})))`).stdout.trim().split(' ');
  assert.match(after[0], /^[0-9a-f]{32}$/);
  assert.equal(after[1], '【工單】重測弱點管理的弱點清單');
  assert.equal(after[2], 'qa-runner');
  assert.equal(after[3], 'qaflow');
  assert.equal(after[4], '0');
  const j = json('show', `--id=${after[0]}`);
  assert.equal(j.背景, '上週改版後重測');
  assert.equal(j.派工來源, 'Hermes 看板');
  // AI 判斷子卡不動
  py(`ka.kb.create_task(c, title='【AI 判斷】分類', body='x', assignee='qadefect')`);
  assert.doesNotMatch(py('print(ka.adopt(c))').stdout, /qadefect/);
});
