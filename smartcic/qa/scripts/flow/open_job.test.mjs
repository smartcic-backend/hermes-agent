// open_job.mjs、catalog.mjs 的驗證：node --test scripts/flow/open_job.test.mjs
// 不開真的工單（openJob／startFlow／wake 都換成假的）；「真對照表」那幾條用專案裡的派工對照表＋測試檔，確保畫面上選得到的每一項都配得到規則。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, buildTest, buildDocCheck, open } from './open_job.mjs';
import { catalog, featureOf } from './catalog.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAT = [
  { module: '資產管理', code: 'assetsmanager', retest: true, features: ['網段'], pages: [{ name: '機房地點管理', url: '/assetsmanager/#/datacenter' }] },
  { module: '弱點管理', code: 'vuln', retest: false, features: [], pages: [{ name: '弱點清單', url: '/vuln/#/list' }] },
];

test('featureOf：去編號前綴、去副檔名、取第一段', () => {
  assert.equal(featureOf('04b_網段_新增.api.spec.ts'), '網段');
  assert.equal(featureOf('F20_配發_送出.flow.spec.ts'), '配發');
  assert.equal(featureOf('F02-F12_回收.flow.spec.ts'), '回收');
  assert.equal(featureOf('盤點.spec.ts'), '盤點');
});

test('catalog：頁面照網址分模組、只有能重測的模組有功能、底線開頭的測試檔不算', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-'));
  try {
    fs.mkdirSync(path.join(root, 'pom', 'models'), { recursive: true });
    fs.writeFileSync(path.join(root, 'pom', 'models', 'a.json'), JSON.stringify({ name: '機房地點管理', page: '/assetsmanager/#/datacenter' }));
    fs.writeFileSync(path.join(root, 'pom', 'models', 'bad.json'), '{壞掉');
    const api = path.join(root, 'tests', '_agents_trial', '_api', '資產管理');
    fs.mkdirSync(api, { recursive: true });
    for (const f of ['01_網段_新增.api.spec.ts', '02_網段_刪除.api.spec.ts', '_lib.spec.ts', 'README.md']) fs.writeFileSync(path.join(api, f), '');
    const c = catalog(root);
    assert.deepEqual(c.map((m) => m.module), ['資產管理']);
    assert.deepEqual(c[0].features, ['網段']);
    assert.deepEqual(c[0].pages, [{ name: '機房地點管理', url: '/assetsmanager/#/datacenter' }]);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('build：五種類型組出的標題', () => {
  assert.equal(build({ type: 'retest', module: '資產管理', feature: '網段' }, { cat: CAT }).title, '重測資產管理的網段');
  assert.equal(build({ type: 'round', module: '資產管理', reset: true }, { cat: CAT }).expect, '跑一輪');
  assert.match(build({ type: 'update', module: '資產管理', page: '機房地點管理' }, { cat: CAT }).background, /\/assetsmanager\/#\/datacenter/);
  assert.equal(build({ type: 'explore', module: '資產管理', page: '機房地點管理' }, { cat: CAT }).expect, null);
});

test('build：擋掉不合理的輸入', () => {
  assert.throws(() => build({ type: 'retest', module: '弱點管理', feature: 'x' }, { cat: CAT }), /還沒有寫入測試/);
  assert.throws(() => build({ type: 'retest', module: '資產管理', feature: '網段 新增' }, { cat: CAT }), /一個詞/);
  assert.equal(build({ type: 'round', module: '資產管理' }, { cat: CAT }).expect, '跑一輪'); // 11-17：不用勾已重置
  assert.throws(() => build({ type: 'update', module: '資產管理', page: '不存在' }, { cat: CAT }), /清單選/);
  assert.throws(() => build({ type: 'nope' }, { cat: CAT }), /類型只能是/);
});

test('build failed：從上次結果取失敗的測試檔，不在了的濾掉', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fail-'));
  try {
    const dir = path.join(root, 'tests', '_agents_trial', '_api', '資產管理');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '04_網段.api.spec.ts'), '');
    const report = () => ({ scope: 'assetsmanager', failed: [
      '網段 A（_agents_trial/_api/資產管理/04_網段.api.spec.ts:5）',
      '網段 B（_agents_trial/_api/資產管理/04_網段.api.spec.ts:30）',
      '自測（_agents_trial/_api/資產管理/99_已刪.api.spec.ts:1）',
    ] });
    const b = build({ type: 'failed', job: 'x' }, { cat: CAT, report, root, origin: () => ({ module: '資產管理', background: '' }) });
    assert.equal(b.background, '只重跑上次失敗的測試：tests/_agents_trial/_api/資產管理/04_網段.api.spec.ts');
    assert.equal(b.module, '資產管理');
    assert.throws(() => build({ type: 'failed', job: 'x' }, { cat: CAT, report: () => ({ failed: ['自測（_agents_trial/_api/資產管理/99_已刪.api.spec.ts:1）'] }), root, origin: () => ({}) }), /已經不在了/);
    assert.throws(() => build({ type: 'failed', job: 'x' }, { cat: CAT, report: () => ({ failed: [] }), root, origin: () => ({}) }), /沒有失敗/);
    assert.throws(() => build({ type: 'failed', job: 'x' }, { cat: CAT, report: () => null, root, origin: () => ({}) }), /還沒有測試結果/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('open：配到的規則跟預期不同就不開', () => {
  let opened = 0;
  assert.throws(() => open({ type: 'retest', module: '資產管理', feature: '網段' }, { cat: CAT, matchJob: () => ({ rule: null, why: '沒配到' }), openJob: () => { opened++; return 'x'; } }), /沒開/);
  assert.equal(opened, 0);
});

test('open：固定流程直接開始、其他叫醒 notion_watch', () => {
  const calls = [];
  const deps = { cat: CAT, openJob: (b) => { calls.push(['open', b.title]); return 'a'.repeat(32); }, startFlow: (id) => calls.push(['flow', id]), wake: () => calls.push(['wake']) };
  const r1 = open({ type: 'retest', module: '資產管理', feature: '網段' }, { ...deps, matchJob: () => ({ rule: '重測功能', engine: '固定流程' }) });
  assert.equal(r1.started, '固定流程已開始');
  const r2 = open({ type: 'explore', module: '資產管理', page: '機房地點管理' }, { ...deps, matchJob: () => ({ rule: null }) });
  assert.equal(r2.started, '配不到固定流程，改成等人決定');
  assert.deepEqual(calls, [['open', '重測資產管理的網段'], ['flow', 'a'.repeat(32)], ['open', '探索：資產管理 › 機房地點管理'], ['wake']]);
});

test('buildTest：每模組一張；有選頁＝探索幾頁，沒選頁看已重置（11-17 固定流程）', () => {
  const cat = [...CAT, { module: 'RAS連線查閱', code: 'ras', retest: false, features: [], pages: [{ name: '連線紀錄', url: '/ras/#/log' }] }]
  const bs = buildTest({ modules: ['資產管理', '弱點管理', 'RAS連線查閱'], pages: ['機房地點管理', '弱點清單'] }, { cat });
  assert.deepEqual(bs.map((b) => b.title), ['測試：資產管理 › 機房地點管理', '測試：弱點管理 › 弱點清單', '跑一輪RAS連線查閱']); // 11-17：整個模組直接跑一輪（種子自動補齊）
  assert.match(bs[0].background, /資產管理 › 機房地點管理（\/assetsmanager\/#\/datacenter）/);
  assert.deepEqual(bs.map((b) => b.expect), ['探索幾頁', '探索幾頁', '跑一輪']);
  assert.equal(buildTest({ modules: ['弱點管理'], reset: true }, { cat }).at(0).expect, '跑一輪');
  assert.throws(() => buildTest({ modules: [] }, { cat }), /至少選一個/);
  assert.throws(() => buildTest({ modules: ['資產管理'], pages: ['弱點清單'] }, { cat }), /不屬於/);
});

test('open test：一張配不到就都不開；開多張只叫醒 notion_watch 一次', () => {
  const calls = [];
  const deps = { cat: CAT, openJob: (b) => { calls.push(b.title); return 'b'.repeat(32); }, wake: () => calls.push('wake'), startFlow: () => calls.push('flow') };
  assert.throws(() => open({ type: 'test', modules: ['資產管理', '弱點管理'] }, { ...deps, matchJob: (j) => ({ rule: /資產/.test(j.title) ? null : '跑一輪' }) }), /沒開/);
  assert.equal(calls.length, 0);
  const r = open({ type: 'test', modules: ['資產管理', '弱點管理'] }, { ...deps, matchJob: () => ({ rule: '跑一輪' }) }); // 假的沒帶引擎＝不是固定流程 → 叫醒 notion_watch
  assert.equal(r.jobs.length, 2);
  assert.deepEqual(calls, ['跑一輪資產管理', '跑一輪弱點管理', 'wake']);
});

// —— 用真的派工對照表：畫面選單上每一項都要配得到 ——
const REAL = catalog();
const noOpen = { openJob: () => { throw new Error('dry 不該開單'); } };

test('真對照表：每個可重測功能 → 重測功能', () => {
  for (const m of REAL.filter((x) => x.retest)) for (const feature of m.features) {
    const r = open({ type: 'retest', module: m.module, feature, dry: true }, noOpen);
    assert.equal(r.rule, '重測功能', `${m.module}／${feature}`);
  }
});

test('真對照表：每個頁面 → 已更版；探索 → 配不到（等人決定）', () => {
  for (const m of REAL) for (const pg of m.pages) {
    assert.equal(open({ type: 'update', module: m.module, page: pg.name, dry: true }, noOpen).rule, '已更版', `${m.module} › ${pg.name}`);
    assert.equal(open({ type: 'explore', module: m.module, page: pg.name, dry: true }, noOpen).rule, null, `${m.module} › ${pg.name}`);
  }
});

test('真對照表：開始測試——選頁 → 探索幾頁；整模組 → 跑一輪（11-17 不用勾已重置）', () => {
  const mods = REAL.map((m) => m.module);
  const pages = REAL.flatMap((m) => m.pages.map((p) => p.name));
  const all = open({ type: 'test', modules: mods, pages, dry: true }, noOpen).jobs;
  assert.ok(all.every((j) => j.rule === '探索幾頁'), JSON.stringify(all.filter((j) => j.rule !== '探索幾頁').map((j) => j.title)));
  assert.ok(open({ type: 'test', modules: mods, dry: true }, noOpen).jobs.every((j) => j.rule === '跑一輪'));
  assert.ok(open({ type: 'test', modules: mods, reset: true, dry: true }, noOpen).jobs.every((j) => j.rule === '跑一輪'));
});

test('真對照表：比對文件——每個模組的每一頁單獨開，都配到「比對文件」（固定流程）', () => {
  for (const m of REAL) for (const p of m.pages) {
    const r = open({ type: 'doccheck', modules: [m.module], pages: [p.name], dry: true }, noOpen);
    assert.equal(r.jobs.length, 1);
    assert.equal(r.jobs[0].rule, '比對文件', r.jobs[0].title);
  }
});

test('比對文件只收一個模組＋一頁（11-24 使用者：不要丟一堆給 AI）', () => {
  assert.throws(() => buildDocCheck({ modules: ['資產管理'] }, { cat: CAT }), /只比一頁/);
  assert.throws(() => buildDocCheck({ modules: ['資產管理'], pages: ['機房地點管理', 'x'] }, { cat: CAT }), /只比一頁/);
  assert.throws(() => buildDocCheck({ modules: ['資產管理', '弱點管理'], pages: ['機房地點管理'] }, { cat: CAT }), /一個模組/);
  const [j] = buildDocCheck({ modules: ['資產管理'], pages: ['機房地點管理'] }, { cat: CAT });
  assert.equal(j.title, '比對文件：資產管理 › 機房地點管理');
});

test('open doccheck：固定流程直接開始、不叫醒 notion_watch', () => {
  const calls = [];
  const r = open({ type: 'doccheck', modules: ['資產管理'], pages: ['機房地點管理'] }, { cat: CAT, openJob: (b) => { calls.push(b.background); return 'c'.repeat(32); }, startFlow: () => calls.push('flow'), wake: () => calls.push('wake') });
  assert.equal(r.jobs[0].started, '固定流程已開始');
  assert.match(calls[0], /\/assetsmanager\/#\/datacenter/);
  assert.deepEqual(calls.slice(1), ['flow']);
});

test('真對照表：每個模組跑一輪 → 跑一輪', () => {
  for (const m of REAL) assert.equal(open({ type: 'round', module: m.module, reset: true, dry: true }, noOpen).rule, '跑一輪', m.module);
});

test('真對照表：只重跑失敗 → 指定測試路徑', () => {
  const dir = path.join(ROOT, 'tests', '_agents_trial', '_api', '資產管理');
  const f = fs.readdirSync(dir).find((x) => x.endsWith('.spec.ts') && !x.startsWith('_'));
  const r = open({ type: 'failed', job: 'x', dry: true }, { ...noOpen, report: () => ({ scope: 'assetsmanager', failed: [`t（_agents_trial/_api/資產管理/${f}:1）`] }), origin: () => ({ module: '資產管理', background: '' }) });
  assert.equal(r.rule, '指定測試路徑');
});

// P18（11-27）：篩選工單按「重跑失敗」——模組照原工單、背景帶模組代碼／篩選頁／看畫面；有空白括號的每頁檔改帶資料夾；讀不到背景或沒模組代碼不開
test('真對照表：篩選工單重跑失敗 → 帶模組代碼、篩選頁，模組照原工單', () => {
  const failed = [
    `x（_agents_trial/_data/篩選.api.spec.ts:3）`,
    `y（_agents_trial/_data/篩選.ui.spec.ts:9）`,
  ];
  const report = () => ({ scope: 'vms', failed });
  const bg = '測試：tests/_agents_trial/_data/篩選.api.spec.ts tests/_agents_trial/_data/篩選.ui.spec.ts\n模組代碼：vms\n篩選頁：弱點清單、資產弱點查詢\n看畫面：是';
  const r = open({ type: 'failed', job: 'x', dry: true }, { ...noOpen, report, origin: () => ({ module: '弱點管理', background: bg }) });
  assert.equal(r.rule, '指定測試路徑');
  assert.equal(r.module, '弱點管理');
  assert.equal(r.background, '只重跑上次失敗的測試：tests/_agents_trial/_data/篩選.api.spec.ts tests/_agents_trial/_data/篩選.ui.spec.ts\n模組代碼：vms\n篩選頁：弱點清單、資產弱點查詢\n看畫面：是');
  // 原工單沒記模組 → 用結果的 scope 反查
  assert.equal(open({ type: 'failed', job: 'x', dry: true }, { ...noOpen, report, origin: () => ({ module: '', background: bg }) }).module, '弱點管理');
  // 讀不到背景、背景沒模組代碼 → 不開（不然會跑全部模組）
  assert.throws(() => build({ type: 'failed', job: 'x' }, { report, origin: () => ({ module: '弱點管理', background: null }) }), /讀不到原工單的背景/);
  assert.throws(() => build({ type: 'failed', job: 'x' }, { report, origin: () => ({ module: '弱點管理', background: '測試：x' }) }), /沒寫模組代碼/);
});

test('重跑失敗：路徑有空白或括號改帶資料夾、版本行不帶', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fail-'));
  try {
    const dir = path.join(root, 'tests', '_agents_trial', '_data', '篩選畫面', '資產管理');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'IP 配發(申請).ui.spec.ts'), '');
    const report = () => ({ scope: 'assetsmanager', failed: ['z（_agents_trial/_data/篩選畫面/資產管理/IP 配發(申請).ui.spec.ts:4）'] });
    const b = build({ type: 'failed', job: 'x' }, { report, root, origin: () => ({ module: '資產管理', background: '版本：畫面版\n模組代碼：assetsmanager\n只跑：F20' }) });
    assert.equal(b.background, '只重跑上次失敗的測試：tests/_agents_trial/_data/篩選畫面/資產管理\n模組代碼：assetsmanager\n只跑：F20');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

// 改既有測試＋帶圖（11-25）：真對照表要配到「寫測試」（背景有測試路徑也不能配到「指定測試路徑」）
test('寫測試：改既有測試＋圖 → 配寫測試、背景帶路徑與圖、圖放進 Notion 工單', () => {
  const dir = path.join(ROOT, 'tests', '_agents_trial', '_flow');
  const f = fs.readdirSync(dir, { recursive: true }).map(String).find((x) => x.endsWith('.spec.ts')).split(path.sep).join('/');
  const ed = `tests/_agents_trial/_flow/${f}`;
  const imgDir = path.join(ROOT, 'state', 'write_images');
  fs.mkdirSync(imgDir, { recursive: true });
  const img = 'unit-test-0000.png';
  fs.writeFileSync(path.join(imgDir, img), 'x');
  try {
    const cat = [{ module: '系統設定', todo: [] }];
    let shots = null;
    const r = open({ type: 'write', module: '系統設定', edit: ed, need: '預期應該是被擋', imgs: [img] },
      { cat, openJob: () => 'f'.repeat(32), startFlow: () => {}, wake: () => {}, addShots: (id, files) => { shots = { id, files }; } });
    assert.equal(r.rule, '寫測試');
    assert.match(r.title, /^寫測試：系統設定 改 /);
    assert.equal(shots.id, 'f'.repeat(32));
    assert.equal(shots.files.length, 1);
    const d = open({ type: 'write', module: '系統設定', edit: ed, need: 'x', imgs: [img], dry: true }, { cat });
    assert.match(d.background, new RegExp(`要改的測試：${ed.replace(/[.()]/g, '\$&')}`));
    assert.match(d.background, /圖：state\/write_images\/unit-test-0000\.png/);
    // 一條流程兩支（API 版｜畫面版）：背景用、分隔，派工一樣配寫測試
    const adir = path.join(ROOT, 'tests', '_agents_trial', '_api');
    const a = `tests/_agents_trial/_api/${fs.readdirSync(adir, { recursive: true }).map(String).find((x) => x.endsWith('.spec.ts')).split(path.sep).join('/')}`;
    const two = open({ type: 'write', module: '系統設定', edit: `${a}|${ed}`, need: 'x', dry: true }, { cat });
    assert.equal(two.rule, '寫測試');
    assert.ok(two.background.includes(`要改的測試：${a}、${ed}`));
    assert.throws(() => open({ type: 'write', module: '系統設定', edit: 'tests/../x.spec.ts', need: 'x', dry: true }, { cat }), /不在/);
    assert.throws(() => open({ type: 'write', module: '系統設定', edit: ed, need: '', dry: true }, { cat }), /哪裡錯/);
    assert.throws(() => open({ type: 'write', module: '系統設定', need: 'x', imgs: ['../a.png'], dry: true }, { cat }), /圖不在/);
  } finally { fs.rmSync(path.join(imgDir, img), { force: true }); }
});

// 篩選畫面版每頁獨立（D46）：工單背景要帶模組資料夾，派工解析得出來（檔名有空白、括號，所以帶資料夾不逐檔）
test('篩選工單：畫面版帶 篩選畫面/<模組> 資料夾、API 版不帶；派工認得這個路徑', async () => {
  const { buildFilter, FILTER_UI_DIR } = await import('./open_job.mjs');
  const { matchJob } = await import('../dispatch_table.mjs');
  const cat = [{ module: '資產管理', code: 'assetsmanager', pages: [{ name: 'IP配發申請', url: '/assetsmanager/#/x' }] }];
  const models = [{ name: 'IP配發申請', url: '/assetsmanager/#/x' }];
  const [ui] = buildFilter({ modules: ['資產管理'], pages: ['IP配發申請'], kind: 'flow' }, { cat, models });
  assert.match(ui.background, new RegExp(FILTER_UI_DIR('資產管理')));
  assert.match(ui.background, /篩選頁：IP配發申請/);
  const [api] = buildFilter({ modules: ['資產管理'], kind: 'api' }, { cat, models });
  assert.doesNotMatch(api.background, /篩選畫面/);
  const m = matchJob({ title: ui.title, context: ui.background });
  assert.ok(JSON.stringify(m.steps || []).includes(FILTER_UI_DIR('資產管理')), JSON.stringify(m));
});

// 12-01：/job-open 的參數檢查從 plugin_api.py 搬到 parseArgs（外掛原樣轉送 query）
test('parseArgs：辦公室送的參數照舊收（旗標 =1、清單用 |、job 帶連字號也行）', async () => {
  const { parseArgs } = await import('./open_job.mjs');
  const o = parseArgs(['--type=test', '--modules=資產管理|弱點管理', '--pages=IP配發申請', '--headed=1', '--dry']);
  assert.deepEqual([o.type, o.modules, o.pages, o.headed, o.dry, o.reset], ['test', ['資產管理', '弱點管理'], ['IP配發申請'], true, true, false]);
  assert.equal(parseArgs(['--type=failed', `--job=${'ab'.repeat(4)}-${'c'.repeat(4)}-${'d'.repeat(4)}-${'e'.repeat(4)}-${'f'.repeat(12)}`]).job, 'abababab' + 'cccc' + 'dddd' + 'eeee' + 'f'.repeat(12));
  assert.equal(parseArgs(['--type=write', '--need=第一行\n第二行']).need, '第一行\n第二行');
  assert.deepEqual(parseArgs(['--type=write', '--imgs=a.png|b-1.jpg']).imgs, ['a.png', 'b-1.jpg']);
});

test('parseArgs：不認得的參數、格式不對都擋（以前外掛擋的這裡也擋）', async () => {
  const { parseArgs, ParamError } = await import('./open_job.mjs');
  for (const argv of [['--type=rm'], ['--module=資產管理'], ['--type=retest', '--hack=1'], ['--type=issue', '--bug=xyz'], ['--type=issue', '--issue=1a'],
    ['--type=write', '--edit=tests/../x.spec.ts'], ['--type=write', '--edit=scripts/x.mjs'], ['--type=write', '--imgs=../a.png'], ['--type=retest', '--kind=sql'],
    ['--type=retest', '--module=a\tb'], ['--type=write', `--need=${'x'.repeat(1501)}`], ['type=retest']]) {
    assert.throws(() => parseArgs(argv), ParamError, argv.join(' '));
  }
});

// 業務流程「只跑」（11-27 契約甲）：一支檔常放好幾條流程。以前要每支檔都有「test('F02…」才加只跑，
// API 檔標題沒代碼、畫面檔用 ${k.F.退回} 組字 → 選 F02 整檔 7 條全跑。現在每支檔各自判斷
function flowRoot(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'only-'));
  for (const [f, src] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), src); }
  return root;
}
const A01 = 'tests/_agents_trial/_api/資產管理/01_配發.api.spec.ts';
const FV = 'tests/_agents_trial/_flow/資產管理/F02-F12_退回抽單重新申請.flow.spec.ts';
const F01V = 'tests/_agents_trial/_flow/資產管理/F01_IP配發.flow.spec.ts';
const flowCat = (flows) => [{ module: '資產管理', code: 'assetsmanager', retest: true, features: [], pages: [], flows }];

test('業務流程：F02 API 版 → 背景有只跑：F02', () => {
  const root = flowRoot({ [A01]: "test('F01 申請 → 核可', () => {});\ntest('F02 申請 → 退回', () => {});\n" });
  try {
    const cat = flowCat([{ name: 'IP配發：退回', code: 'F02', api: [A01], flow: [] }, { name: 'IP配發：申請 → 核可', code: 'F01', api: [A01], flow: [] }]);
    const b = build({ type: 'retest', module: '資產管理', flow: 'IP配發：退回', kind: 'api' }, { cat, root });
    assert.match(b.background, /^只跑：F02$/m);
    assert.doesNotMatch(b.background, /不篩標題|整檔會跑/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('業務流程：畫面檔標題用 ${k.F.退回} 組字也認得（檔裡有 F02 字串常數）', () => {
  const root = flowRoot({ [FV]: "const K = [{ 名稱: 'IP配發', F: { 退回: 'F02', 抽單: 'F03', 重新申請: 'F04' } }];\nfor (const k of K) test(`${k.F.退回}／${k.F.重新申請} ${k.名稱}：退回`, () => {});\n" });
  try {
    const cat = flowCat([{ name: 'IP配發：退回', code: 'F02', api: [], flow: [FV] }, { name: 'IP配發：抽單', code: 'F03', api: [], flow: [FV] }]);
    assert.match(build({ type: 'retest', module: '資產管理', flow: 'IP配發：退回', kind: 'flow' }, { cat, root }).background, /^只跑：F02$/m);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('業務流程：某檔沒有代碼 → 那支整檔跑（背景寫明）、其他照只跑；共用檔才警告', () => {
  const root = flowRoot({
    [A01]: "test('申請 → 退回', () => {});\ntest('申請 → 抽單', () => {});\n", // 共用、沒代碼
    [FV]: "test('F02 畫面退回', () => {});\ntest('F03 畫面抽單', () => {});\n",
    [F01V]: "test('畫面申請 → 核可', () => {});\n", // 這條專用、沒代碼
  });
  try {
    const cat = flowCat([
      { name: 'IP配發：申請 → 核可', code: 'F01', api: [A01], flow: [F01V] },
      { name: 'IP配發：退回', code: 'F02', api: [A01], flow: [FV] },
      { name: 'IP配發：抽單', code: 'F03', api: [A01], flow: [FV] },
    ]);
    const b = build({ type: 'retest', module: '資產管理', flow: 'IP配發：退回', kind: '' }, { cat, root });
    assert.match(b.background, /^只跑：F02$/m);
    assert.match(b.background, /^不篩標題：01_配發.api.spec.ts$/m); // 只寫檔名：派工會把背景裡 tests/ 開頭的都當成要跑的檔（重跑失敗照抄這行時不能多跑）
    assert.match(b.background, /01_配發\.api\.spec\.ts 沒有以流程代碼開頭的測試標題，整檔會跑/);
    assert.match(b.background, /^範圍：2 支檔/m);
    // 唯一一支、沒代碼 → 不加只跑，整檔跑
    const c = build({ type: 'retest', module: '資產管理', flow: 'IP配發：申請 → 核可', kind: 'flow' }, { cat, root });
    assert.doesNotMatch(c.background, /只跑/);
    // 行號限定的路徑（IPAM 畫面版 檔:行）：不篩標題，但不算整檔、不警告
    const L = 'tests/_agents_trial/_flow/IPAM固網流程.spec.ts';
    const A1 = 'tests/_agents_trial/_api/IPAM/01_固網.api.spec.ts';
    for (const [f, src] of [[L, "test('I1建Pool：x', () => {});\n"], [A1, "test('P01 建 Pool', () => {});\ntest('P02 配發', () => {});\n"]]) {
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), src);
    }
    const ip = [{ module: 'IPAM固網管理', code: 'ipamFixed', retest: true, features: [], pages: [], flows: [{ name: '建 Pool', code: 'P01', api: [A1], flow: [`${L}:1`] }, { name: '配發', code: 'P02', api: [A1], flow: [`${L}:2`] }] }];
    const d = build({ type: 'retest', module: 'IPAM固網管理', flow: '建 Pool', kind: '' }, { cat: ip, root });
    assert.match(d.background, /^只跑：P01$/m);
    assert.match(d.background, /^不篩標題：IPAM固網流程.spec.ts$/m);
    assert.doesNotMatch(d.background, /整檔會跑/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('onlyGrep：代碼前後可接全形斜線（F03／F04）、不篩標題的檔用檔名放行；hasCodeTitle 認組字標題', async () => {
  const { onlyGrep, hasCodeTitle } = await import('./catalog.mjs');
  const re = new RegExp(onlyGrep('F04', ['tests/_agents_trial/_api/資產管理/01_配發.api.spec.ts', 'tests/_agents_trial/_flow/IPAM固網流程.spec.ts:206']));
  assert.ok(re.test('agents-trial _flow/資產管理/F02-F12_退回抽單重新申請.flow.spec.ts IP配發 F03／F04 IP配發：畫面抽單'));
  assert.ok(re.test('agents-trial _api/資產管理/x.api.spec.ts F04 抽單後重新申請'));
  assert.ok(re.test('agents-trial _api\\資產管理\\01_配發.api.spec.ts 申請 → 退回'));
  assert.ok(re.test('agents-trial _flow/IPAM固網流程.spec.ts I1建Pool：x'));
  assert.ok(!re.test('agents-trial _api/資產管理/02_回收.api.spec.ts F08 已抽單重新申請'));
  assert.ok(!re.test('agents-trial _api/資產管理/02_回收.api.spec.ts F040 x'));
  assert.ok(!new RegExp(onlyGrep('F10')).test('agents-trial a.spec.ts F10b 選填全開'));
  assert.ok(hasCodeTitle("test('F02 x', () => {})", 'F02'));
  assert.ok(hasCodeTitle("for (const [name] of [['F34 申請逾期', 1]]) test(`${name}：存了再讀`, () => {})", 'F34'));
  assert.ok(!hasCodeTitle("test('申請 → 退回 F02', () => {})", 'F02'));
  assert.ok(!hasCodeTitle("const x = 'F02'; test('申請', () => {})", 'F02')); // 沒有組字標題：字串常數不算
});

test('真專案：資產管理 F02 API 版、畫面版、兩版都加只跑：F02', () => {
  const cat = catalog();
  const fl = cat.find((m) => m.module === '資產管理').flows.find((f) => f.code === 'F02');
  for (const kind of ['api', 'flow', '']) {
    const b = build({ type: 'retest', module: '資產管理', flow: fl.name, kind }, { cat });
    assert.match(b.background, /^只跑：F02$/m, `${kind}：${b.background}`);
    assert.doesNotMatch(b.background, /整檔會跑/, `${kind}：${b.background}`);
  }
});
