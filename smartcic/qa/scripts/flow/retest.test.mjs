// 固定流程「重測功能」單元測試：deps 全換假的（不碰 Notion、不跑 Playwright、不叫 Hermes）。
//   node --test scripts/flow/
import { MemorySaver } from '@langchain/langgraph';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildRetest } from './retest.mjs';
import { seedPlan, ensureSeeds } from './seed_step.mjs';

const JOB = 'a'.repeat(32);
const LINE = '【系統自測M1】資產管理 › 網段管理 種子網段的位置（tests/specs/_api/資產管理/04b_網段_自測新失敗.api.spec.ts:4）';
const SIG = 'Expected: "M1自測機房" Received: "QA01"';
const OK = '{"失敗":1,"類別":"第6類","動作":"建單","標題":"資產管理_網段管理_種子網段位置不符","類型":"功能邏輯","前後端":"後端","說明":"預期 M1自測機房，實際 QA01"}';

function fakes({ rule = '重測功能', failed = [LINE], sigs = [SIG], known = {}, answers = [OK] } = {}) {
  const calls = { update: [], run: 0, verify: [], ask: 0, apply: [], card: [], report: [] };
  const deps = {
    showJob: () => ({ 工單: '重測資產管理的網段', 背景: '', 頁面: '' }),
    updateJob: (id, f) => calls.update.push(f),
    ensureFresh: (m) => { calls.fresh = [...(calls.fresh || []), m]; return { note: `${m}：假` }; },
    matchJob: () => (rule ? { rule, steps: [`業務流程員|重測資產管理的網段|tests/specs/_api/資產管理/04_網段.api.spec.ts`] } : { rule: null, why: '對照表沒有配到，交總管' }),
    runTests: (tests) => { calls.run++; return { tests, scope: 'assetsmanager', passed: 3, skipped: 0, failed, failedSig: sigs, trace: 'test-results/x', report: 'test-results/x/results.json' }; },
    loadKnown: () => known,
    bugVerify: (a) => { calls.verify.push(a); return { status: 0, line: 'ok' }; },
    prepare: (h) => ({ text: '===== 已替你查好 =====', meta: { scope: 'assetsmanager', moduleName: '資產管理', types: ['功能邏輯', '缺陷'], trace: h.trace, sourceCard: h.card, fails: h.failed.map((line, i) => ({ line, sig: h.failedSig[i], module: '資產管理', page: '網段管理' })) } }),
    ask: async () => { const t = answers[Math.min(calls.ask, answers.length - 1)]; calls.ask++; return { text: t, ms: 10 }; },
    apply: (a) => { calls.apply.push(a); return '失敗 1（第6類）：新缺陷，已建'; },
    questionCard: (a) => { calls.card.push(a); return 'QC-99'; },
    report: (step, s, phase) => calls.report.push(`${step}:${phase}`),
  };
  return { deps, calls };
}
const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-test-'));
const run = async (deps, opts = {}) => {
  const g = buildRetest(deps, { checkpointer: new MemorySaver(), logDir, ...opts });
  const config = { configurable: { thread_id: `${Math.random()}` } };
  return { out: await g.invoke({ jobId: JOB }, config), g, config };
};

test('新失敗 → 主線不叫 AI、不建單；工單等人決定、結果列出那條（11-26）', async () => {
  const { deps, calls } = fakes();
  const { out } = await run(deps);
  assert.equal(out.status, '等人決定');
  assert.equal(calls.ask, 0);
  assert.equal(calls.apply.length, 0);
  assert.equal(calls.card.length, 0);
  const res = calls.update.at(-1).result;
  assert.match(res.split('\n')[0], /^⚠ 1 條新失敗要看（通過 3、失敗 1）/);
  assert.match(res, /新失敗\n1\. 資產管理 › 網段管理 種子網段的位置：Expected: "M1自測機房" Received: "QA01"/);
  assert.equal(calls.update.at(-1).status, '等人決定');
  // 辦公室畫面：每步開始回報、收尾回報 done
  assert.deepEqual(calls.report, ['readJob:start', 'fresh:start', 'seed:start', 'runTests:start', 'checkKnown:start', 'close:start', 'close:done']);
});

test('失敗全是已知（名稱＋特徵對上）→ 0 次 AI、回寫還在、工單完成', async () => {
  const known = { [`【系統自測M1】資產管理 › 網段管理 種子網段的位置｜04b_網段_自測新失敗.api.spec.ts`]: { id: 'b'.repeat(32), title: '舊缺陷', sig: SIG } };
  const { deps, calls } = fakes({ known });
  const { out } = await run(deps);
  assert.equal(out.status, '完成');
  assert.equal(out.aiCalls, 0);
  assert.equal(calls.verify.length, 1);
  assert.ok(calls.verify[0].includes('--if-open'));
  assert.match(out.result, /^✓ 沒有新失敗（通過 3、失敗 1，其中已知缺陷 1）/);
  assert.match(out.result, /已知缺陷（這次也失敗）\n・資產管理 › 網段管理 種子網段的位置：「舊缺陷」還在/);
});

test('名稱對上但特徵不同 → 算新失敗、註明同一支有已知缺陷', async () => {
  const known = { [`【系統自測M1】資產管理 › 網段管理 種子網段的位置｜04b_網段_自測新失敗.api.spec.ts`]: { id: 'b'.repeat(32), title: '舊缺陷', sig: '500' } };
  const { deps, calls } = fakes({ known });
  const { out } = await run(deps);
  assert.equal(out.status, '等人決定');
  assert.equal(calls.verify.length, 0);
  assert.match(out.result, /同一支測試有已知缺陷「舊缺陷」，但這次失敗原因不同/);
});

test('全綠 → 0 次 AI、工單完成', async () => {
  const { deps } = fakes({ failed: [], sigs: [] });
  const { out } = await run(deps);
  assert.equal(out.status, '完成');
  assert.equal(out.aiCalls, 0);
  assert.match(out.result, /^✓ 全部通過（通過 3、失敗 0）/);
});

test('不是試點的工單 → 不收、完全沒動工單', async () => {
  const { deps, calls } = fakes({ rule: null });
  const { out } = await run(deps);
  assert.equal(out.status, '不收');
  assert.equal(calls.update.length, 0);
  assert.equal(calls.run, 0);
});

test('跑完測試被砍 → 接續時不重跑測試', async () => {
  const { deps, calls } = fakes({ failed: [], sigs: [] });
  const saver = new MemorySaver();
  const config = { configurable: { thread_id: 'cut' } };
  const g1 = buildRetest(deps, { checkpointer: saver, logDir, interruptAfter: ['runTests'] });
  await g1.invoke({ jobId: JOB }, config);
  assert.deepEqual((await g1.getState(config)).next, ['checkKnown']);
  const g2 = buildRetest(deps, { checkpointer: saver, logDir });
  const out = await g2.invoke(null, config);
  assert.equal(calls.run, 1);
  assert.equal(out.status, '完成');
});

test('跑測試失敗（沒跑起來）→ 工單失敗、不叫 AI', async () => {
  const { deps, calls } = fakes();
  deps.runTests = () => { throw new Error('沒有 results.json'); };
  const { out } = await run(deps);
  assert.equal(out.status, '失敗');
  assert.equal(calls.ask, 0);
  assert.equal(calls.update.at(-1).status, '失敗');
});

test('0 支測試（No tests found）→ 不叫 AI、不建單、等人決定', async () => {
  const { deps, calls } = fakes({ failed: ['整支沒跑起來：篩選.ui.spec.ts（Error: No tests found.）'], sigs: [''] });
  const { out } = await run(deps);
  assert.equal(out.status, '等人決定');
  assert.equal(out.aiCalls ?? 0, 0);
  assert.equal(calls.apply.length, 0);
  assert.match(calls.update.at(-1).result, /沒有可跑的測試/);
});

// ---------- 篩選測試開跑前補種子（11-24）----------
const FILTER = 'tests/specs/_data/篩選.api.spec.ts';
function filterFakes(o = {}) {
  const f = fakes({ rule: '指定測試路徑', ...o });
  f.deps.showJob = () => ({ 工單: '篩選：資產管理（API 版）', 背景: `測試：${FILTER}\n模組代碼：assetsmanager\n篩選頁：網段管理`, 頁面: '' });
  f.deps.matchJob = () => ({ rule: '指定測試路徑', steps: [`業務流程員|跑寫入測試|${FILTER}`] });
  f.deps.ensureSeeds = (codes) => { f.calls.seeds = codes; return { note: '種子補齊 3／3（假）', failed: [] }; };
  return f;
}

test('篩選工單：跑測試前照背景的模組代碼補種子，結果寫進工單', async () => {
  const { deps, calls } = filterFakes({ failed: [], sigs: [] });
  const { out } = await run(deps);
  assert.deepEqual(calls.seeds, ['assetsmanager']);
  assert.equal(out.status, '完成');
  assert.match(calls.update.at(-1).result, /種子：種子補齊 3／3（假）/);
});

test('不是篩選的工單不補種子', async () => {
  const { deps, calls } = fakes({ failed: [], sigs: [] });
  deps.ensureSeeds = () => { calls.seeds = 'called'; return { note: '' }; };
  await run(deps);
  assert.equal(calls.seeds, undefined);
});

test('「找不到種子資料」＝環境問題：不交 AI、不建單，其他新失敗照常判', async () => {
  const noSeed = '篩選 › 資產管理 › 網段管理：種子精確（tests/specs/_data/篩選.api.spec.ts:105）';
  const { deps, calls } = filterFakes({ failed: [noSeed], sigs: ['「網段管理 › 全部」找不到種子資料，也沒寫在 config/seed_external_pages.txt：要補種子 expect(received).toBeGreaterThan(expected)'] });
  const { out } = await run(deps);
  assert.equal(out.aiCalls, 0);
  assert.equal(calls.apply.length, 0);
  assert.match(calls.update.at(-1).result, /環境：種子沒建好/);
  const two = filterFakes({ failed: [noSeed, LINE], sigs: ['「X › Y」後端找不到種子，也沒寫在 config/seed_external_pages.txt', SIG] });
  await run(two.deps);
  assert.match(two.calls.update.at(-1).result, /^⚠ 1 條新失敗要看/, '另一個新失敗照樣列出來');
});

test('登入步驟失敗、整支沒跑起來 → 不交 AI、不建單、工單等人決定（11-26）', async () => {
  for (const line of ['登入並保存登入狀態（_agents_trial/auth.setup.ts:16）', '整支沒跑起來：篩選.ui.spec.ts（Error: Cannot find module）']) {
    const { deps, calls } = fakes({ failed: [line], sigs: ['x'] });
    const { out } = await run(deps);
    assert.equal(out.aiCalls, 0, line);
    assert.equal(calls.apply.length, 0);
    assert.equal(calls.update.at(-1).status, '等人決定');
    assert.match(calls.update.at(-1).result, /^✗ 沒跑完/);
    assert.match(calls.update.at(-1).result, /不是受測系統缺陷（環境、知識過時、腳本，要人看）/);
  }
  const mixed = fakes({ failed: ['登入並保存登入狀態（_agents_trial/auth.setup.ts:16）', LINE], sigs: ['x', SIG] });
  await run(mixed.deps);
  assert.match(mixed.calls.update.at(-1).result, /^⚠ 1 條新失敗要看/);
  assert.equal(mixed.calls.update.at(-1).status, '等人決定');
});

test('seedPlan：共用先補、照模組挑種子腳本與鎖；IPAM 固網行網只跑一次', () => {
  const names = (codes) => seedPlan(codes).map((x) => `${x.cmd.slice(0, 2).join(' ').replace('scripts/seed/', '')}@${x.scope || '整台'}`);
  // 共用的兩支拿 basicsetting 模組鎖（11-27），一支都不該拿整台鎖
  assert.deepEqual(names(['assetsmanager']), ['seed_basicsetting.mjs@basicsetting', 'seed_asset.mjs@assetsmanager', 'seed_asset.mjs --restore@assetsmanager']);
  assert.deepEqual(names(['ipamFixed', 'ipamMobile']), ['seed_basicsetting.mjs@basicsetting', 'seed_syscode.mjs --apply@basicsetting', 'seed_ipam.mjs@ipamFixed']);
  assert.deepEqual(names(['gcb', 'basicsetting']), ['seed_basicsetting.mjs@basicsetting', 'seed_gcb.mjs@gcb']);
  assert.ok(seedPlan(['assetsmanager', 'ipamFixed', 'vms', 'fwaudit', 'vpnaudit', 'gcb']).every((x) => x.scope), '有種子拿了整台鎖');
  const r = ensureSeeds(['vms'], { root: os.tmpdir(), logDir: os.tmpdir(), run: (it) => (it.cmd[0].includes('vms') ? 1 : 0) });
  assert.deepEqual(r.failed, ['弱點管理']);
  assert.match(r.note, /種子補齊 1／2.*失敗：弱點管理/);
});

test('全部略過：明講沒測到、列略過原因，不寫成「沒有失敗」像綠的（11-24）', async () => {
  const { deps, calls } = fakes({ failed: [], sigs: [] });
  deps.runTests = (tests) => ({ tests, scope: 'vms', passed: 0, skipped: 10, skipReasons: [{ reason: '需要外部資料：Rapid7 表不存在', n: 10 }], failed: [], failedSig: [], trace: 't', report: 'r' });
  const { out } = await run(deps);
  assert.equal(out.status, '等人決定', '11-27 契約乙 E：全部略過不能是綠色完成');
  const res = calls.update.at(-1).result;
  assert.match(res, /^⚠ 全部略過，這次沒有真的測到東西/);
  assert.match(res, /略過原因：需要外部資料：Rapid7 表不存在（10 項）/);
});

// 業務流程「只跑」（11-27 契約甲）：以前只認 F 開頭（IPAM P01 背景有只跑卻整檔跑）、沒代碼標題的檔會被 grep 整支濾掉
test('只跑：P01＋不篩標題 → grep 認 P 代碼、放行不篩標題的檔；舊背景「只跑：F33」照舊', async () => {
  for (const [bg, ok, no] of [
    ['只跑：P01\n不篩標題：tests/specs/_flow/IPAM固網流程.spec.ts:206', ['x _api/IPAM/01_固網.api.spec.ts P01 建 Pool', 'x _flow/IPAM固網流程.spec.ts I1建Pool：y'], ['x _api/IPAM/01_固網.api.spec.ts P02 配發']],
    ['只跑：F33', ['x a.spec.ts F33 部門資產統計：寄信'], ['x a.spec.ts F34 申請逾期']],
  ]) {
    const { deps } = fakes({ failed: [] });
    let grep = null;
    deps.showJob = () => ({ 工單: '業務流程：x', 背景: bg, 頁面: '' });
    deps.runTests = (tests, out, o) => { grep = o.grep; return { tests, scope: 'x', passed: 1, skipped: 0, failed: [], failedSig: [], trace: 't', report: 'r' }; };
    await run(deps);
    for (const t of ok) assert.ok(new RegExp(grep).test(t), `${grep} 要中 ${t}`);
    for (const t of no) assert.ok(!new RegExp(grep).test(t), `${grep} 不該中 ${t}`);
  }
});

// ---------- 11-27 確認畫面只拍這張單用到的頁（P21） ----------
const AM = [{ name: '網段管理', url: '/assetsmanager/#/subnet' }, { name: '機房地點管理', url: '/assetsmanager/#/room' }, { name: 'IP配發申請', url: '/assetsmanager/#/ipApply' }];
const IPF = [{ name: '固網歷程', url: '/ipamFixed/#/fixedHistory' }], IPM = [{ name: '行網配發', url: '/ipamMobile/#/allocate' }];
const pagesOf = (m) => ({ 資產管理: AM, IPAM固網管理: IPF, IPAM行動網路管理: IPM }[m] || []);

test('freshScope：畫面版從測試檔推出用到的頁；推不出＝整模組並寫原因；IPAM 另一邊沒碰到就不拍', async () => {
  const { freshScope } = await import('./retest.mjs');
  const files = {
    'tests/specs/_flow/資產管理/01_網段.flow.spec.ts': "await page.goto('/assetsmanager/#/subnet'); // 機房地點管理 也會開",
    'tests/specs/_flow/資產管理/09_只用lib.flow.spec.ts': "import { 開 } from './_lib';",
    'tests/specs/_flow/IPAM/01.flow.spec.ts': "goto('/ipamFixed/#/fixedHistory')",
  };
  const o = { modulePages: pagesOf, readTest: (t) => files[t] ?? '' };
  assert.deepEqual(freshScope({ tests: ['tests/specs/_flow/資產管理/01_網段.flow.spec.ts'] }, undefined, o),
    [{ module: '資產管理', pages: ['/assetsmanager/#/subnet', '/assetsmanager/#/room'], why: '' }]);
  const none = freshScope({ tests: ['tests/specs/_flow/資產管理/09_只用lib.flow.spec.ts'] }, undefined, o);
  assert.deepEqual(none, [{ module: '資產管理', pages: null, why: '推不出用到哪些頁，整模組重拍' }]);
  assert.deepEqual(freshScope({ tests: ['tests/specs/_flow/IPAM/01.flow.spec.ts'] }, undefined, o), [{ module: 'IPAM固網管理', pages: ['/ipamFixed/#/fixedHistory'], why: '' }]);
  // 篩選：背景的篩選頁對到網址；對不到就整模組
  const job = { 工單: '篩選：資產管理（畫面版）', 背景: '模組代碼：assetsmanager\n篩選頁：機房地點管理、IP配發申請' };
  assert.deepEqual(freshScope({ tests: ['tests/specs/_data/篩選.ui.spec.ts'], job }, undefined, o), [{ module: '資產管理', pages: ['/assetsmanager/#/room', '/assetsmanager/#/ipApply'], why: '' }]);
  const bad = freshScope({ tests: ['tests/specs/_data/篩選.ui.spec.ts'], job: { ...job, 背景: '篩選頁：沒這頁' } }, undefined, o);
  assert.equal(bad[0].pages, null);
  assert.match(bad[0].why, /篩選頁對不到網址：沒這頁.*整模組重拍/);
  assert.match(freshScope({ tests: ['tests/specs/_data/篩選.ui.spec.ts'], job: { 工單: '篩選：資產管理' } }, undefined, o)[0].why, /篩選沒選頁/);
  // 跑一輪：整模組
  assert.deepEqual(freshScope({ extra: { codes: ['assetsmanager'] } }, '跑一輪', o), [{ module: '資產管理', pages: null, why: '' }]);
});

test('重測：確認畫面把推出的頁交給 ensureFresh；推不出時 note 寫「整模組重拍」', async () => {
  const { deps, calls } = fakes();
  const got = [];
  const files = { 'tests/specs/_flow/資產管理/01_網段.flow.spec.ts': "goto('/assetsmanager/#/subnet')", 'tests/specs/_flow/資產管理/09.flow.spec.ts': '' };
  const mk = (test) => ({ ...deps, modulePages: pagesOf, readTest: (t) => files[t] ?? '', ensureFresh: (m, o) => { got.push([m, o]); return { note: `${m}：假` }; },
    matchJob: () => ({ rule: '重測功能', steps: [`業務流程員|x|${test}`] }), runTests: (tests) => { calls.run++; return { tests, passed: 1, failed: [], failedSig: [], trace: 't', report: 'r' }; } });
  await run(mk('tests/specs/_flow/資產管理/01_網段.flow.spec.ts'));
  assert.deepEqual(got[0], ['資產管理', { force: false, pages: ['/assetsmanager/#/subnet'] }]);
  await run(mk('tests/specs/_flow/資產管理/09.flow.spec.ts'));
  assert.deepEqual(got[1], ['資產管理', { force: false }]);
  assert.match(calls.update.at(-1).result, /推不出用到哪些頁，整模組重拍/);
});

test('畫面跟頁面知識不一樣、等人回答 → 用到那裡的測試先不跑；全被擋就等人決定、不跑 Playwright（12-11）', async () => {
  const T = 'tests/specs/_flow/資產管理/F20_網段新增刪除.flow.spec.ts';
  const { deps, calls } = fakes({ failed: [], sigs: [] });
  deps.matchJob = () => ({ rule: '重測功能', steps: [`業務流程員|重測|${T}`] });
  deps.ensureFresh = (m) => ({ note: `${m}：假`, blocked: [{ test: T, url: '/assetsmanager/#/twmadmin/network', why: '不見：頁面按鈕「新增」', card: 'QC-7' }] });
  const { out } = await run(deps);
  assert.equal(calls.run, 0);
  assert.equal(out.status, '等人決定');
  assert.match(calls.update.at(-1).result, /先不跑 1 支.*F20_網段新增刪除\.flow\.spec\.ts.*不見：頁面按鈕「新增」（QC-7）/);
});

test('只擋一部分：其他測試照跑，結果寫明先不跑哪支', async () => {
  const A = 'tests/specs/_api/資產管理/04_網段.api.spec.ts', B = 'tests/specs/_flow/資產管理/F20_網段新增刪除.flow.spec.ts';
  const { deps, calls } = fakes({ failed: [], sigs: [] });
  deps.matchJob = () => ({ rule: '重測功能', steps: [`業務流程員|重測|${A} ${B}`] });
  let ran = null;
  deps.runTests = (tests) => { calls.run++; ran = tests; return { tests, scope: 'assetsmanager', passed: 1, skipped: 0, failed: [], failedSig: [], trace: 'x', report: 'x/results.json' }; };
  deps.ensureFresh = (m) => ({ note: `${m}：假`, blocked: [{ test: B, url: '/u', why: '不見：頁面按鈕「新增」', card: 'QC-8' }] });
  const { out } = await run(deps);
  assert.deepEqual(ran, [A]);
  assert.match(out.result, /先不跑 1 支.*F20_網段新增刪除/);
});
