// write_test.mjs（固定流程：寫測試）的驗證：node --test scripts/flow/write_test.test.mjs
// 依賴全換假的：不叫 AI、不跑測試、不 commit、不碰 Notion。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildWriteTest, defaultDeps, parseAnswer, promptFor, COMMIT_OK } from './write_test.mjs';
import { matchJob } from '../dispatch_table.mjs';
import { ROOT } from './retest.mjs';

// 用專案裡真的存在的測試檔當 AI「寫好的」檔（check 會看檔案在不在）
const T = ['tests/_agents_trial/_api', 'tests/_agents_trial/_flow'].map((d) => {
  const dir = path.join(ROOT, d);
  const f = fs.readdirSync(dir, { recursive: true }).map(String).find((x) => x.endsWith('.spec.ts'));
  return `${d}/${f.replace(/\\/g, '/')}`;
});
const DONE = `好了。\n{"測試":${JSON.stringify(T)},"檔案":["pom/lib/x.ts","README.md"],"說明":"測新增帳號"}`;
const JOB = { 工單: '寫測試：系統設定 新流程：新增帳號後可登入', 背景: '需求（使用者描述的業務流程，還沒進規格）：\n新增帳號後可登入' };

function fake(over = {}) {
  const calls = { update: [], ask: [], cards: [], commit: null, runs: 0 };
  const deps = {
    showJob: () => JOB,
    updateJob: (id, f) => calls.update.push(f),
    matchJob,
    ask: async (p, prompt) => { calls.ask.push(prompt); return { text: DONE, ms: 1 }; },
    check: () => ({ ok: true, note: '' }),
    gitChanged: () => ['pom/models/x.json', ...T],
    listAll: () => ({ ok: true, note: '' }),
    aiRun: () => null,
    clearAiRun: () => {},
    mtime: () => 0,
    runTests: () => { calls.runs++; return { passed: 2, failed: [] }; },
    questionCard: (a) => { calls.cards.push(a); return 'QC-9'; },
    commit: (files) => { calls.commit = files; return 'abc1234'; },
    ...over,
  };
  return { deps, calls };
}
const run = async (over) => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-'));
  const { deps, calls } = fake(over);
  const out = await buildWriteTest(deps, { logDir }).invoke({ jobId: 'a'.repeat(32) });
  const steps = fs.readFileSync(path.join(logDir, `${'a'.repeat(32)}.jsonl`), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  return { out, calls, steps };
};

test('派工表：寫測試的標題配到「寫測試」固定流程', () => {
  const m = matchJob({ title: JOB.工單, context: JOB.背景 });
  assert.equal(m.rule, '寫測試');
  assert.equal(m.engine, '固定流程');
});

test('兩版都綠：只 commit 允許的路徑、完成', async () => {
  const { out, calls, steps } = await run();
  assert.equal(out.status, '完成');
  assert.match(out.result, /commit abc1234/);
  assert.deepEqual(calls.commit, T); // pom/lib/x.ts 不存在、README.md 不在允許路徑 → 不推
  assert.equal(calls.update.at(0).status, '處理中');
  assert.equal(calls.update.at(-1).status, '完成');
  assert.deepEqual(steps.map((s) => s.step), ['readJob', 'write', 'check', 'commit', 'close']);
  assert.equal(steps[0].title, JOB.工單);
  assert.match(steps[1].ai, /寫了 2 支/);
});

test('預期結果沒來源：開問題卡（key＝寫測試:<工單>）、等人決定、不跑測試', async () => {
  const { out, calls } = await run({ ask: async () => ({ text: '{"問題":"新帳號登入後要看到哪些選單？","選項":["全部","只有首頁"],"建議":"只有首頁"}' }) });
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /要先問你：新帳號登入後/);
  assert.ok(calls.cards[0].includes(`--key=寫測試:${'a'.repeat(32)}`));
  assert.equal(calls.runs, 0);
  assert.equal(calls.commit, null);
});

// 11-27：上面那支塞了假的 questionCard，正式那份根本不存在也照樣綠。這裡驗正式的 defaultDeps 每個流程會叫到的都在
test('正式 defaultDeps：askHuman 等步驟叫到的函式都存在（不是只有假的有）', () => {
  for (const k of ['showJob', 'updateJob', 'matchJob', 'runTests', 'questionCard', 'ask', 'check', 'gitChanged', 'listAll', 'commit', 'aiRun', 'clearAiRun', 'mtime', 'setRetest']) {
    assert.equal(typeof defaultDeps[k], 'function', `defaultDeps.${k} 不是函式`);
  }
});

test('AI 沒給選項、沒給建議：問題卡照樣補齊 2 個選項＋不回答先怎麼做（不然 question_card 欄位檢查擋掉）', async () => {
  for (const [ans, want] of [
    ['{"問題":"要驗哪個欄位？"}', '我在備註寫答案|這張先不寫'],
    ['{"問題":"要驗哪個欄位？","選項":["帳號"]}', '帳號|我在備註寫答案'],
  ]) {
    const { calls } = await run({ ask: async () => ({ text: ans }) });
    const a = calls.cards[0];
    assert.ok(a.includes(`--options=${want}`), a.join(' '));
    assert.ok(a.includes('--fallback=先不寫這張測試，等你回答'), a.join(' '));
  }
});

test('跑紅：AI 修一次；修完綠就推', async () => {
  let n = 0;
  const { out, calls } = await run({ runTests: () => (++n === 1 ? { passed: 1, failed: ['× 新增帳號'] } : { passed: 2, failed: [] }) });
  assert.equal(out.status, '完成');
  assert.equal(calls.ask.length, 2);
  assert.match(calls.ask[1], /× 新增帳號/);
});

test('修一次還是紅：不推、等人決定', async () => {
  const { out, calls } = await run({ runTests: () => ({ passed: 0, failed: ['× x'] }) });
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /修了 1 次還是沒過/);
  assert.equal(calls.commit, null);
});

test('機械檢查沒過也算沒過；11-26：沒過就不跑測試、修的提示叫 AI 不用自己再跑', async () => {
  const { out, calls } = await run({ check: () => ({ ok: false, note: '寫死網址' }) });
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /機械檢查沒過（還沒跑測試）：寫死網址/);
  assert.equal(calls.runs, 0);
  assert.match(calls.ask[1], /不用自己再跑測試/);
});

test('11-26：第一次機械檢查沒過、修好後才跑測試，綠了推', async () => {
  let n = 0;
  const { out, calls } = await run({ check: () => (++n === 1 ? { ok: false, note: '寫死網址' } : { ok: true, note: '' }) });
  assert.equal(calls.runs, 1);
  assert.equal(out.status, '完成');
});

test('AI 多留試驗檔：不推、修的時候 AI 看得到是哪個檔；開工前就在改的不算', async () => {
  let n = 0;
  const { out, calls } = await run({
    // 第 1 次（readJob 基準）：使用者本機在改的 tests/a.spec.ts；之後 AI 多了 _probe
    gitChanged: () => (++n === 1 ? ['tests/a.spec.ts'] : ['tests/a.spec.ts', ...T, 'tests/_agents_trial/_probe_丙.flow.spec.ts']),
  });
  assert.equal(out.status, '等人決定');
  assert.equal(calls.commit, null);
  assert.match(calls.ask[1], /多改了沒列在「檔案」的檔：tests\/_agents_trial\/_probe_丙\.flow\.spec\.ts/);
  assert.doesNotMatch(calls.ask[1], /tests\/a\.spec\.ts/);
});

test('整個專案有測試列不出來（語法錯）：不推', async () => {
  const { out, calls } = await run({ listAll: () => ({ ok: false, note: 'SyntaxError: _probe_丙.flow.spec.ts' }) });
  assert.equal(out.status, '等人決定');
  assert.equal(calls.commit, null);
  assert.match(out.result, /列不出來.*SyntaxError/);
});

// AI 跑的報告：兩支都在、全綠、開跑時間晚於檔案最後修改
const START = '2026-11-26T03:10:24.961Z';
const aiOk = () => ({ h: { tests: [...T], grep: '', passed: 2, skipped: 0, failed: [] }, report: { stats: { startTime: START, expected: 3, unexpected: 0, skipped: 0 }, suites: [{ file: '_agents_trial/auth.setup.ts' }, ...T.map((t) => ({ file: t.replace(/^tests\//, '') }))] } });
const before = () => Date.parse(START) - 1000;

test('11-26：AI 最後一版跑綠、報告可信 → 沿用、不重跑，直接推', async () => {
  const { out, calls } = await run({ aiRun: aiOk, mtime: before });
  assert.equal(calls.runs, 0);
  assert.equal(out.status, '完成');
  assert.match(out.result, /沿用 AI 最後一次的結果/);
});

test('11-26：AI 報告不可信的各種情況 → 流程自己跑', async () => {
  const { distrustAiRun } = await import('./write_test.mjs');
  const files = [...T, 'pom/lib/x.ts', 'README.md'];
  assert.equal(distrustAiRun(aiOk(), T, files, before), '');
  assert.match(distrustAiRun(null, T, files, before), /沒有/);
  const g = aiOk(); g.h.grep = 'F40'; assert.match(distrustAiRun(g, T, files, before), /一部分/);
  const one = aiOk(); one.h.tests = [T[0]]; assert.match(distrustAiRun(one, T, files, before), /沒跑到/);
  const red = aiOk(); red.h.failed = ['× x']; assert.match(distrustAiRun(red, T, files, before), /沒全綠/);
  const rep = aiOk(); rep.report.stats.unexpected = 1; assert.match(distrustAiRun(rep, T, files, before), /不是全綠/);
  // 跑完又改了 pom/lib（.ts 才算；規格 .md 改了不影響結果）
  assert.match(distrustAiRun(aiOk(), T, files, (f) => (f === 'pom/lib/x.ts' ? Date.parse(START) + 1 : before())), /又改了：pom\/lib\/x\.ts/);
  assert.equal(distrustAiRun(aiOk(), T, files, (f) => (f === 'README.md' ? Date.parse(START) + 1 : before())), '');
});

test('11-26：AI 報告說綠但跑完又改了測試 → 流程自己跑', async () => {
  const { calls } = await run({ aiRun: aiOk, mtime: (f) => (f === T[0] ? Date.parse(START) + 5000 : before()) });
  assert.equal(calls.runs, 1);
});

test('11-26：寫之前清掉舊報告；提示帶 --handoff-out 路徑', async () => {
  let cleared = 0;
  const { calls } = await run({ clearAiRun: () => { cleared++; } });
  assert.equal(cleared, 1);
  assert.match(calls.ask[0], /--handoff-out=state\/flows\/.+_ai_run\.json/);
});

test('strayFiles：只看 tests／pom，扣掉基準和宣告的檔', async () => {
  const { strayFiles } = await import('./write_test.mjs');
  assert.deepEqual(strayFiles(['state-map/a.json', 'tests/x.spec.ts', 'pom/lib/y.ts', 'scripts\\z.mjs', 'tests\\_probe.spec.ts'], ['pom/lib/y.ts'], ['tests/x.spec.ts']), ['tests/_probe.spec.ts']);
});

test('11-26：別的 session 中途改了既有檔（scripts/flow/write_test.mjs）不算 AI 多改；只列這張單的測試＋AI 新增的 spec', async () => {
  let n = 0, listed;
  const { out, calls } = await run({
    // 基準乾淨；之後 tracked 的 write_test.mjs 被改（別人）、AI 多留一支新 spec
    gitChanged: ({ untracked } = {}) => (++n === 1 ? [] : untracked ? [...T, 'tests/_agents_trial/_probe.spec.ts'] : [...T, 'scripts/flow/write_test.mjs', 'tests/_agents_trial/_probe.spec.ts']),
    listAll: (files) => { listed = files; return { ok: true, note: '' }; },
  });
  assert.doesNotMatch(calls.ask[1] || '', /write_test\.mjs/);
  assert.match(calls.ask[1], /多改了沒列在「檔案」的檔：tests\/_agents_trial\/_probe\.spec\.ts/);
  assert.deepEqual(listed, [...T, 'tests/_agents_trial/_probe.spec.ts']);
  assert.equal(out.status, '等人決定');
});

test('11-26：只有別的 session 改既有檔、AI 沒多留：兩版綠就推', async () => {
  let n = 0;
  const { out, calls } = await run({ gitChanged: ({ untracked } = {}) => (++n === 1 ? [] : untracked ? [...T] : [...T, 'scripts/flow/write_test.mjs']) });
  assert.equal(out.status, '完成');
  assert.ok(calls.commit && !calls.commit.includes('scripts/flow/write_test.mjs'));
});

const EDIT_JOB = { 工單: '寫測試：系統設定 改 S02_停用帳號', 背景: `要改的測試：${T[1]}、${T[0]}\n需求：預期應該是停用後登入被擋\n圖：state/write_images/ab12.png、state/write_images/cd34.jpg\n固定流程（寫測試）：AI 照 write-flow-test 寫` };

test('改既有測試：一條流程兩支都給 AI、它自己判斷改哪支；兩支都跑；看圖要 vision', async () => {
  let opts, ran;
  const { out, calls } = await run({
    showJob: () => EDIT_JOB,
    ask: async (p, prompt, o) => { calls_.push(prompt); opts = o; return { text: `{"測試":${JSON.stringify([T[1]])},"檔案":[],"說明":"只改畫面版"}` }; },
    runTests: (tests) => { ran = tests; return { passed: 2, failed: [] }; },
  });
  assert.equal(out.status, '完成');
  assert.match(calls_[0], /自己判斷要改哪一支/);
  assert.ok(calls_[0].includes(`${T[1]}、${T[0]}`));
  assert.match(calls_[0], /附了 2 張圖/);
  assert.match(opts.toolsets, /vision/);
  assert.deepEqual([...ran].sort(), [...T].sort()); // AI 只列一支，流程兩支都跑
});
const calls_ = [];

test('改既有測試：動到別支測試 → 不推', async () => {
  let n = 0;
  const { out, calls } = await run({
    showJob: () => EDIT_JOB,
    ask: async () => ({ text: `{"測試":${JSON.stringify([T[1]])},"檔案":[],"說明":"x"}` }),
    gitChanged: () => (++n === 1 ? [] : [T[1], 'tests/_agents_trial/_flow/別支.flow.spec.ts']),
  });
  assert.equal(out.status, '等人決定');
  assert.equal(calls.commit, null);
  assert.match(out.result, /改既有測試只能改/);
});

test('editOf／imagesOf：只收 tests/ 的 spec、state/write_images/ 的圖', async () => {
  const { editOf, imagesOf } = await import('./write_test.mjs');
  assert.deepEqual(editOf(EDIT_JOB), [T[1], T[0]]);
  assert.deepEqual(editOf({ 背景: '要改的測試：tests/../x.spec.ts、tests/a.spec.ts' }), ['tests/a.spec.ts']);
  assert.deepEqual(imagesOf(EDIT_JOB), ['state/write_images/ab12.png', 'state/write_images/cd34.jpg']);
  assert.deepEqual(imagesOf({ 背景: '圖：../../etc/passwd、state/write_images/x.png' }), ['state/write_images/x.png']);
  assert.deepEqual(editOf(JOB), []);
});

test('AI 沒回約定格式／當掉：等人決定、說原因', async () => {
  const a = await run({ ask: async () => ({ text: '我寫完了' }) });
  assert.match(a.out.result, /沒寫成：AI 最後沒回約定的 JSON/);
  const b = await run({ ask: async () => { throw new Error('逾時'); } });
  assert.match(b.out.result, /沒寫成：AI 沒做完：逾時/);
});

test('push 被拒：等人決定、寫原因', async () => {
  const { out } = await run({ commit: () => { throw new Error('push 被拒：non-fast-forward（已 commit 在本機）'); } });
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /推不上去/);
});

test('AI 自動 push 關著（12-01）：照樣完成，結果寫明已 commit 沒推、要人推', async () => {
  const { out } = await run({ autoPush: () => false });
  assert.equal(out.status, '完成');
  assert.match(out.result, /已 commit 在本機、沒推/);
});

test('QA_GIT=off（12-02 伺服器）：不 commit，照樣完成，結果列出留在工作目錄的檔', async () => {
  const { out, calls } = await run({ gitOff: () => true });
  assert.equal(out.status, '完成');
  assert.equal(calls.commit, null);
  assert.match(out.result, /QA_GIT=off：沒 commit/);
});

test('正式 defaultDeps 有 gitOff（12-02：沒有的話伺服器上會照舊 commit）', () => {
  assert.equal(typeof defaultDeps.gitOff, 'function');
});

test('正式 defaultDeps 有 autoPush（12-01：沒有的話 commit 會照舊推）', () => {
  assert.equal(typeof defaultDeps.autoPush, 'function');
});

test('不是寫測試的工單：不收、不動工單', async () => {
  const { out, calls } = await run({ showJob: () => ({ 工單: '重測資產管理的網段', 背景: '' }) });
  assert.equal(out.status, '不收');
  assert.equal(calls.update.length, 0);
});

test('parseAnswer：取最後一個合格 JSON；路徑要是 tests/ 底下的 spec', () => {
  assert.equal(parseAnswer('{"測試":["a.ts"]}'), null);
  assert.deepEqual(parseAnswer('x {"a":1} 最後 {"測試":["tests\\\\_agents_trial\\\\_api\\\\a.api.spec.ts"],"說明":"s"}').測試, ['tests/_agents_trial/_api/a.api.spec.ts']);
  assert.equal(parseAnswer('{"問題":"q"}').問題, 'q');
  assert.equal(parseAnswer('沒有'), null);
});

test('prompt：讀 skill、不准 commit、帶問題卡 key；COMMIT_OK 不收舊版測試', () => {
  const p = promptFor({ jobId: 'b'.repeat(32), job: JOB, module: '系統設定' });
  assert.match(p, /skill（write-flow-test）/);
  assert.match(p, /不要 commit/);
  assert.match(p, new RegExp(`寫測試:${'b'.repeat(32)}`));
  assert.ok(!COMMIT_OK.test('tests/舊版/a.spec.ts'));
  assert.ok(COMMIT_OK.test('pom/lib/a.ts'));
});

test('補重現測試：派工配到、提示換成 skill 第 6 節、綠了寫 Notion 重測方式', async () => {
  const bug = 'c'.repeat(32);
  const job = { 工單: '補重現測試：資產管理 › IP配發許可 按鈕沒反應', 背景: `缺陷：${bug}\n固定流程（補重現測試）` };
  assert.equal(matchJob({ title: job.工單, context: job.背景 }).rule, '補重現測試');
  const retest = [];
  const { out, calls } = await run({ showJob: () => job, setRetest: (id, t) => retest.push([id, t]) });
  assert.equal(out.status, '完成');
  assert.match(calls.ask[0], /skill（write-flow-test）第 6 節/);
  assert.match(calls.ask[0], new RegExp(`--id=${bug}`));
  assert.deepEqual(retest, [[bug, T[0]]]);
  assert.equal(calls.update[0].owner, '缺陷員');
});

test('補重現測試：寫 Notion 失敗 → 等人決定、說測試已推', async () => {
  const job = { 工單: '補重現測試：— › — 背景顏色變黑', 背景: `缺陷：${'d'.repeat(32)}` };
  const { out } = await run({ showJob: () => job, setRetest: () => { throw new Error('Notion 掛了'); } });
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /測試已 commit.*Notion 掛了/);
});
