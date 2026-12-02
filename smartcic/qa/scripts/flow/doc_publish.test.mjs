import test from 'node:test';
import assert from 'node:assert/strict';
import { docPublish } from './doc_publish.mjs';

const P = { jobId: 'J1', module: '資產管理', name: 'IP配發申請', page: '資產管理/IP資產使用者功能/IP配發申請', draft: 'C:/x/草稿.md', dir: 'C:/x' };
function fake({ data = P, fetch = { status: 0, out: '' }, pub = { status: 0, out: '1. 目前內容＝備份 ✓\n4. 讀回內容一致： ✓\n   新圖片 2/2 打得開' } } = {}) {
  const calls = [], jobs = [];
  return { calls, jobs, d: {
    read: () => data,
    publish: (a) => { calls.push(a); return a.includes('--fetch') ? fetch : pub; },
    updateJob: (id, f) => jobs.push({ id, ...f }),
  } };
}

test('可以發佈：先備份再發佈，讀回一致→工單完成', () => {
  const f = fake();
  const r = docPublish({ jobId: 'J1', choice: '可以發佈' }, f.d);
  assert.equal(r.code, 0);
  assert.deepEqual(f.calls[0], ['--page=' + P.page, '--fetch']);
  assert.ok(f.calls[1].includes('--draft=' + P.draft));
  assert.equal(f.jobs.at(-1).status, '完成');
  assert.match(f.jobs.at(-1).result, /新圖 2\/2/);
});

test('發佈被擋（〔待確認〕）→ 等人決定、寫原因，不算完成', () => {
  const f = fake({ pub: { status: 1, out: 'file:///x:61\nError: 草稿還有 2 處〔待確認〕\n    at foo' } });
  const r = docPublish({ jobId: 'J1', choice: '可以發佈' }, f.d);
  assert.equal(r.code, 1);
  assert.equal(f.jobs.at(-1).status, '等人決定');
  assert.match(f.jobs.at(-1).progress, /待確認/);
  assert.doesNotMatch(f.jobs.at(-1).progress, /at foo/);
});

test('備份失敗就不發佈', () => {
  const f = fake({ fetch: { status: 1, out: 'Error: 找不到文件' } });
  assert.equal(docPublish({ jobId: 'J1', choice: '可以發佈' }, f.d).code, 1);
  assert.equal(f.calls.length, 1);
});

test('讀回不一致 → 不算完成', () => {
  const f = fake({ pub: { status: 0, out: '4. 讀回內容一致： ✗ 不一致' } });
  assert.equal(docPublish({ jobId: 'J1', choice: '可以發佈' }, f.d).code, 1);
  assert.equal(f.jobs.at(-1).status, '等人決定');
});

test('dry-run 不回寫工單', () => {
  const f = fake();
  assert.equal(docPublish({ jobId: 'J1', choice: '可以發佈', dry: true }, f.d).code, 0);
  assert.ok(f.calls[1].includes('--dry-run'));
  assert.equal(f.jobs.length, 0);
});

test('不用改 → 完成、不發佈；要改 → 等人決定帶備註', () => {
  let f = fake();
  docPublish({ jobId: 'J1', choice: '不用改' }, f.d);
  assert.equal(f.calls.length, 0); assert.equal(f.jobs.at(-1).status, '完成');
  f = fake();
  docPublish({ jobId: 'J1', choice: '要改（寫在備註）', note: '第二段改' }, f.d);
  assert.equal(f.calls.length, 0); assert.equal(f.jobs.at(-1).status, '等人決定'); assert.match(f.jobs.at(-1).progress, /第二段改/);
});

test('發佈前比對草稿（P11）：檔名要是這張單的、內容雜湊要一樣；人答過「要改」才放行改過的', async () => {
  const { draftHash } = await import('./doc_publish.mjs');
  const mine = { ...P, jobId: 'x'.repeat(26) + 'aaaaaa', draft: 'C:/x/頁_比對草稿_2026-11-27_aaaaaa.md', draftHash: draftHash('原稿') };
  const J = mine.jobId;
  const go = (data, text, choice = '可以發佈') => { const f = fake({ data }); f.d.readDraft = () => text; f.d.save = (id, p) => { f.saved = p; }; return { f, r: docPublish({ jobId: J, choice }, f.d) }; };
  let { f, r } = go(mine, '原稿\r\n'.replace('\r\n', ''));
  assert.equal(r.code, 0); assert.equal(f.jobs.at(-1).status, '完成');
  ({ f, r } = go(mine, '別張單蓋掉的'));
  assert.equal(r.code, 1); assert.equal(f.calls.length, 0); assert.match(f.jobs.at(-1).progress, /跟這張單寫出時不一樣.*沒發/);
  ({ f, r } = go({ ...mine, draft: 'C:/x/頁_比對草稿_2026-11-27_bbbbbb.md' }, '原稿'));
  assert.equal(r.code, 1); assert.match(f.jobs.at(-1).progress, /不是這張單的/);
  ({ f } = go(mine, '原稿', '要改（寫在備註）'));
  assert.equal(f.saved.humanEdit, true);
  ({ f, r } = go({ ...mine, humanEdit: true }, '人改過的'));
  assert.equal(r.code, 0);
});

test('沒有發佈資料 → 結束碼 2', () => {
  assert.equal(docPublish({ jobId: 'J9', choice: '可以發佈' }, fake({ data: null }).d).code, 2);
});
