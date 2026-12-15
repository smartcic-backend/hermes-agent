// 固定流程第二批單元測試（契約_固定流程搬遷第二批.md V1）：deps 全換假的（不碰 Notion、不跑 Playwright／run_round、不叫 Hermes）。
//   node --test scripts/flow/batch2.test.mjs
import { MemorySaver } from '@langchain/langgraph';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildRetest } from './retest.mjs';
import { exploreFailures, handoffFailures, testsTouching, promotePom, VARIANTS } from './batch2.mjs';
import { matchJob } from '../jobs/dispatch_table.mjs';
import { RULES } from '../jobs/job_types.mjs';

const JOB = 'b'.repeat(32);
const BUG = 'c'.repeat(32);
const OK = (動作 = '建單', extra = {}) => JSON.stringify({ 失敗: 1, 類別: '第6類', 動作, 標題: '資產管理_網段管理_x', 類型: '功能邏輯', 前後端: '後端', 說明: 'x', ...extra });
const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-b2-'));

function fakes(rule, job, extra = {}) {
  const calls = { update: [], ask: 0, apply: [], card: [], verify: [], draft: [], explore: [], round: [], bug: [] };
  const deps = {
    showJob: () => job,
    updateJob: (id, f) => calls.update.push(f),
    ensureFresh: (m) => { calls.fresh = [...(calls.fresh || []), m]; return { note: `${m}：假` }; },
    matchJob: () => ({ rule, steps: [`探索員|比對 資產管理 › 網段管理（/assetsmanager/#/subnet）`] }),
    loadKnown: () => ({}),
    bugVerify: (a) => { calls.verify.push(a); return { status: 0, line: 'ok' }; },
    prepare: (h) => ({ text: '===== 已替你查好 =====', meta: { scope: 'assetsmanager', moduleName: '資產管理', types: ['功能邏輯'], trace: h.trace, fails: h.failed.map((line, i) => ({ line, sig: h.failedSig[i], module: '資產管理', page: '網段管理' })) } }),
    ask: async () => { calls.ask++; return { text: extra.answer || OK(), ms: 5 }; },
    apply: (a) => { calls.apply.push(a); return '已處理'; },
    questionCard: (a) => { calls.card.push(a); return 'QC-1'; },
    report: () => {},
    openDraftJob: (o) => { calls.draft.push(o); return 'd'.repeat(32); },
    ensureSeeds: (codes) => { calls.seeds = codes; return { note: '種子補齊（假）', failed: [] }; }, // 12-15：不能真的跑種子腳本
    ...extra.deps,
  };
  return { deps, calls };
}
const go = async (rule, job, extra) => {
  const { deps, calls } = fakes(rule, job, extra);
  const g = buildRetest(deps, { checkpointer: new MemorySaver(), logDir, variant: VARIANTS[rule] });
  const out = await g.invoke({ jobId: JOB }, { configurable: { thread_id: `${Math.random()}` } });
  return { out, calls };
};
const MD_FAIL = '**通過 1、失敗 1**\n- ❌ 資產管理 › 網段管理：失敗\n  - 查詢後表格 500\n';
const MD_OK = '**通過 2、失敗 0**\n';

test('對照表：畫面開的四種工單配到對的固定流程', () => {
  const m = (title, background) => matchJob({ title, context: background });
  assert.equal(m('測試：資產管理 › 網段管理', '只測這幾頁（探索即測試）：\n資產管理 › 網段管理（/assetsmanager/#/subnet）').rule, '探索幾頁');
  assert.equal(m('測試：整個資產管理', '測整個資產管理；.89 沒有重置，總管判斷要不要先灌種子').rule, '測試整個模組');
  assert.equal(m('跑一輪資產管理', '.89 已重置，跑一輪資產管理').rule, '跑一輪');
  for (const t of ['探索幾頁', '測試整個模組', '跑一輪', '已更版', '缺陷已修重測']) {
    const r = RULES.find((x) => x.名稱 === t);
    assert.equal(r.引擎, '固定流程', t);
  }
});

test('探索幾頁：沒失敗 → AI 0 次、同模組的頁一次交給 explore、工單完成', async () => {
  const job = { 工單: '測試：資產管理 › 網段管理、機房地點管理', 背景: '/assetsmanager/#/subnet\n/assetsmanager/#/datacenter' };
  const ran = [];
  const { out, calls: c2 } = await go('探索幾頁', job, { deps: { explore: (code, url) => { ran.push([code, url]); return { status: 0, md: MD_OK }; } } });
  assert.equal(out.status, '完成');
  assert.equal(out.aiCalls, 0);
  // 11-18：同一個模組的頁一次交給 explore（點進去送出照 split 分線同時跑）
  assert.deepEqual(ran, [['assetsmanager', '/assetsmanager/#/subnet,/assetsmanager/#/datacenter']]);
  assert.match(c2.update.at(-1).result, /2 頁探索即測試/);
});

test('探索幾頁：不同模組各跑一次', async () => {
  const job = { 工單: '測試', 背景: '/assetsmanager/#/subnet\n/vms/#/weaknessQuery\n/assetsmanager/#/datacenter' };
  const ran = [];
  const { calls } = await go('探索幾頁', job, { deps: { explore: (code, url) => { ran.push([code, url]); return { status: 0, md: MD_OK }; } } });
  assert.deepEqual(ran, [['assetsmanager', '/assetsmanager/#/subnet,/assetsmanager/#/datacenter'], ['vms', '/vms/#/weaknessQuery']]);
  // 12-15：探索開頭也補種子，兩個模組都補
  assert.deepEqual(calls.seeds, ['assetsmanager', 'vms']);
});

test('探索幾頁：有新失敗 → 不叫 AI、列出那頁、等人決定（11-26）', async () => {
  const job = { 工單: '測試：資產管理 › 網段管理', 背景: '/assetsmanager/#/subnet' };
  const { out, calls } = await go('探索幾頁', job, { deps: { explore: () => ({ status: 0, md: MD_FAIL }) } });
  assert.equal(out.status, '等人決定');
  assert.equal(calls.ask, 0);
  assert.equal(calls.apply.length, 0);
  assert.match(out.result, /^⚠ 1 條新失敗要看/);
  assert.match(out.result, /1\. 探索即測試 資產管理 › 網段管理：查詢後表格 500/);
});

// 12-08：.89 登入頁多了「設備綁定登入」，explore.mjs 登入就掛、沒產出結果.md；工單卻寫「✓ 全部通過」、狀態完成
test('探索幾頁：explore 沒產出結果 → 不是全部通過、等人決定', async () => {
  const job = { 工單: '測試：資產管理 › 軟體查詢', 背景: '/assetsmanager/#/software' };
  const { out } = await go('探索幾頁', job, { deps: { explore: () => ({ status: 1, md: '' }) } });
  assert.equal(out.status, '等人決定');
  assert.doesNotMatch(out.result, /全部通過/);
  assert.match(out.result, /^✗ 沒跑完/);
  assert.match(out.result, /\/assetsmanager\/#\/software：沒產出結果（結束碼 1）/);
});

// 12-09：FW規則檢視 環境檢查「資料不夠」整個模組被擋，explore 照樣寫出 結果.md（通過 0、失敗 0）；工單卻寫「✓ 全部通過」、狀態完成
test('探索幾頁：模組被環境檢查擋下 → 結論寫沒測到、帶原因與處理方式、等人決定，不是全部通過', async () => {
  const job = { 工單: '測試：FW規則檢視 › 防火牆稽核啟動', 背景: '/fwaudit/#/cpfwSchedule' };
  const why = '環境檢查：資料不夠（抽了 5 個列表，扣掉種子最多 0 筆）。要處理：倒這個模組的既有資料（確定要做可加 --force）';
  const { out } = await go('探索幾頁', job, { deps: { explore: () => ({ status: 0, md: '**通過 0、失敗 0、沒跑完 0**\n', skipped: why }) } });
  assert.equal(out.status, '等人決定');
  assert.doesNotMatch(out.result, /全部通過/);
  assert.match(out.result, /^⛔ 沒測到：1 頁被環境檢查擋下/);
  assert.match(out.result, /\/fwaudit\/#\/cpfwSchedule：沒測（環境檢查：資料不夠/);
  assert.match(out.result, /要處理：倒這個模組的既有資料/);
});

test('測試整個模組（沒重置）→ 不跑、開問題卡、等人決定', async () => {
  const { out, calls } = await go('測試整個模組', { 工單: '測試：整個資產管理', 背景: '測整個資產管理；.89 沒有重置' });
  assert.equal(out.status, '等人決定');
  assert.equal(calls.card.length, 1);
  assert.equal(calls.ask, 0);
  assert.equal(calls.update.at(-1).status, '等人決定');
});

test('跑一輪：交接檔的失敗列出來、不叫 AI；要更新文件的頁開草稿工單', async () => {
  const job = { 工單: '跑一輪資產管理', 背景: '.89 已重置，跑一輪資產管理' };
  const round = (body, handoff) => {
    fs.mkdirSync(handoff, { recursive: true });
    fs.writeFileSync(path.join(handoff, 'flow.json'), JSON.stringify({ failed: ['資產管理 › 網段管理 查詢（x.spec.ts:1）'], failedSig: ['500'], trace: 'reports/2026-11-17/round' }));
    return { status: 0, text: `\n===== 卡片 summary（照抄）=====\n完整一輪（assetsmanager）：業務流程 通過 9、失敗 1；要更新文件的頁：reports/2026-11-17/round/5_要更新文件的頁面.md。結果 reports/2026-11-17/round` };
  };
  const { out, calls } = await go('跑一輪', job, { deps: { round } });
  assert.equal(out.status, '等人決定');
  assert.equal(calls.seeds, undefined, '跑一輪由 run_round 第 0.5 步自己補種子，流程開頭不重複補');
  assert.equal(calls.ask, 0);
  assert.equal(calls.draft.length, 1);
  const res = calls.update.at(-1).result;
  assert.match(res, /^⚠ 1 條新失敗要看\n/);
  assert.match(res, /寫文件草稿/);
  // 第一行不重寫數字：辦公室把結果裡所有「通過 N」「失敗 N」加總，重寫會算兩次
  assert.equal((res.match(/失敗 \d+/g) || []).length, 1);
  assert.equal(out.extra.docNote.includes('寫文件草稿'), true, 'docNote 記回 state，AI 分析重寫結果時照抄、不再開草稿');
});

test('跑一輪：run_round 沒跑完 → 失敗、不叫 AI', async () => {
  const { out, calls } = await go('跑一輪', { 工單: '跑一輪資產管理', 背景: '已重置' }, { deps: { round: () => ({ status: 1, text: 'run_round 沒產出結果' }) } });
  assert.equal(out.status, '失敗');
  assert.equal(calls.ask, 0);
});

test('缺陷已修重測：全過 → 不叫 AI（retest_run 自己回寫已修好）', async () => {
  const job = { 工單: '跑重現測試：網段', 背景: `重測方式：tests/specs/_api/資產管理/04_網段.api.spec.ts\nbug_verify.mjs --id=${BUG}` };
  const { out, calls } = await go('缺陷已修重測', job, { deps: { bugRetest: () => ({ status: 0, text: '\n===== 卡片 summary（照抄）=====\n重測 x：整支通過 3、失敗 0 → 最後驗證＝已修好。報告：r.json' }) } });
  assert.equal(out.status, '完成');
  assert.equal(calls.ask, 0);
});

test('缺陷已修重測：失敗 → 不叫 AI、等人決定（判環境問題改在 AI 分析做，見 analyze_fail.test.mjs）', async () => {
  const job = { 工單: '跑重現測試：網段', 背景: `重測方式：tests/specs/_api/資產管理/04_網段.api.spec.ts
bug_verify.mjs --id=${BUG}` };
  const bugRetest = (body, handoff) => {
    fs.mkdirSync(handoff, { recursive: true });
    fs.writeFileSync(path.join(handoff, 'flow.json'), JSON.stringify({ trace: 't', title: '分類重測失敗：x', body: '失敗特徵：網段 查詢（x.spec.ts:1）｜Timeout 240000ms' }));
    return { status: 0, text: '\n===== 卡片 summary（照抄）=====\n重測 x：整支通過 2、失敗 1 → 最後驗證＝待缺陷員判斷' };
  };
  const { out, calls } = await go('缺陷已修重測', job, { deps: { bugRetest } });
  assert.equal(out.status, '等人決定');
  assert.equal(calls.ask, 0);
  assert.equal(calls.verify.length, 0);
  assert.match(out.extra.hint, new RegExp(BUG), '提示帶缺陷 id（AI 分析時用）');
});

test('換上頁面物件（12-11）：新模型寫進 metadata 的「頁面物件」、照它重產 pom/；舊的 pom/ 檔備份；metadata 沒這頁不換', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pom-'));
  const w = (rel, t) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), t); };
  w('系統知識/頁面/模/頁甲.json', JSON.stringify({ 頁名: '頁甲', 網址: '/m/#/a', 頁面物件: { name: '頁甲', page: '/m/#/a', v: 'old' } }));
  w('pom/models/頁甲.json', JSON.stringify({ name: '頁甲', page: '/m/#/a', v: 'old' }));
  w('pom/pages/頁甲頁.ts', 'old');
  w('pom/候選/2026-01-01/models/頁甲.json', JSON.stringify({ name: '頁甲', page: '/m/#/a', v: 'new', generatedAt: '2026-01-01T00:00:00Z' }));
  const r = promotePom('/m/#/a', root, '2026-01-01'); // 舊呼叫法（root, day）＋沒給 cand → 舊的 pom/候選/<日期>/
  assert.equal(r.done, true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, '系統知識/頁面/模/頁甲.json'), 'utf8')).頁面物件.v, 'new');
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'pom/models/頁甲.json'), 'utf8')).v, 'new');
  assert.match(fs.readFileSync(path.join(root, 'pom/pages/頁甲頁.ts'), 'utf8'), /export class 頁甲頁 extends ListPage/);
  assert.match(r.backup, /^pom\/舊版\/2026-01-01\/頁甲\/\d{6}$/);
  assert.equal(fs.readFileSync(path.join(root, r.backup, 'pages/頁甲頁.ts'), 'utf8'), 'old');
  assert.equal(promotePom('/m/#/other', root, '2026-01-01').done, false);
  w('pom/候選/2026-01-01/models/頁乙.json', JSON.stringify({ name: '頁乙', page: '/m/#/b', v: 'new' }));
  assert.match(promotePom('/m/#/b', root, '2026-01-01').why, /metadata 沒有這頁/);
});

test('換上頁面物件（P1、P2）：拿這張單的那份候選、不是同天最後寫的；同天換兩次各留一份備份，第一份是真正的舊版', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pom-'));
  const w = (rel, t) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), t); };
  w('系統知識/頁面/模/頁甲.json', JSON.stringify({ 頁名: '頁甲', 網址: '/m/#/a' }));
  w('pom/models/頁甲.json', JSON.stringify({ name: '頁甲', page: '/m/#/a', v: 'v0' }));
  w('pom/pages/頁甲頁.ts', 'v0');
  for (const [run, v] of [['m_090000_aaaaaa', 'v1'], ['m_100000_fresh', 'v2']]) w(`pom/候選/2026-01-01/${run}/models/頁甲.json`, JSON.stringify({ name: '頁甲', page: '/m/#/a', v }));
  const at = new Date('2026-01-01T09:30:00');
  const r1 = promotePom('/m/#/a', { root, day: '2026-01-01', cand: 'pom/候選/2026-01-01/m_090000_aaaaaa', at });
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'pom/models/頁甲.json'), 'utf8')).v, 'v1'); // 不是後寫的 v2
  assert.match(fs.readFileSync(path.join(root, 'pom/pages/頁甲頁.ts'), 'utf8'), /'\.\.\/lib\/ListPage'/);
  const r2 = promotePom('/m/#/a', { root, day: '2026-01-01', cand: path.join(root, 'pom/候選/2026-01-01/m_100000_fresh'), at }); // 同一秒也不撞
  assert.notEqual(r1.backup, r2.backup);
  assert.equal(fs.readFileSync(path.join(root, r1.backup, 'pages/頁甲頁.ts'), 'utf8'), 'v0');
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, r2.backup, 'models/頁甲.json'), 'utf8')).v, 'v1');
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'pom/models/頁甲.json'), 'utf8')).v, 'v2');
});

test('換上頁面物件：候選跟現有一樣（只差 generatedAt）→ 不換、不備份；沿用參數的註記不疊加', async () => {
  const { keepParams } = await import('./batch2.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pom-'));
  const w = (rel, t) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), t); };
  w('pom/models/頁甲.json', JSON.stringify({ page: '/m/#/a', v: 1, generatedAt: 'old' }, null, 2) + '\n');
  w('pom/pages/頁甲頁.ts', "import x from '../lib/ListPage';");
  w('pom/候選/d/r1/models/頁甲.json', JSON.stringify({ page: '/m/#/a', v: 1, generatedAt: 'new' }));
  w('pom/候選/d/r1/pages/頁甲頁.ts', "import x from '../../../../lib/ListPage';");
  const r = promotePom('/m/#/a', { root, day: 'd', cand: 'pom/候選/d/r1' });
  assert.equal(r.done, false);
  assert.equal(r.same, true);
  assert.equal(r.why, '沒有變化');
  assert.equal(fs.existsSync(path.join(root, 'pom/舊版')), false);
  const note = '（更版後重產沒抓到參數，沿用舊版）';
  const once = keepParams({ textFields: { 名稱: { param: 'name', confidence: `實測${note}` } } }, { textFields: { 名稱: { param: null } } }).model.textFields.名稱.confidence;
  assert.equal(once, `實測${note}`);
});

test('更版比對路徑（P1、P3、P4）：每次一個 run，快照／候選／報告不互蓋；找報告、快照兩種格式都認', async () => {
  const { runTag, uniqueRun, updatePaths, findUpdateReports, findUpdateSnapDirs } = await import('../lib/update_paths.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'upaths-'));
  const at = new Date('2026-01-01T09:05:07');
  assert.equal(runTag({ code: 'gcb', job: 'a'.repeat(26) + 'abcdef', at }), 'gcb_090507_abcdef');
  assert.equal(runTag({ code: 'gcb', job: 'fresh', at }), 'gcb_090507_fresh');
  const r1 = uniqueRun(root, '2026-01-01', 'gcb_090507_fresh');
  const p1 = updatePaths('2026-01-01', r1);
  fs.mkdirSync(path.join(root, p1.snap), { recursive: true });
  const r2 = uniqueRun(root, '2026-01-01', 'gcb_090507_fresh');
  assert.equal(r2, 'gcb_090507_fresh-2');
  const p2 = updatePaths('2026-01-01', r2);
  assert.notEqual(p1.snap, p2.snap); assert.notEqual(p1.cand, p2.cand); assert.notEqual(p1.report('機房'), p2.report('機房')); assert.notEqual(p1.pomList, p2.pomList);
  assert.match(p1.snap.replace(/\\/g, '/'), /^state\/page-snapshots\/_update\/2026-01-01\/gcb_090507_fresh$/);
  assert.match(p1.cand.replace(/\\/g, '/'), /^pom\/候選\/2026-01-01\/gcb_090507_fresh$/);
  assert.match(p1.report('機房').replace(/\\/g, '/'), /^reports\/2026-01-01\/更版比對\/機房_gcb_090507_fresh\.md$/);
  // 兩次報告都在；靠工單 id 找得到早的那份
  fs.mkdirSync(path.join(root, p1.reportDir), { recursive: true });
  fs.writeFileSync(path.join(root, 'reports/2026-01-01/更版比對/機房_gcb_090000_abcdef.md'), '工單：xxabcdef');
  fs.writeFileSync(path.join(root, p2.report('機房')), '工單：fresh');
  fs.writeFileSync(path.join(root, 'reports/2026-01-01/更版比對/_頁面物件清單_gcb_1.md'), 'x');
  assert.equal(findUpdateReports(root, '2026-01-01', '機房').length, 2);
  assert.match(findUpdateReports(root, '2026-01-01', '機房', 'xxabcdef')[0], /機房_gcb_090000_abcdef\.md$/);
  // 快照：新的 <日期>/<run>/ 跟舊的 <日期>/ 都找
  fs.writeFileSync(path.join(root, p1.snap, 'gcb__x.yaml'), 'a');
  fs.writeFileSync(path.join(root, 'state/page-snapshots/_update/2026-01-01/gcb__x.yaml'), 'old');
  assert.equal(findUpdateSnapDirs(root, '2026-01-01', 'gcb__x.yaml').length, 2);
  assert.deepEqual(findUpdateSnapDirs(root, '2026-01-02', 'gcb__x.yaml'), []);
});

test('小工具：讀探索結果、交接檔、找寫到這頁的測試', () => {
  assert.deepEqual(exploreFailures(MD_FAIL).failed, ['探索即測試 資產管理 › 網段管理']);
  assert.deepEqual(handoffFailures({ body: '失敗特徵：a（f:1）｜sig1\n失敗特徵：b（f:2）｜sig2' }), { failed: ['a（f:1）', 'b（f:2）'], failedSig: ['sig1', 'sig2'] });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'touch-'));
  const d = path.join(root, 'tests', 'specs', '_flow', '資產管理');
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, '01_網段.flow.spec.ts'), "page.goto('/assetsmanager/#/subnet')");
  fs.writeFileSync(path.join(d, '02_別的.flow.spec.ts'), "page.goto('/assetsmanager/#/other')");
  assert.deepEqual(testsTouching('/subnet', '', root), ['tests/specs/_flow/資產管理/01_網段.flow.spec.ts']);
});

test('換上頁面物件：import 改回 ../lib/、新版沒抓到的篩選參數沿用舊版', async () => {
  const { keepParams, fixPageTs } = await import('./batch2.mjs');
  const { model, kept } = keepParams({ textFields: { 甲: { param: "a = '{v}'" }, 乙: { param: null } } }, { textFields: { 甲: { param: null }, 乙: { param: null }, 丙: { param: 'c' } } });
  assert.equal(model.textFields.甲.param, "a = '{v}'");
  assert.equal(model.textFields.乙.param, null);
  assert.equal(model.textFields.丙.param, 'c');
  assert.deepEqual(kept.map((k) => k.field), ['甲']);
  const ts = fixPageTs("import { ListPage } from '../../../lib/ListPage';\n  \"甲\": null,", kept);
  assert.match(ts, /from '\.\.\/lib\/ListPage'/);
  assert.match(ts, /"甲": "a = '\{v\}'"/);
});
