// 問題（取代 Notion 問題卡）在看板：QA_QUEUE=kanban 時 scripts/jobs/question_card.mjs 改走看板。暫存 HERMES_HOME，不碰 Notion。
//   node --test scripts/runner/questions.test.mjs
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-q-'));
const env = { ...process.env, HERMES_HOME: path.join(tmp, 'hermes'), QA_QUEUE: 'kanban', QA_BOARD: 'qa', PYTHONIOENCODING: 'utf-8', NOTION_TOKEN: '' };
const sh = (script, ...a) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', script), ...a], { encoding: 'utf8', env, cwd: ROOT, timeout: 60_000 });
const qc = (...a) => { const r = sh('jobs/question_card.mjs', ...a, '--json'); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
const py = (code) => spawnSync(hermesPython(), ['-I', '-c', `import sys; sys.path.insert(0, ${JSON.stringify(HERE)})\nimport kanban_adapter as ka\nc = ka.conn()\n${code}`], { encoding: 'utf8', env, timeout: 60_000 });
const newJob = (title) => sh('jobs/job.mjs', 'open', `--title=${title}`).stdout.replace(/-/g, '').match(/[0-9a-f]{32}/)[0];
const ask = (job, extra = []) => qc('open', '--type=規則', '--question=預期結果是什麼？', `--why=寫測試工單 ${job}：預期結果沒有來源`, `--blocks=這張寫測試工單 ${job}`,
  '--options=照畫面|照規格', '--fallback=先不寫', `--key=寫測試:${job}`, ...extra);

test('開問題 → 掛在那張工單卡上；同一個 key 還在等回覆不重開', () => {
  const job = newJob('寫測試：IP配發');
  const r = ask(job);
  assert.equal(r.created, true);
  assert.match(r.card.id, /^QC-\d+$/);
  assert.equal(r.card.job, job);
  assert.equal(r.card.status, '等回覆');
  assert.deepEqual(r.card.options, ['照畫面', '照規格']);
  assert.equal(ask(job).created, false);
  assert.ok(qc('list').some((q) => q.id === r.card.id));
});

test('人在看板留言＝回答（list 已回答、answer 是留言內容）', () => {
  const job = newJob('寫測試：IP回收');
  const q = ask(job).card;
  py(`ka.kb.add_comment(c, ${JSON.stringify(q.card)}, 'minnie', '照規格，回收後狀態要變可用')`);
  const done = qc('list', '--status=已回答').find((x) => x.id === q.id);
  assert.ok(done, '要出現在已回答');
  assert.equal(done.answer, '照規格，回收後狀態要變可用');
  // 員工的留言不算人的回答
  const q2 = ask(newJob('寫測試：IP清除')).card;
  py(`ka.kb.add_comment(c, ${JSON.stringify(q2.card)}, 'qaflow', '我覺得照畫面')`);
  assert.ok(qc('list').some((x) => x.id === q2.id), 'qaflow 留言後還是等回覆');
});

test('CLI answer：記答案、卡停住的話 unblock（runner 會再認領）', () => {
  const job = newJob('寫測試：IP配發許可');
  const q = ask(job).card;
  sh('jobs/job.mjs', 'update', `--id=${job}`, '--status=等人決定', '--result=要先問你');
  assert.match(py(`print(ka.kb.get_task(c, ${JSON.stringify(q.card)}).status)`).stdout, /blocked/);
  const a = qc('answer', `--id=${q.id}`, '--choice=照畫面', '--note=先照畫面寫');
  assert.equal(a.status, '已回答');
  assert.equal(a.answer, '照畫面｜先照畫面寫');
  assert.match(py(`print(ka.kb.get_task(c, ${JSON.stringify(q.card)}).status)`).stdout, /ready/);
});

test('沒帶 --key：同一題（類型＋模組＋頁面＋問題）還在等回覆就不重開（跟 Notion 版同一個查重鍵）', () => {
  const o = ['open', '--type=規則', '--module=資產管理', '--page=網段', '--question=網段可以重疊嗎？', '--why=寫測試沒有來源', '--blocks=寫測試', '--options=不行|可以', '--fallback=先當不行'];
  const a = qc(...o);
  const b = qc(...o.map((x) => (x === '--question=網段可以重疊嗎？' ? '--question=  網段可以重疊嗎？ ' : x))); // 空白不同也算同一題
  assert.equal(a.created, true);
  assert.equal(b.created, false);
  assert.equal(b.card.id, a.card.id);
  assert.match(a.card.key, /^[0-9a-f]{16}$/);
});

test('找不到工單的問題（舊的探索、發 issue）→ 開一張停住的【問題】卡，不會被當工單收走', () => {
  const r = qc('open', '--type=判斷', '--question=這筆要不要發 issue？', '--why=重複了', '--blocks=發 issue', '--options=發|不發', '--fallback=先不發');
  assert.equal(r.created, true);
  assert.equal(r.card.job, null);
  const st = py(`t = ka.kb.get_task(c, ${JSON.stringify(r.card.card)}); print(t.status, t.title)`).stdout;
  assert.match(st, /^blocked 【問題】這筆要不要發 issue？/);
  py(`ka.kb.unblock_task(c, ${JSON.stringify(r.card.card)})`);
  assert.doesNotMatch(py('print(ka.adopt(c))').stdout, new RegExp(r.card.card));
});

test('獨立的【問題】卡：回答或不用了 → 卡收掉（done），不會回到 ready 掛著沒人接', () => {
  const a = qc('open', '--type=判斷', '--question=要不要補這頁的頁面物件？', '--why=探索發現新頁', '--blocks=產頁面物件', '--options=要|不要', '--fallback=先不要');
  qc('answer', `--id=${a.card.id}`, '--choice=要');
  const b = qc('open', '--type=判斷', '--question=這筆要重開嗎？', '--why=結案後又失敗', '--blocks=缺陷狀態', '--options=重開|不用', '--fallback=先不重開');
  qc('close', `--id=${b.card.id}`);
  const st = py(`print(ka.kb.get_task(c, ${JSON.stringify(a.card.card)}).status, ka.kb.get_task(c, ${JSON.stringify(b.card.card)}).status)`).stdout.trim();
  assert.equal(st, 'done done');
  assert.equal(qc('list', '--status=已回答').find((q) => q.id === a.card.id)?.answer, '要');
});

test('close＝不用了；參數不對照舊擋', () => {
  const q = ask(newJob('寫測試：網段')).card;
  assert.equal(qc('close', `--id=${q.id}`).status, '不用了');
  assert.equal(sh('jobs/question_card.mjs', 'open', '--type=亂填', '--question=x').status, 2);
  assert.equal(sh('jobs/question_card.mjs', 'answer', '--id=QC-999999', '--choice=x').status, 3);
});
