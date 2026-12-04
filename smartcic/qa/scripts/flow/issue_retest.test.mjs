// issue_retest.mjs（固定流程：Issue 重測）＋ issue_watch.mjs 的驗證：node --test scripts/flow/issue_retest.test.mjs
// 依賴全換假的：不讀 GitHub、不碰 Notion、不跑測試、不叫 AI。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildIssueRetest, parseJudge, promptFor } from './issue_retest.mjs';
import { issueNumbers, merge, pending, testOf } from '../github/issue_watch.mjs';
import { matchJob } from '../jobs/dispatch_table.mjs';
import { build } from './open_job.mjs';

const REAL = 'tests/_agents_trial/_缺陷重現/匯入問題重現.spec.ts'; // 專案裡真的有的重現測試
const ID = (c) => c.repeat(32);
const item = (n, id, 重測方式, board = 'Done', boardSince = '2026-11-20T00:00:00Z') => ({ number: n, url: `https://github.com/o/r/issues/${n}`, board, boardSince, bug: { id, 標題: `缺陷${n}`, 頁面: '帳號管理', 重測方式 } });

// ---------- issue_watch ----------
test('issueNumbers：只取這個 repo 的連結、去重', () => {
  const t = 'issue：https://github.com/o/r/issues/703｜另見 https://github.com/x/y/issues/4 https://github.com/o/r/issues/703';
  assert.deepEqual(issueNumbers(t, 'o/r'), [703]);
});

test('merge：只留自己開的 issue；一張 issue 對兩筆缺陷各一列；看板沒變沿用 boardSince、變了換新時間', () => {
  const issues = [
    { number: 1, url: 'u1', title: 't1', state: 'OPEN', projectItems: [{ title: '前端專案進度管理', status: { name: 'Done' } }] },
    { number: 2, url: 'u2', title: 't2', state: 'CLOSED', projectItems: [{ title: '別的看板', status: { name: 'Done' } }] },
    { number: 3, url: 'u3', title: 't3', state: 'OPEN', projectItems: [{ title: '前端專案進度管理', status: { name: 'Done(未部屬)' } }] },
  ];
  const bugs = [{ id: ID('a'), 標題: 'A', issues: [1] }, { id: ID('b'), 標題: 'B', issues: [1, 99] }, { id: ID('c'), 標題: 'C', issues: [2] }, { id: ID('d'), 標題: 'D', issues: [3] }];
  const prev = { items: [{ number: 1, board: 'Done', boardSince: 'OLD' }, { number: 3, board: 'In Progress', boardSince: 'OLD' }] };
  const w = merge({ issues, bugs, prev, me: 'me', repo: 'o/r', now: 'NOW' });
  assert.deepEqual(w.items.map((x) => [x.number, x.bug.id[0], x.board, x.boardSince]), [[3, 'd', 'Done(未部屬)', 'NOW'], [2, 'c', '不在看板', 'NOW'], [1, 'a', 'Done', 'OLD'], [1, 'b', 'Done', 'OLD']]);
});

test('merge：看板上 Archive 的顯示 Archived（原本 Done 也一樣），不算待重測', () => {
  const issues = [
    { number: 1, url: 'u1', title: 't1', state: 'CLOSED', projectItems: [{ title: '前端專案進度管理', status: { name: 'Done' } }] },
    { number: 2, url: 'u2', title: 't2', state: 'CLOSED', projectItems: [{ title: '前端專案進度管理', status: { name: 'Done' } }] },
  ];
  const bugs = [{ id: ID('a'), 標題: 'A', issues: [1] }, { id: ID('b'), 標題: 'B', issues: [2] }];
  const w = merge({ issues, bugs, me: 'me', repo: 'o/r', archived: new Set([1]), now: 'NOW' });
  assert.deepEqual(w.items.map((x) => [x.number, x.board]), [[2, 'Done'], [1, 'Archived']]);
  assert.deepEqual(pending(w, {}).map((x) => x.number), [2]);
});

test('merge：自己開、Notion 沒連到的 issue 也列（bug＝null），不算待重測', () => {
  const issues = [
    { number: 1, url: 'u1', title: 't1', state: 'OPEN', projectItems: [{ title: '前端專案進度管理', status: { name: 'Done' } }] },
    { number: 2, url: 'u2', title: 't2', state: 'OPEN', projectItems: [{ title: '前端專案進度管理', status: { name: 'Done' } }] },
  ];
  const w = merge({ issues, bugs: [{ id: ID('a'), 標題: 'A', issues: [1] }], me: 'me', repo: 'o/r', now: 'NOW' });
  assert.deepEqual(w.items.map((x) => [x.number, x.bug?.id[0] || null, x.issueTitle]), [[2, null, 't2'], [1, 'a', 't1']]);
  assert.deepEqual(pending(w, {}).map((x) => x.number), [1]);
});

test('sameTitle：人改過空白、引號照樣對得到', async () => {
  const { sameTitle } = await import('../github/bug_issue.mjs');
  assert.ok(sameTitle('fix:  bug 修正- 系統設定 › 帳號管理：篩選面板 "關鍵字" 沒有作用', 'fix:  bug 修正- 系統設定 › 帳號管理：篩選面板關鍵字沒有作用'));
  assert.ok(!sameTitle('fix:  bug 修正- 系統設定 › 帳號管理：匯出只有目前這一頁', 'fix:  bug 修正- 系統設定 › 帳號管理：篩選面板關鍵字沒有作用'));
});

test('pending：只挑看板 Done、且沒重測過或重測早於變 Done 的', () => {
  const w = { items: [item(1, ID('a'), ''), item(2, ID('b'), ''), item(3, ID('c'), ''), item(4, ID('d'), '', 'Done(未部屬)')] };
  const retest = { [ID('b')]: { at: '2026-11-21T00:00:00Z' }, [ID('c')]: { at: '2026-11-19T00:00:00Z' } };
  assert.deepEqual(pending(w, retest).map((x) => x.number), [1, 3]);
});

test('pending：上次沒真的驗到（環境問題、這輪沒測到、對不到頁名、看不出來）下次照樣挑（P19）', () => {
  const w = { items: ['a', 'b', 'c', 'd', 'e', 'f'].map((k, i) => item(i + 1, ID(k), '')) };
  const at = '2026-11-21T00:00:00Z';
  const retest = Object.fromEntries([['a', '已修好'], ['b', '還在'], ['c', '環境問題'], ['d', '這輪沒測到'], ['e', '看不出來'], ['f', '要手動看']].map(([k, verdict]) => [ID(k), { at, verdict }]));
  assert.deepEqual(pending(w, retest).map((x) => x.number), [3, 4, 5]);
});

test('testOf：重測方式寫存在的 tests/… 才算；手動、探索、檔案不在都不算', () => {
  assert.equal(testOf({ 重測方式: `${REAL}（帳號數要超過一頁）` }), REAL);
  assert.equal(testOf({ 重測方式: '手動' }), '');
  assert.equal(testOf({ 重測方式: '探索即測試（scripts/explore/explore.mjs 資產管理 › IP清除使用）' }), '');
  assert.equal(testOf({ 重測方式: 'tests/不存在/x.spec.ts' }), '');
});

// ---------- AI 判斷格式 ----------
test('parseJudge：每筆都要判、只認還在／環境問題；前面有雜字也取得到', () => {
  assert.deepEqual(parseJudge('好\n[{"序號":1,"判斷":"還在","原因":"a"},{"序號":2,"判斷":"環境問題","原因":"b"}]', 2).by[2], { 判斷: '環境問題', 原因: 'b' });
  assert.equal(parseJudge('[{"序號":1,"判斷":"還在"}]', 2).ok, false);
  assert.equal(parseJudge('[{"序號":1,"判斷":"已修好"}]', 1).ok, false);
  assert.equal(parseJudge('沒有', 1).ok, false);
  assert.match(promptFor([{ number: 7, test: REAL, failed: [{ line: 'L', sig: 'S' }], bug: { 標題: 'X' } }]), /1\. 缺陷：X（issue #7）[\s\S]*失敗：L｜特徵：S/);
});

// ---------- 流程 ----------
const JOB_ALL = { 工單: 'Issue 重測：看板 Done 還沒重測的缺陷', 背景: '辦公室 Issue 追蹤「重新比對」按鈕' };
function fake({ job = JOB_ALL, items, retest = {}, results = {}, answers = [] } = {}) {
  const calls = { update: [], runs: [], ask: 0, saved: null };
  const deps = {
    showJob: () => job, matchJob,
    updateJob: (id, f) => calls.update.push(f),
    watch: async () => ({ items }),
    readWatch: () => ({ items }),
    readRetest: () => retest,
    writeRetest: (d) => { calls.saved = d; },
    retestOne: (body) => { calls.runs.push(body); const id = body.match(/--id=([0-9a-f]{32})/)[1]; return results[id]; },
    ask: async () => { calls.ask++; return { text: answers.shift() ?? '', ms: 1 }; },
    now: () => '2026-11-24T00:00:00Z',
  };
  return { deps, calls };
}
const run = async (o) => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ir-'));
  const { deps, calls } = fake(o);
  const out = await buildIssueRetest(deps, { logDir }).invoke({ jobId: ID('9') });
  const steps = fs.readFileSync(path.join(logDir, `${ID('9')}.jsonl`), 'utf8').trim().split('\n').map((l) => JSON.parse(l).step);
  return { out, calls, steps };
};

test('更版重新比對：沒測試→要手動看；通過→已修好；已知→還在；新失敗→AI 判；只寫本機結果，不碰 Notion 缺陷', async () => {
  const items = [item(1, ID('a'), '手動'), item(2, ID('b'), REAL), item(3, ID('c'), REAL), item(4, ID('d'), REAL), item(5, ID('e'), REAL, 'Done(未部屬)')];
  const fail = { line: 'L（x.spec.ts:1）', sig: 'S', title: 'T' };
  const { out, calls, steps } = await run({ items, results: {
    [ID('b')]: { verdict: '已修好', failed: [], ran: 2, report: 'r2' },
    [ID('c')]: { verdict: '還在', sameKnown: true, failed: [fail], report: 'r3' },
    [ID('d')]: { verdict: '待判斷', failed: [fail], report: 'r4' },
  }, answers: ['[{"序號":1,"判斷":"環境問題","原因":"500"}]'] });
  assert.equal(out.status, '完成');
  assert.deepEqual(steps, ['readJob', 'refresh', 'runTests', 'judge', 'save', 'close']);
  assert.equal(calls.runs.length, 3, '沒測試的不跑、看板不是 Done 的不挑');
  assert.match(calls.runs[0], /重測方式：tests\/_agents_trial\/_缺陷重現\/匯入問題重現\.spec\.ts\n缺陷頁：bug_verify\.mjs --id=b{32}\n頁面名稱：帳號管理/);
  assert.equal(calls.ask, 1);
  assert.deepEqual(Object.fromEntries(Object.entries(calls.saved).map(([k, v]) => [k[0], v.verdict])), { a: '要手動看', b: '已修好', c: '還在', d: '環境問題' });
  assert.equal(calls.saved[ID('d')].at, '2026-11-24T00:00:00Z');
  assert.match(out.result, /已修好 1、還在 1、環境問題 1、要手動看 1/);
  assert.match(out.result, /Notion 沒改/);
});

test('AI 兩次格式都不對：那筆標「看不出來」，不開問題卡', async () => {
  const items = [item(4, ID('d'), REAL)];
  const { calls, steps } = await run({ items, results: { [ID('d')]: { verdict: '待判斷', failed: [{ line: 'L', sig: 'S' }] } }, answers: ['亂回', '[]'] });
  assert.equal(calls.ask, 2);
  assert.deepEqual(steps, ['readJob', 'refresh', 'runTests', 'judge', 'judge', 'save', 'close']);
  assert.equal(calls.saved[ID('d')].verdict, '看不出來');
});

test('重測過（晚於變 Done）的不再挑；全都測過＝完成、沒有要重測的', async () => {
  const { out, calls } = await run({ items: [item(2, ID('b'), REAL)], retest: { [ID('b')]: { at: '2026-11-22T00:00:00Z' } } });
  assert.equal(out.status, '完成');
  assert.match(out.result, /沒有要重測的/);
  assert.equal(calls.runs.length, 0);
});

test('再測一次：背景「只測缺陷」→ 不管看板、測過沒都跑那一筆', async () => {
  const job = { 工單: 'Issue 重測：#2（再測一次）', 背景: `只測缺陷：${ID('b')}` };
  const items = [item(2, ID('b'), REAL, 'In Progress'), item(3, ID('c'), REAL)];
  const { calls } = await run({ job, items, retest: { [ID('b')]: { at: '2026-11-23T00:00:00Z' } }, results: { [ID('b')]: { verdict: '已修好', failed: [], ran: 1 } } });
  assert.equal(calls.runs.length, 1);
  assert.match(calls.runs[0], /b{32}/);
});

test('不是 Issue 重測的工單不收', async () => {
  const { out } = await run({ job: { 工單: '跑一輪資產管理', 背景: '' }, items: [] });
  assert.equal(out.status, '不收');
});

test('open_job：更版重新比對／再測一次都配到「Issue 重測」', () => {
  for (const o of [{ type: 'issue' }, { type: 'issue', bug: ID('b'), issue: '703' }]) {
    const b = build(o, { cat: [] });
    assert.equal(matchJob({ title: b.title, context: b.background, page: '' }).rule, 'Issue 重測', b.title);
  }
  assert.throws(() => build({ type: 'issue', bug: 'xyz' }, { cat: [] }), /32 碼/);
});

test('parseIssueTitle：人寫的 issue 標題拆成 模組／頁面／問題（補建 Notion 缺陷用）', async () => {
  const { parseIssueTitle } = await import('../notion/bug_tracker.mjs');
  const M = ['資產管理', '弱點管理', '系統設定'];
  assert.deepEqual(parseIssueTitle('fix:  bug 修正- 系統設定 › 帳號管理：篩選面板 "關鍵字" 沒有作用', M), { module: '系統設定', page: '帳號管理', problem: '篩選面板 "關鍵字" 沒有作用' });
  assert.deepEqual(parseIssueTitle('fix:  bug 修正-  弱點管理/資產弱點查詢 : 表格標頭修改', M), { module: '弱點管理', page: '資產弱點查詢', problem: '表格標頭修改' });
  assert.deepEqual(parseIssueTitle('fix:  bug 修正- 資產管理/IP清除使用 、資產分析/Agent部署率 錯字', M), { module: '資產管理', page: 'IP清除使用、資產分析 › Agent部署率', problem: '錯字' });
  assert.equal(parseIssueTitle('fix: bug 修正- 不認得/某頁：壞了', M).module, '');
});
