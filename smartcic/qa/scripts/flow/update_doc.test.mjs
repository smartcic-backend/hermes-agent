// update_doc.mjs（固定流程：已更版）的驗證：node --test scripts/flow/update_doc.test.mjs
// 依賴全換假的：不碰 Notion、不開瀏覽器、不跑 update_page_check／doc_check。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MemorySaver } from '@langchain/langgraph';
import { buildUpdateDoc, parsePageSummary, snapName } from './update_doc.mjs';
import { matchJob } from '../jobs/dispatch_table.mjs';

const A = '/gcb/#/orgManage', B = '/gcb/#/patch', C = '/gcb/#/cpe';
const PAGES = [{ name: '機關總覽管理', url: A }, { name: '資產弱點修補', url: B }, { name: '資產CPE查詢', url: C }];
const ROWS = [
  { name: '資產弱點修補', page: B, doc: 'p.md', missing: ['全部修補'], newMissing: ['全部修補'], unmentioned: [] },
  { name: '資產CPE查詢', page: C, doc: 'c.md', missing: ['舊按鈕'], newMissing: [], unmentioned: [] },
];

function fake(job, over = {}) {
  const calls = { update: [], pageCheck: null, promoted: [], report: '', verify: 0 };
  const deps = {
    showJob: () => job,
    updateJob: (id, f) => calls.update.push(f),
    matchJob,
    modulePages: () => PAGES,
    pageCheck: (urls) => { calls.pageCheck = urls; return { status: 0, snap: 'snapdir', pages: urls.map((u) => ({ name: PAGES.find((p) => p.url === u).name, change: u === B ? '多出來 按鈕「全部修補」' : '沒有變化', file: 'r.md' })) }; },
    hasSnap: () => true,
    promotePom: (u) => { calls.promoted.push(u); return { done: true, moved: ['models/x.json'], backup: 'pom/舊版/x' }; },
    sources: () => ({ docs: 'docs', before: 'before' }),
    docCheck: () => ROWS,
    selection: () => [],
    verifyLive: () => { calls.verify++; return [{ page: B, still: ['全部修補'], found: [] }, { page: C, still: ['舊按鈕'], found: [] }]; },
    testsTouching: (hash) => (hash === '/patch' ? ['tests/specs/_flow/資產組態與風險/V01.flow.spec.ts'] : []),
    writeReport: (f, t) => { calls.report = t; },
    report: () => {},
    lock: (code) => { calls.lock = [...(calls.lock || []), `鎖 ${code}`]; return () => calls.lock.push('放'); },
    freshDir: fs.mkdtempSync(path.join(os.tmpdir(), 'updfresh-')),
    ...over,
  };
  return { deps, calls };
}
const run = async (job, over, opts = {}) => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'updflow-'));
  const { deps, calls } = fake(job, over);
  const g = buildUpdateDoc(deps, { logDir, ...opts });
  const out = await g.invoke({ jobId: 'a'.repeat(32) }, { configurable: { thread_id: 't' } });
  return { out, calls, g };
};

test('規則：已更版（頁／模組）、舊「已更版一頁」單同一條', () => {
  assert.equal(matchJob({ title: '已更版：資產組態與風險', context: '.89 更版了，資產組態與風險每一頁都要確認' }).rule, '已更版');
  assert.equal(matchJob({ title: '已更版：資產組態與風險 › 機關總覽管理', context: `.89 更版了，這幾頁要確認：\n資產組態與風險 › 機關總覽管理（${A}）` }).rule, '已更版');
  assert.equal(matchJob({ title: '比對文件：資產管理', context: '只比對文件、不改文件；整個資產管理' }).rule, '比對文件'); // 舊比對文件單照舊跑 doc_compare
});

test('整個模組：每頁都重拍、要改＝新出現的不一致、一直對不上算低優先、缺文件另列', async () => {
  const { out, calls } = await run({ 工單: '已更版：資產組態與風險', 背景: '.89 更版了，資產組態與風險每一頁都要確認' });
  assert.deepEqual(calls.pageCheck, [A, B, C]);
  assert.deepEqual(calls.promoted, [A, B, C]);
  assert.equal(out.status, '失敗'); // 有要改／要補文件＝有事要做
  const r = calls.update.at(-1).result;
  assert.match(r, /要改 1 頁：資產弱點修補/);
  assert.match(r, /要補文件 1 頁：機關總覽管理/);
  assert.match(r, /一直對不上 1 頁/);
  assert.match(r, /V01\.flow\.spec\.ts/);
  assert.match(r, /AI 0 次/);
  assert.match(calls.report, /## 要補文件[\s\S]*機關總覽管理/);
  assert.equal(calls.update.at(0).status, '處理中');
});

test('指定一頁：只做那頁；文件中心沒有＝要補文件', async () => {
  const { out, calls } = await run({ 工單: '已更版：資產組態與風險 › 機關總覽管理', 背景: `.89 更版了，這幾頁要確認：\n資產組態與風險 › 機關總覽管理（${A}）` });
  assert.deepEqual(calls.pageCheck, [A]);
  assert.equal(out.status, '失敗');
  assert.match(calls.update.at(-1).result, /要補文件 1 頁：機關總覽管理/);
  assert.match(calls.update.at(-1).result, /要改 0 頁/);
  assert.equal(calls.verify, 0); // 沒有對得到的文件就不上 .89
});

test('沒拍到的頁不算缺文件；全部對得上＝完成', async () => {
  const { out, calls } = await run({ 工單: '已更版：資產組態與風險 › 資產CPE查詢', 背景: C }, {
    docCheck: () => [{ name: '資產CPE查詢', page: C, doc: 'c.md', missing: [], newMissing: [], unmentioned: [] }],
  });
  assert.equal(out.status, '完成');
  assert.match(calls.update.at(-1).result, /要改 0 頁；要補文件 0 頁/);
  const r2 = await run({ 工單: '已更版：資產組態與風險 › 機關總覽管理', 背景: A }, { hasSnap: () => false });
  assert.match(r2.calls.update.at(-1).result, /要補文件 0 頁/);
});

test('重拍失敗 → 失敗、不比文件', async () => {
  let checked = false;
  const { out } = await run({ 工單: '已更版：資產組態與風險', 背景: '' }, { pageCheck: () => ({ status: 1, summary: '', pages: [] }), docCheck: () => { checked = true; return []; } });
  assert.equal(out.status, '失敗');
  assert.equal(checked, false);
});

test('別的規則不收、不動工單', async () => {
  const { out, calls } = await run({ 工單: '跑一輪資產管理', 背景: '' });
  assert.equal(out.status, '不收');
  assert.equal(calls.update.length, 0);
});

test('停在中間可以接著做（checkpoint）', async () => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'updflow-'));
  const cp = new MemorySaver();
  const { deps, calls } = fake({ 工單: '已更版：資產組態與風險', 背景: '' });
  const cfg = { configurable: { thread_id: 'x' } };
  await buildUpdateDoc(deps, { logDir, checkpointer: cp, interruptAfter: ['promote'] }).invoke({ jobId: 'b'.repeat(32) }, cfg);
  assert.equal(calls.update.length, 1); // 只有開工那次
  const out = await buildUpdateDoc(deps, { logDir, checkpointer: cp }).invoke(null, cfg);
  assert.equal(out.status, '失敗');
  assert.equal(calls.promoted.length, 3); // 沒重換
});

test('小工具：update_page_check 的 SUMMARY、快照檔名', () => {
  const p = parsePageSummary('SUMMARY: 已更版比對 2 頁（唯讀）。機關總覽管理：沒有變化（reports/x/機關總覽管理.md）｜資產弱點修補：多出來 按鈕「全部修補」（reports/x/資產弱點修補.md）。快照 state/x；候選頁面物件 pom/候選/x');
  assert.deepEqual(p.map((x) => x.name), ['機關總覽管理', '資產弱點修補']);
  assert.equal(p[1].change, '多出來 按鈕「全部修補」');
  assert.equal(snapName('/gcb/#/orgManage'), 'gcb__orgManage.yaml');
});

test('補快照索引：每頁都找得到（不被最後一次 --only 蓋掉）', async () => {
  const { fixIndex } = await import('./update_doc.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'idx-'));
  fs.writeFileSync(path.join(dir, 'gcb__orgManage.yaml'), 'x');
  fs.writeFileSync(path.join(dir, 'gcb__patch.yaml'), 'x');
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ pages: [{ page: '/gcb/#/patch', file: 'gcb__patch' }] }));
  fixIndex(dir, ['/gcb/#/orgManage', '/gcb/#/patch', '/gcb/#/nosnap']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).pages.map((p) => p.page), ['/gcb/#/patch', '/gcb/#/orgManage']);
});

test('確認畫面是新的：今天做過就跳過、強制重拍才重做；只比不換（12-11 止血）', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const freshDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fresh-'));
  let shots = 0;
  const deps = { modulePages: () => PAGES, pageCheck: (urls) => { shots++; return { status: 0, pages: urls.map((u) => ({ name: u, change: u === B ? '多出來 x' : '沒有變化' })) }; }, promotePom: () => ({ done: true }), lock: () => () => {} };
  const a = ensureFresh('資產組態與風險', { deps, freshDir, day: '2026-11-24' });
  assert.match(a.note, /畫面有變 1 頁/);
  assert.doesNotMatch(a.note, /換上 \d/);
  const b = ensureFresh('資產組態與風險', { deps, freshDir, day: '2026-11-24' });
  assert.equal(b.skipped, true);
  assert.equal(shots, 1);
  ensureFresh('資產組態與風險', { deps, freshDir, day: '2026-11-24', force: true });
  ensureFresh('資產組態與風險', { deps, freshDir, day: '2026-11-25' });
  assert.equal(shots, 3);
  assert.match(ensureFresh('資產組態與風險', { deps: { ...deps, pageCheck: () => { throw new Error('壞'); } }, freshDir, day: '2026-11-26' }).note, /確認畫面失敗/);
});

test('確認畫面拿模組鎖（P20）：拍和換頁面物件都在鎖裡、一定放鎖；等鎖時別人做完了就不重拍；拿不到鎖不拍', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const freshDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fresh-'));
  const log = [];
  const deps = { modulePages: () => PAGES, pageCheck: (urls) => { log.push('拍'); return { status: 0, pages: urls.map((u) => ({ name: u, change: '沒有變化' })) }; },
    promotePom: () => { log.push('換'); return { done: true }; }, lock: (code) => { log.push(`鎖 ${code}`); return () => log.push('放'); } };
  ensureFresh('資產組態與風險', { deps, freshDir, day: '2026-11-24' });
  assert.deepEqual([log[0], log[1], log.at(-1)], ['鎖 gcb', '拍', '放']);
  assert.ok(log.indexOf('換') < log.indexOf('放'));
  // 等鎖的時候別張單拍完了：拿到鎖後再看一次，不重拍
  log.length = 0;
  const late = { ...deps, lock: () => { fs.writeFileSync(path.join(freshDir, 'gcb.json'), JSON.stringify({ day: '2026-11-25', at: '2026-11-25T09:30:00', brief: '別張單拍的' })); return () => log.push('放'); } };
  assert.equal(ensureFresh('資產組態與風險', { deps: late, freshDir, day: '2026-11-25' }).skipped, true);
  assert.deepEqual(log, ['放']);
  // 拍壞了也放鎖；拿不到鎖不拍
  log.length = 0;
  ensureFresh('資產組態與風險', { deps: { ...deps, pageCheck: () => { throw new Error('壞'); } }, freshDir, day: '2026-11-26' });
  assert.equal(log.at(-1), '放');
  log.length = 0;
  assert.match(ensureFresh('資產組態與風險', { deps: { ...deps, lock: () => { throw new Error('沒拿到 gcb 的模組鎖'); } }, freshDir, day: '2026-11-27' }).note, /沒拿到.*沒確認畫面/);
  assert.deepEqual(log, []);
});

test('哪些單要先確認畫面：畫面版、篩選、跑一輪要；API 版、探索不用', async () => {
  const { freshModules } = await import('./retest.mjs');
  assert.deepEqual(freshModules({ tests: ['tests/specs/_flow/資產管理/01.flow.spec.ts'] }), ['資產管理']);
  assert.deepEqual(freshModules({ tests: ['tests/specs/_api/資產管理/01.api.spec.ts'] }), []);
  assert.deepEqual(freshModules({ tests: ['tests/specs/_flow/IPAM/01.flow.spec.ts'] }), ['IPAM固網管理', 'IPAM行動網路管理']);
  assert.deepEqual(freshModules({ tests: ['tests/specs/_data/篩選.api.spec.ts'], job: { 工單: '篩選：弱點管理（API 版）' } }), ['弱點管理']);
  assert.deepEqual(freshModules({ extra: { codes: ['gcb'] } }, '跑一輪'), ['資產組態與風險']);
  assert.deepEqual(freshModules({}, '探索幾頁'), []);
});

// ---------- 11-27 頁層級確認畫面（P21、P17）、已更版拿鎖（P20） ----------
const freshKit = (over = {}) => {
  const freshDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fresh-'));
  const shots = [];
  const promoted = [];
  const deps = {
    modulePages: () => PAGES,
    pageCheck: (urls) => { shots.push(urls); return { status: 0, cand: 'pom/候選/x/run1', pages: urls.map((u) => ({ url: u, name: u, change: '沒有變化', ok: true, hasModel: true })) }; },
    promotePom: (u, o) => { promoted.push([u, o?.cand]); return { done: true }; },
    lock: () => () => {},
    ...over,
  };
  const rec = () => JSON.parse(fs.readFileSync(path.join(freshDir, 'gcb.json'), 'utf8'));
  return { freshDir, shots, promoted, deps, rec };
};
const MOD = '資產組態與風險', DAY = '2026-11-27';

test('頁層級：只拍這張單用到、今天還沒拍過的頁；都拍過就跳過；不給頁＝整模組只補沒拍的', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const k = freshKit();
  const a = ensureFresh(MOD, { pages: [A], deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.deepEqual(k.shots, [[A]]);
  assert.match(a.note, /拍 1 頁；跳過 0 頁.*失敗 0 頁/);
  assert.deepEqual(Object.keys(k.rec().pages), [A]);
  assert.deepEqual(Object.keys(k.rec().pages[A]).sort(), ['at', 'change', 'day', 'pom']);
  const b = ensureFresh(MOD, { pages: [A, B], deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.deepEqual(k.shots[1], [B]);
  assert.match(b.note, /這張單用到的 2 頁：拍 1 頁；跳過 1 頁（今天拍過）/);
  const c = ensureFresh(MOD, { pages: [A, B], deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.equal(c.skipped, true);
  assert.match(c.note, /跳過 2 頁/);
  ensureFresh(MOD, { deps: k.deps, freshDir: k.freshDir, day: DAY }); // 跑一輪：整模組，只補 C
  assert.deepEqual(k.shots[2], [C]);
  assert.equal(k.shots.length, 3);
  // 換上拿的是這次 pageCheck 產的那份候選（P1）
  assert.ok(k.promoted.every(([, cand]) => cand === 'pom/候選/x/run1'));
  ensureFresh(MOD, { pages: [A], deps: k.deps, freshDir: k.freshDir, day: '2026-11-28' }); // 隔天重拍
  assert.deepEqual(k.shots[3], [A]);
});

test('失敗的頁不記今天做過（P17），下一張單補拍；沒頁面物件的頁算確認不用換', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  let n = 0;
  const k = freshKit({
    pageCheck: (urls) => { n++; return { status: 1, cand: 'c', pages: urls.map((u) => ({ url: u, name: u, change: u === B && n === 1 ? '❌ 快照沒拍到，沒比對' : '沒有變化', ok: !(u === B && n === 1), hasModel: u !== C })) }; },
    promotePom: (u) => (u === C ? { done: false, why: '候選裡沒有這頁' } : { done: true }),
  });
  k.deps.pageCheck = ((orig) => (urls, ...r) => { k.shots.push(urls); return orig(urls, ...r); })(k.deps.pageCheck);
  const a = ensureFresh(MOD, { deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.match(a.note, /拍 3 頁；跳過 0 頁（今天拍過）；失敗 1 頁（\/gcb\/#\/patch，沒記、下一張單補拍）/);
  assert.deepEqual(Object.keys(k.rec().pages).sort(), [C, A].sort());
  assert.match(k.rec().pages[C].pom, /不用換/);
  const b = ensureFresh(MOD, { deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.deepEqual(k.shots[1], [B]);
  assert.match(b.note, /拍 1 頁；跳過 2 頁/);
  // 換上失敗（有頁面物件、候選沒有）也不記
  const k2 = freshKit({ promotePom: (u) => (u === A ? { done: false, why: '候選裡沒有這頁' } : { done: true }) });
  ensureFresh(MOD, { deps: k2.deps, freshDir: k2.freshDir, day: DAY });
  assert.equal(k2.rec().pages[A], undefined);
  // 整段沒做完：一頁都不記
  const k3 = freshKit({ pageCheck: () => ({ status: 1, pages: [] }) });
  assert.match(ensureFresh(MOD, { deps: k3.deps, freshDir: k3.freshDir, day: DAY }).note, /3 頁沒記、下一張單補拍/);
  assert.equal(fs.existsSync(path.join(k3.freshDir, 'gcb.json')), false);
});

test('舊格式 { day, at, brief } 相容：當天＝整模組都拍過；寫回後變頁格式', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const k = freshKit();
  fs.writeFileSync(path.join(k.freshDir, 'gcb.json'), JSON.stringify({ day: DAY, at: `${DAY}T08:00:00`, brief: '畫面有變 0 頁' }));
  assert.equal(ensureFresh(MOD, { pages: [B], deps: k.deps, freshDir: k.freshDir, day: DAY }).skipped, true);
  assert.equal(ensureFresh(MOD, { deps: k.deps, freshDir: k.freshDir, day: DAY }).skipped, true);
  assert.equal(k.shots.length, 0);
  ensureFresh(MOD, { pages: [B], deps: k.deps, freshDir: k.freshDir, day: '2026-11-28' });
  assert.deepEqual(k.shots, [[B]]);
  const r = k.rec();
  assert.equal(r.pages[B].day, '2026-11-28');
  assert.equal(r.pages[A].day, DAY); // 舊紀錄展開成每頁一筆
});

test('強制重拍：照給的範圍全部重拍，不管今天拍過沒', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const k = freshKit();
  ensureFresh(MOD, { deps: k.deps, freshDir: k.freshDir, day: DAY });
  ensureFresh(MOD, { pages: [A, B], force: true, deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.deepEqual(k.shots, [[A, B, C], [A, B]]);
  ensureFresh(MOD, { force: true, deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.deepEqual(k.shots[2], [A, B, C]);
});

test('鎖內重讀：等鎖時別張單拍了一部分 → 只拍仍沒拍過的頁', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const k = freshKit();
  k.deps.lock = () => { fs.writeFileSync(path.join(k.freshDir, 'gcb.json'), JSON.stringify({ pages: { [A]: { day: DAY, at: `${DAY}T09:00:00`, change: '沒有變化', pom: '已換上' } } })); return () => {}; };
  const r = ensureFresh(MOD, { pages: [A, B], deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.deepEqual(k.shots, [[B]]);
  assert.match(r.note, /拍 1 頁；跳過 1 頁/);
  assert.deepEqual(Object.keys(k.rec().pages).sort(), [A, B].sort());
});

test('已更版拿模組鎖（P20）：重拍前拿、換完才放；換的是這張單的候選', async () => {
  const order = [];
  const { out } = await run({ 工單: '已更版：資產組態與風險', 背景: '' }, {
    lock: (code) => { order.push(`鎖 ${code}`); return () => order.push('放'); },
    pageCheck: (urls, job, dir, o) => { order.push(`拍 ${o?.code}`); return { status: 0, snap: 'snapdir', cand: 'pom/候選/2026-11-27/gcb_1', pages: urls.map((u) => ({ url: u, name: PAGES.find((p) => p.url === u).name, change: '沒有變化', ok: true, hasModel: true })) }; },
    promotePom: (u, o) => { order.push(`換 ${o?.cand}`); return { done: true, backup: 'b' }; },
  });
  const c = 'pom/候選/2026-11-27/gcb_1';
  assert.deepEqual(order, ['鎖 gcb', '拍 gcb', `換 ${c}`, `換 ${c}`, `換 ${c}`, '放']);
  assert.equal(out.status, '失敗'); // 文件要改（ROWS），跟鎖無關
});

test('已更版：拍壞了也放鎖、不換；拿不到鎖＝失敗不拍；換好的頁寫進 fresh 紀錄（同天重測不用再拍）', async () => {
  const order = [];
  const lock = () => { order.push('鎖'); return () => order.push('放'); };
  const bad = await run({ 工單: '已更版：資產組態與風險', 背景: '' }, { lock, pageCheck: () => { throw new Error('壞'); }, promotePom: () => { order.push('換'); return { done: true }; } });
  assert.equal(bad.out.status, '失敗');
  assert.deepEqual(order, ['鎖', '放']);
  order.length = 0;
  const noLock = await run({ 工單: '已更版：資產組態與風險', 背景: '' }, { lock: () => { throw new Error('沒拿到 gcb 的模組鎖'); }, pageCheck: () => { order.push('拍'); return { pages: [] }; } });
  assert.match(noLock.out.result, /沒拿到 gcb 的模組鎖，沒重拍/);
  assert.deepEqual(order, []);
  const freshDir = fs.mkdtempSync(path.join(os.tmpdir(), 'updfresh-'));
  await run({ 工單: '已更版：資產組態與風險', 背景: '' }, { freshDir, pageCheck: (urls) => ({ status: 0, snap: 's', cand: 'c', pages: urls.map((u) => ({ url: u, name: u, change: '沒有變化', ok: u !== B, hasModel: true })) }) });
  const r = JSON.parse(fs.readFileSync(path.join(freshDir, 'gcb.json'), 'utf8'));
  assert.deepEqual(Object.keys(r.pages).sort(), [A, C].sort()); // B 沒拍到不記
  // 同一天重測用到 A、C → 不用再拍
  const { ensureFresh } = await import('./update_doc.mjs');
  const k = freshKit();
  assert.equal(ensureFresh(MOD, { pages: [A, C], deps: k.deps, freshDir, day: r.pages[A].day }).skipped, true);
});

test('確認畫面：頁面物件沒變（promotePom same）算確認不用換、照記；at 是不帶 Z 的台灣時間；jsonl 記 fresh 結果', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const { logExtra } = await import('./flow_log.mjs');
  const k = freshKit({ promotePom: () => ({ done: false, same: true, why: '沒有變化' }) });
  const r = ensureFresh(MOD, { pages: [A], deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.match(r.note, /失敗 0 頁；畫面有變 0 頁$/);
  assert.match(k.rec().pages[A].pom, /不用換（頁面物件沒有變化）/);
  assert.match(k.rec().pages[A].at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  assert.deepEqual(logExtra('fresh', { freshNote: r.note }), { fresh: r.note });
});

test('確認畫面只讀（12-11 止血）：promotePom 一律帶 dry；有差異照記、note 列出、叫人開已更版單', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const got = [];
  const k = freshKit({ promotePom: (u, o) => { got.push(o); return { done: false, diff: true, why: '跟現有不一樣' }; } });
  const r = ensureFresh(MOD, { pages: [A], deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.ok(got.length && got.every((o) => o.dry === true));
  assert.deepEqual(r.diffs, [A]);
  assert.match(r.note, /頁面物件跟重產的不一樣 1 頁.*沒換上、測試照舊；要換上開「已更版」單/);
  assert.match(k.rec().pages[A].pom, /有差異、沒換上（只讀）/);
});

test('promotePom dry：候選不一樣也不寫檔', async () => {
  const { promotePom } = await import('./batch2.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dry-'));
  const w = (p, s) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), s); };
  w('pom/models/甲.json', JSON.stringify({ page: '/x/#/a', name: '甲', buttons: ['新增', '刪除'] }));
  w('pom/pages/甲頁.ts', 'old');
  w('cand/models/甲.json', JSON.stringify({ page: '/x/#/a', name: '甲', buttons: [] }));
  w('cand/pages/甲頁.ts', 'new');
  const r = promotePom('/x/#/a', { cand: 'cand', root, dry: true });
  assert.equal(r.diff, true);
  assert.equal(fs.readFileSync(path.join(root, 'pom/pages/甲頁.ts'), 'utf8'), 'old');
  assert.ok(!fs.existsSync(path.join(root, 'pom', '舊版')));
});

test('確認畫面比 metadata（12-11）：不一樣 → 問改版還是缺陷、記 pending、回 blocked；隔天跳過也還擋著；一樣就不問', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const meta = { 頁名: '甲', 畫面: { 表格欄位: ['代號', '名稱'], 頁面按鈕: ['新增'], 頁籤: [] }, 連結: { 測試: ['tests/x.spec.ts'] } };
  const yamlOf = (btn) => `- table:\n  - row "代號 名稱":\n    - columnheader "代號"\n    - columnheader "名稱"\n- button "${btn}"\n`;
  const asked = [];
  let btn = '建立';
  const k = freshKit({ pageCheck: (urls) => ({ status: 0, snap: 'snapdir', cand: 'c', pages: urls.map((u) => ({ url: u, name: u, change: '沒有變化', ok: true, hasModel: true })) }),
    promotePom: () => ({ done: false, same: true }), metaOf: () => meta, readSnap: () => yamlOf(btn), askDiff: (o) => { asked.push(o); return 'QC-1'; } });
  const r = ensureFresh(MOD, { pages: [A], deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.equal(asked.length, 1);
  assert.match(asked[0].text, /不見：頁面按鈕「新增」/);
  assert.match(asked[0].key, /^畫面差異:/);
  assert.equal(r.blocked.length, 0); // tests/x.spec.ts 讀不到、沒提到「新增」→ 沒有受影響的測試
  assert.match(r.note, /畫面跟頁面知識不一樣 1 頁.*已問你改版還是缺陷/);
  assert.equal(k.rec().pages[A].pending.card, 'QC-1');
  const again = ensureFresh(MOD, { pages: [A], deps: k.deps, freshDir: k.freshDir, day: DAY });
  assert.equal(again.skipped, true);
  btn = '新增';
  ensureFresh(MOD, { pages: [A], deps: k.deps, freshDir: k.freshDir, day: '2026-11-28' });
  assert.equal(asked.length, 1);
  assert.equal(k.rec().pages[A].pending, undefined);
});

test('回答處理（12-11）：改版 → metadata 照新畫面改、開改測試單、不再擋；缺陷 → 開缺陷、知識不改；沒回答 → 照擋', async () => {
  const { ensureFresh } = await import('./update_doc.mjs');
  const mk = (answer) => {
    const meta = { 頁名: '甲', 畫面: { 表格欄位: ['一級維運'], 頁面按鈕: [], 頁籤: [] } };
    const got = { wrote: null, edits: [], bugs: [] };
    const k = freshKit({ metaOf: () => structuredClone(got.wrote || meta), answerOf: () => answer, writeMeta: (u, m) => { got.wrote = m; },
      editTest: (o) => { got.edits.push(o); return 'J1'; }, createBug: (o) => { got.bugs.push(o); return '已建'; } });
    fs.writeFileSync(path.join(k.freshDir, 'gcb.json'), JSON.stringify({ pages: { [A]: { day: DAY, at: `${DAY}T09:00:00`, change: '', pom: '', pending: { text: '不見：表格欄位「一級維運」；多了：表格欄位「負責人」', tests: ['tests/t.spec.ts'], card: 'QC-5',
      gone: [{ kind: '表格欄位', name: '一級維運' }], added: [{ kind: '表格欄位', name: '負責人' }] } } } }));
    return { k, got, r: ensureFresh(MOD, { pages: [A], deps: k.deps, freshDir: k.freshDir, day: DAY }) };
  };
  const a = mk('改版');
  assert.deepEqual(a.got.wrote.畫面.表格欄位, ['負責人']);
  assert.deepEqual(a.got.edits.map((e) => e.test), ['tests/t.spec.ts']);
  assert.deepEqual(a.r.blocked, []);
  assert.match(a.r.note, /你回答改版，知識已更新、開了改測試單 J1/);
  const b = mk('缺陷');
  assert.equal(b.got.wrote, null);
  assert.equal(b.got.bugs.length, 1);
  assert.deepEqual(b.r.blocked, []);
  const c = mk(null);
  assert.deepEqual(c.r.blocked.map((x) => x.test), ['tests/t.spec.ts']);
  assert.equal(c.got.edits.length + c.got.bugs.length, 0);
});
