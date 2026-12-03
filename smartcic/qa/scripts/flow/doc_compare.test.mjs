// doc_compare.mjs（固定流程：比對文件，11-24 改全 AI 判斷、一張單一頁）的驗證：node --test scripts/flow/doc_compare.test.mjs
// 依賴全換假的：不碰 Notion、不開瀏覽器、不跑腳本、不叫 AI。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildDocCompare, judgePages, parseVerdict, aiPrompt, extractDraft, routeVerdict, probeQuestions, PROBE_MAX_Q, AI_MAX, defaultDeps } from './doc_compare.mjs';
import { matchJob } from '../dispatch_table.mjs';

const PAGE = '/assetsmanager/#/assetsManager/userIpAllotment/apply';
const ONE = { 工單: '比對文件：資產管理 › IP配發申請', 背景: `只比對文件、不改文件；只比這一頁：\n資產管理 › IP配發申請（${PAGE}）` };
const SAID = { 文件要改: '{"結論":"文件要改","差異":[{"文件":"匯出 Excel（文件圖28）","畫面":"按鈕只寫「匯出」（畫面圖00）","建議":"改成「匯出」"}],"理由":"按鈕改名"}' };

const DRAFT = ['<<<草稿', '# IP配發申請', '<!-- 依據：比對文件，畫面圖00 -->', '按「匯出」匯出清單。', '![清單](畫面圖00)', '〔待確認：匯入的範本格式〕', '草稿>>>'].join('\n');

function fake(job, over = {}) {
  const calls = { update: [], drafts: [], report: '', ask: [] };
  const deps = {
    showJob: () => job,
    updateJob: (id, f) => calls.update.push(f),
    matchJob,
    findDoc: async (page) => ({ mod: '資產管理', name: 'IP配發申請', page, rel: '資產管理/IP資產使用者功能/IP配發申請.md', src: 'C:/docs/IP配發申請.md' }),
    shots: (page) => { calls.shotPage = page; return [{ file: 'C:/s/00_頁面.png', what: '頁面' }, { file: 'C:/s/01_新增.png', what: '新增' }]; },
    docImages: (src) => { calls.docSrc = src; return { text: '按 [文件圖28（在文件圖示表）] 匯出 Excel', images: [{ label: '文件圖01', file: 'C:/d/文件圖01.png', heading: '主要功能說明' }, { label: '文件圖示表', file: 'C:/d/文件圖示表.png', heading: '按鈕圖示' }], dropped: [] }; },
    askImages: async (profile, prompt, images) => { calls.ask.push({ profile, prompt, images }); return { text: SAID.文件要改 }; },
    writeReport: (f, t) => { calls.report = t; calls.reportFile = f; },
    saveImage: (src, dest) => { (calls.saved ||= []).push([src, path.basename(dest)]); },
    openDraftJob: (o) => { calls.drafts.push(o); return 'd'.repeat(32); },
    readDoc: () => '# IP配發申請\n按「網段新增 IP」',
    askText: async (profile, prompt) => { calls.draftAsk = (calls.draftAsk || 0) + 1; calls.draftPrompt = prompt; return { text: DRAFT }; },
    saveText: (f, t) => { if (/_原文\.md$/.test(f)) { calls.origFile = f; return; } if (/_預覽\.md$/.test(f)) { calls.previewFile = f; return; } if (/publish\.json$/.test(f)) { calls.publish = JSON.parse(t); return; } calls.draftFile = f; calls.draftText = t; },
    openCard: (args) => { calls.card = args; return 'QC-9'; },
    fetchImage: async (u, dest) => { (calls.fetched ||= []).push([u, path.basename(dest)]); },
    report: () => {},
    probe: (page, q) => { (calls.probes ||= []).push(q); return { 結果: '查不到', 答: '截圖看不到', 圖: [], aiCalls: 0 }; },
    ...over,
  };
  return { deps, calls };
}
const run = async (job, over) => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docflow-'));
  const { deps, calls } = fake(job, over);
  const out = await buildDocCompare(deps, { logDir }).invoke({ jobId: 'a'.repeat(32) });
  return { out, calls, logDir };
};

test('一頁：判斷 AI 只問一次、圖是文件圖＋畫面圖；判文件要改 → 流程裡寫草稿、開問題卡', async () => {
  const { out, calls } = await run(ONE);
  assert.equal(calls.shotPage, PAGE);
  assert.equal(calls.docSrc, 'C:/docs/IP配發申請.md');
  assert.equal(calls.ask.length, 1);
  assert.equal(calls.ask[0].profile, 'qa');
  assert.deepEqual(calls.ask[0].images, ['C:/d/文件圖01.png', 'C:/d/文件圖示表.png', 'C:/s/00_頁面.png', 'C:/s/01_新增.png']);
  assert.match(calls.ask[0].prompt, /畫面圖01：現在的新增/);
  assert.match(out.result, /AI 結論：文件要改（1 處）/);
  assert.match(calls.report, /\| 匯出 Excel（文件圖28） \| 按鈕只寫「匯出」（畫面圖00） \| 改成「匯出」 \|/);
  // 寫草稿在流程裡（11-24 使用者）：再問 AI 一次（只送文字）、存 docs-capture、開問題卡等人核對；不另開草稿工單
  assert.equal(calls.draftAsk, 1);
  assert.match(calls.draftPrompt, /1\. 文件：匯出 Excel（文件圖28）/);
  assert.match(calls.draftFile.replace(/\\/g, '/'), /員工\/文件員\/docs-capture\/資產管理\/IP資產使用者功能\/IP配發申請\/IP配發申請_比對草稿_\d{4}-\d{2}-\d{2}_aaaaaa\.md$/); // 帶工單後 6 碼（P11）
  assert.match(calls.draftText, /!\[清單\]\(比對_\d{4}-\d{2}-\d{2}_aaaaaa_畫面圖00\.png\)/); // 畫面圖00 換成草稿資料夾裡的檔（原檔名，發佈腳本照字面找）
  assert.ok(calls.saved.some(([src, f]) => src === 'C:/s/00_頁面.png' && /^比對_.*_畫面圖00\.png$/.test(f)));
  assert.ok(calls.card.includes('--who=使用者') && calls.card.some((a) => /草稿可以發佈嗎/.test(a)));
  assert.equal(calls.drafts.length, 0);
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /草稿已寫好：.*；等你核對：問題 QC-9/);
  assert.match(out.result, /AI 2 次/);
  assert.match(calls.update.at(-1).progress, /等問題 QC-9/);
  // 發佈資料：問題卡答「可以發佈」時 doc_publish.mjs 照這份發佈（文件中心路徑＝文件相對路徑去 .md）
  assert.equal(calls.publish.page, '資產管理/IP資產使用者功能/IP配發申請');
  assert.equal(calls.publish.draft, calls.draftFile);
  // 新圖用原檔名（發佈腳本照字面找檔）；另存本機預覽版
  assert.ok(calls.saved.some(([, f]) => f === '比對_' + new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) + '_aaaaaa_畫面圖00.png'));
  assert.equal(calls.update.at(0).status, '處理中');
});

test('沒寫頁、或寫了好幾頁：退回不跑，不拍畫面、不叫 AI（11-24 使用者：一張單只比一頁）', async () => {
  for (const 背景 of ['只比對文件、不改文件；整個資產管理', `只比這幾頁：\n${PAGE}\n/assetsmanager/#/assetsManager/DataCenter`]) {
    const { out, calls } = await run({ 工單: '比對文件：資產管理', 背景 });
    assert.equal(out.status, '失敗');
    assert.match(out.result, /一張單只比一頁/);
    assert.equal(calls.shotPage, undefined);
    assert.equal(calls.ask.length, 0);
  }
});

test('對得上：完成、不開草稿單', async () => {
  const { out, calls } = await run(ONE, { askImages: async () => ({ text: '{"結論":"對得上","差異":[],"理由":"都一樣"}' }) });
  assert.equal(out.status, '完成');
  assert.match(out.result, /AI 結論：對得上——都一樣/);
  assert.equal(calls.drafts.length, 0);
});

test('要上 .89 看：等人決定、不開草稿', async () => {
  const { out, calls } = await run(ONE, { askImages: async () => ({ text: '{"結論":"要上.89看","差異":[{"文件":"重新申請","畫面":"截圖沒拍到已退回分頁","建議":"人點已退回看"}],"理由":"要切分頁"}' }) });
  assert.equal(out.status, '等人決定');
  assert.equal(calls.drafts.length, 0);
});

test('AI 沒照格式回：再問一次（最多 2 次），還是不行 → 等人決定、報告註明', async () => {
  const { out, calls } = await run(ONE, { askImages: async (...a) => { calls_.push(a); return { text: '亂回' }; } });
  assert.equal(calls_.length, 2);
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /沒判斷到（AI 沒照格式回）/);
  assert.match(calls.report, /AI 結論：沒判斷到/);
});
const calls_ = [];

test('這頁沒有操作說明：完成、不拍畫面', async () => {
  const { out, calls } = await run(ONE, { findDoc: async () => undefined });
  assert.equal(out.status, '完成');
  assert.match(out.result, /沒有對應的操作說明/);
  assert.equal(calls.shotPage, undefined);
});

// 12-03（契約_清理舊做法與改名 第 1 步）：文件一律從 .89 抓，抓不到就失敗、寫原因，不讀本機副本
const realFind = (docCenter, docOut) => ({ findDoc: defaultDeps.findDoc, docCenter, docOut });
const TREE = { children: [{ type: 'dir', filename: '資產管理', children: [{ type: 'dir', filename: 'IP資產使用者功能', children: [{ type: 'file', id: 77, filename: 'IP配發申請.md' }] }] }] };

test('抓不到 .89 文件中心：工單失敗、結果寫原因、不拍畫面、不讀任何文件', async () => {
  let read = 0;
  const { out, calls } = await run(ONE, { ...realFind(async () => { throw new Error('文件樹回 401（登入狀態可能過期）'); }), readDoc: () => { read++; return ''; } });
  assert.equal(out.status, '失敗');
  assert.match(out.result, /找操作說明失敗：抓不到 \.89 文件中心：文件樹回 401/);
  assert.equal(calls.shotPage, undefined);
  assert.equal(calls.docSrc, undefined);
  assert.equal(read, 0);
});

test('.89 樹有這頁、單頁抓不到：工單失敗、寫哪份文件抓不到', async () => {
  let closed = 0;
  const center = async () => ({ tree: TREE, fetchDoc: async () => { throw new Error('文件 77 回 500'); }, close: async () => { closed++; } });
  const { out, calls } = await run(ONE, realFind(center));
  assert.equal(out.status, '失敗');
  assert.match(out.result, /抓不到 \.89 文件「資產管理\/IP資產使用者功能\/IP配發申請\.md」：文件 77 回 500/);
  assert.equal(calls.docSrc, undefined);
  assert.equal(closed, 1);
});

test('.89 抓到：存在流程指定的資料夾、文件圖用抓下來那份', async () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-'));
  const center = async () => ({ tree: TREE, fetchDoc: async (id) => (id === 77 ? '# IP配發申請（.89 最新）' : ''), close: async () => {} });
  const { calls } = await run(ONE, realFind(center, outDir));
  const saved = path.join(outDir, '資產管理', 'IP資產使用者功能', 'IP配發申請.md');
  assert.equal(calls.docSrc, saved);
  assert.equal(fs.readFileSync(saved, 'utf8'), '# IP配發申請（.89 最新）');
  assert.ok(!/文件中心_Markdown文件/.test(calls.docSrc));
  fs.rmSync(outDir, { recursive: true, force: true });
});

test('.89 樹沒有這頁的文件：完成、沒東西可比', async () => {
  const center = async () => ({ tree: { children: [] }, fetchDoc: async () => '', close: async () => {} });
  const { out } = await run(ONE, realFind(center));
  assert.equal(out.status, '完成');
  assert.match(out.result, /\.89 文件中心找不到這頁的文件/);
});

test('拍畫面失敗：工單失敗、不叫 AI', async () => {
  const { out, calls } = await run(ONE, { shots: () => { throw new Error('登入狀態過期'); } });
  assert.equal(out.status, '失敗');
  assert.match(out.result, /拍畫面失敗：登入狀態過期/);
  assert.equal(calls.ask.length, 0);
});

test('問題卡開不了：草稿照樣存、等人決定、結果寫原因', async () => {
  const { out, calls } = await run(ONE, { openCard: () => { throw new Error('Notion 500'); } });
  assert.ok(calls.draftFile);
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /草稿已寫好：.*問題開不了：Notion 500/);
});

test('AI 草稿沒照格式回：再問一次，還是不行 → 不存檔、不開卡、結果請人寫', async () => {
  let n = 0;
  const { out, calls } = await run(ONE, { askText: async () => { n++; return { text: '好的我來寫' }; } });
  assert.equal(n, 2);
  assert.equal(calls.draftFile, undefined);
  assert.equal(calls.card, undefined);
  assert.match(out.result, /草稿沒寫出來（AI 沒照格式回草稿）/);
  assert.match(out.result, /AI 3 次/);
});

test('對得上、要上 .89 看：不寫草稿', async () => {
  for (const t of ['{"結論":"對得上","差異":[],"理由":"x"}', '{"結論":"要上.89看","差異":[],"理由":"x"}']) {
    const { calls } = await run(ONE, { askImages: async () => ({ text: t }) });
    assert.equal(calls.draftAsk, undefined);
  }
});

test('extractDraft：要有起訖標記、內容太短不算', () => {
  assert.match(extractDraft(DRAFT), /^# IP配發申請/);
  assert.equal(extractDraft('<<<草稿\n短\n草稿>>>'), '');
  assert.equal(extractDraft('沒有標記'), '');
});

test('不是比對文件的工單：不收、不動工單', async () => {
  const { out, calls } = await run({ 工單: '重測資產管理的網段', 背景: '' });
  assert.equal(out.status, '不收');
  assert.equal(calls.update.length, 0);
});

test('每步寫 jsonl（辦公室列步驟用）', async () => {
  const { logDir } = await run(ONE);
  const steps = fs.readFileSync(path.join(logDir, `${'a'.repeat(32)}.jsonl`), 'utf8').trim().split('\n').map((l) => JSON.parse(l).step);
  assert.deepEqual(steps, ['readJob', 'findDoc', 'shots', 'docImages', 'aiJudge', 'writeReport', 'writeDraft', 'close']);
});

test('parseVerdict：只收三種結論', () => {
  assert.deepEqual(parseVerdict('好的\n{"結論":"要上.89看","差異":[],"理由":"沒資料"}'), { 結論: '要上.89看', 差異: [], 理由: '沒資料' });
  assert.equal(parseVerdict('{"結論":"不知道"}'), null);
  assert.equal(parseVerdict('沒有 JSON'), null);
});

test('aiPrompt：文件文字有長度上限、每張圖都有標籤', () => {
  const p = aiPrompt({ module: 'M', name: 'N', page: '/m/#/n' }, 'x'.repeat(20000), [{ label: '文件圖01', heading: 'H' }], [{ what: '頁面' }]);
  assert.ok(p.length < 14000);
  assert.match(p, /文件圖01：文件「H」/);
  assert.match(p, /畫面圖00：現在的頁面/);
});

// judgePages 是「已更版」流程（update_doc.mjs）在用
test('judgePages：verify 找到的不算錯、勾選框 ✗ 算要改；舊的、圖表選單的字不算', () => {
  const rows = [
    { name: 'A', page: '/a', missing: ['新字', '舊字', '放大到該範圍'], newMissing: ['新字'], oldMissing: ['舊字', '放大到該範圍'], unmentioned: [] },
    { name: 'B', page: '/b', missing: ['舊字'], newMissing: [], oldMissing: ['舊字'], unmentioned: [] },
    { name: 'C', page: '/c', missing: ['匯出'], unmentioned: [] },
  ];
  const p = judgePages(rows, [{ page: '/c', still: [], found: ['匯出'] }], [{ page: '/b', 判斷: '✗ 文件寫勾選' }]);
  assert.deepEqual(p.map((x) => x.fix), [true, true, false]);
  assert.deepEqual(p[0].newStill, ['新字']);
  assert.deepEqual(p[0].chart, ['放大到該範圍']);
});

test('jsonl 的 aiJudge 記 AI 結論（辦公室「AI 判斷」頁讀）', async () => {
  const { logDir } = await run(ONE);
  const ai = fs.readFileSync(path.join(logDir, `${'a'.repeat(32)}.jsonl`), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).find((x) => x.step === 'aiJudge');
  assert.equal(ai.ai, '文件要改 1 處');
  assert.equal(ai.aiCalls, 1);
});

test('每處差異附截圖：AI 指到的文件圖、畫面圖存到報告旁，小圖改附圖示表；工單結果附截圖資料夾（11-24 使用者）', async () => {
  const { calls, out } = await run(ONE);
  // SAID：文件「匯出 Excel（文件圖28）」→ 28 沒有單獨的檔（在圖示表）；畫面「畫面圖00」
  assert.deepEqual(calls.saved.slice(0, 2), [['C:/d/文件圖示表.png', '文件圖示表.png'], ['C:/s/00_頁面.png', '畫面圖00.png']]); // 第 3 張起是草稿資料夾的
  assert.match(calls.report, /## 截圖（每處差異/);
  assert.match(calls.report, /!\[畫面圖00\]\(.*_%E5%9C%96\/%E7%95%AB%E9%9D%A2%E5%9C%9600\.png\)/);
  assert.match(out.result, /；截圖 .*_圖；/);
});

test('預覽版：文件中心的圖下載到預覽資料夾、連結換本機；草稿本身保留原連結（發佈要這樣）', async () => {
  const D = ['<<<草稿', '# IP配發申請', '舊圖 ![a](/esmanageapi/media/markdown/資產管理/img/X1.png)', '新圖 ![b](畫面圖00)', '再一次 ![a](/esmanageapi/media/markdown/資產管理/img/X1.png)', '草稿>>>'].join('\n');
  const texts = {};
  const { calls } = await run(ONE, { askText: async () => ({ text: D }), saveText: (f, t) => { texts[path.basename(f)] = t; } });
  assert.deepEqual(calls.fetched, [['/esmanageapi/media/markdown/資產管理/img/X1.png', 'X1.png']]);
  const draft = Object.entries(texts).find(([k]) => k.includes('比對草稿'))[1];
  const pv = Object.entries(texts).find(([k]) => k.endsWith('_預覽.md'))[1];
  assert.match(draft, /\]\(\/esmanageapi\/media\/markdown\/資產管理\/img\/X1\.png\)/);
  assert.match(draft, /\]\(比對_\d{4}-\d{2}-\d{2}_aaaaaa_畫面圖00\.png\)/);
  assert.equal(pv.match(/\]\(X1\.png\)/g).length, 2);
  assert.doesNotMatch(pv, /esmanageapi/);
});

test('同頁同天兩張比對文件單：草稿、圖、預覽、原文都帶工單後 6 碼，不互蓋（P11）', async () => {
  const files = [];
  const one = async (jobId) => {
    const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docflow-'));
    const { deps } = fake(ONE, { saveText: (f) => files.push([jobId, f.replace(/\\/g, '/')]), saveImage: (src, dest) => files.push([jobId, dest.replace(/\\/g, '/')]) });
    await buildDocCompare(deps, { logDir }).invoke({ jobId });
  };
  await one('1'.repeat(26) + 'aaaaaa');
  await one('2'.repeat(26) + 'bbbbbb');
  const draftFiles = files.filter(([, f]) => /docs-capture/.test(f) && !/publish\.json$/.test(f));
  const of = (j) => new Set(draftFiles.filter(([k]) => k.endsWith(j)).map(([, f]) => f));
  const a = of('aaaaaa'), b = of('bbbbbb');
  assert.ok(a.size >= 4 && b.size >= 4);
  for (const f of a) assert.ok(!b.has(f), `兩張單寫到同一個檔：${f}`);
  assert.ok([...a].some((f) => /_比對草稿_\d{4}-\d{2}-\d{2}_aaaaaa\.md$/.test(f)));
  assert.ok([...b].some((f) => /比對預覽_\d{4}-\d{2}-\d{2}_bbbbbb\/IP配發申請_原文\.md$/.test(f)));
});

test('草稿有〔待確認〕：AI 上 .89 查，查到的請 AI 改草稿一次、查證圖存進草稿資料夾；結果寫查到幾處（11-25 使用者）', async () => {
  const FIXED = ['<<<草稿', '# IP配發申請', '按「匯出」匯出清單。', '<!-- 依據：上 .89 查證 -->', '匯入要用 xlsx 範本。', '![匯入](查證圖00)', '草稿>>>'].join('\n');
  let n = 0;
  const { out, calls } = await run(ONE, {
    probe: (page, q) => { (pc.probes ||= []).push([page, q]); return { 結果: '答到', 答: '匯入要用 xlsx 範本', 圖: [{ file: 'C:/p/01.png', what: '匯入視窗' }], aiCalls: 2 }; },
    askText: async (profile, prompt) => { n++; if (n === 2) { pc.resolvePrompt = prompt; return { text: FIXED }; } return { text: DRAFT }; },
  });
  assert.deepEqual(pc.probes, [[PAGE, '匯入的範本格式']]);
  assert.match(pc.resolvePrompt, /〔待確認：匯入的範本格式〕→ 答：匯入要用 xlsx 範本/);
  assert.match(pc.resolvePrompt, /查證圖00：匯入視窗/);
  assert.match(calls.draftText, /匯入要用 xlsx 範本/);
  assert.doesNotMatch(calls.draftText, /待確認/);
  assert.match(calls.draftText, /\]\(比對_\d{4}-\d{2}-\d{2}_aaaaaa_查證圖00\.png\)/);
  assert.ok(calls.saved.some(([src, f]) => src === 'C:/p/01.png' && /查證圖00\.png$/.test(f)));
  assert.match(out.result, /〔待確認〕1 處：AI 上 \.89 查到 1 處、剩 0 處要人看/);
  assert.match(out.result, /AI 5 次/); // 判斷 1＋草稿 1＋查證 2＋改草稿 1
});
const pc = {};

// ── 契約戊（11-27 C1／C3）：要上.89看 有下一步 ──
const LOOK = (items, why = '截圖沒拍到') => JSON.stringify({ 結論: '要上.89看', 差異: items, 理由: why });
const ITEM = (n) => ({ 文件: `複製視窗${n}`, 畫面: '截圖沒有', 建議: `點列上複製看視窗${n}` });

test('要上.89看 → 每一項都跑 probe（假 deps）→ 查到的併進報告、再判一次（契約戊 C1）', async () => {
  const asks = [], probes = [];
  const { out, calls } = await run(ONE, {
    askImages: async (profile, prompt, images) => { asks.push({ prompt, images }); return { text: asks.length === 1 ? LOOK([ITEM(1), ITEM(2)]) : '{"結論":"對得上","差異":[],"理由":"查過都一樣"}' }; },
    probe: (page, q, dir, log, o) => { probes.push({ page, q, o }); return { 結果: '答到', 答: `看到了${probes.length}`, 圖: [{ file: `C:/p/${probes.length}.png`, what: 'x' }], aiCalls: 2 }; },
  });
  assert.equal(probes.length, 2);
  assert.ok(probes.every((p) => p.page === PAGE));
  assert.match(probes[0].q, /複製視窗1/);
  assert.match(probes[1].q, /點列上複製看視窗2/);
  assert.ok(probes[0].o?.steps >= 1 && probes[0].o.steps <= 5);
  assert.equal(asks.length, 2); // 判斷 1＋再判 1
  assert.match(asks[1].prompt, /上 \.89 查證結果/);
  assert.match(asks[1].prompt, /答：看到了1/);
  assert.ok(asks[1].images.includes('C:/p/1.png'));
  assert.match(calls.report, /## 上 \.89 查證（2 項）/);
  assert.match(calls.report, /看到了2/);
  assert.equal(out.status, '完成');
  assert.match(out.result, /上 \.89 查了 2 項：查到 2 項/);
  assert.match(out.result, /AI 6 次/); // 判斷 1＋probe 2×2＋再判 1
});

test('probe 也查不完 → 等人決定，結果列出剩下要人看的每一項（契約戊 C1）', async () => {
  let n = 0;
  const { out } = await run(ONE, {
    askImages: async () => { n++; return { text: n === 1 ? LOOK([ITEM(1), ITEM(2)]) : LOOK([ITEM(2)], '視窗2要真的送出才看得到') }; },
    probe: (page, q) => (/視窗1/.test(q) ? { 結果: '答到', 答: '一樣', 圖: [], aiCalls: 1 } : { 結果: '查不到', 答: '要送出才看得到', 圖: [], aiCalls: 1 }),
  });
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /還要人看的 1 項/);
  assert.match(out.result, /複製視窗2/);
  assert.match(out.result, /點列上複製看視窗2/);
  assert.match(out.result, /查到 1 項、查不到 1 項/);
});

test('再判沒照格式回 → 等人決定，剩下要人看的＝probe 查不到的那幾項', async () => {
  let n = 0;
  const { out } = await run(ONE, {
    askImages: async () => { n++; return { text: n === 1 ? LOOK([ITEM(1), ITEM(2)]) : '亂回' }; },
    probe: (page, q) => (/視窗1/.test(q) ? { 結果: '答到', 答: '一樣', 圖: [], aiCalls: 1 } : { 結果: '查不到', 答: '看不到', 圖: [], aiCalls: 1 }),
  });
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /還要人看的 1 項/);
  const tailPart = out.result.split('還要人看的')[1];
  assert.match(tailPart, /複製視窗2/);
  assert.doesNotMatch(tailPart, /複製視窗1/);
});

test('要上.89看但差異是空的 → 重問；兩次都空 → 等人決定並寫明 AI 沒列出項目、不跑 probe（契約戊 C3）', async () => {
  const asks = [], probes = [];
  const { out } = await run(ONE, {
    askImages: async (p, prompt) => { asks.push(prompt); return { text: LOOK([]) }; },
    probe: (...a) => { probes.push(a); return { 結果: '查不到', 答: '', 圖: [], aiCalls: 0 }; },
  });
  assert.equal(asks.length, 2);
  assert.match(asks[1], /差異是空的/);
  assert.equal(probes.length, 0);
  assert.equal(out.status, '等人決定');
  assert.match(out.result, /AI 沒列出要看哪幾項/);
});

test('要上.89看差異空 → 重問第二次有列項目 → 照常跑 probe', async () => {
  let n = 0; const probes = [];
  await run(ONE, {
    askImages: async () => { n++; return { text: n === 1 ? LOOK([]) : n === 2 ? LOOK([ITEM(1)]) : '{"結論":"對得上","差異":[],"理由":"ok"}' }; },
    probe: (page, q) => { probes.push(q); return { 結果: '答到', 答: 'ok', 圖: [], aiCalls: 1 }; },
  });
  assert.equal(probes.length, 1);
});

test('AI 呼叫總數＝判斷＋probe＋再判，有上限；超過就停並寫明（契約戊）', async () => {
  const items = Array.from({ length: 7 }, (_, i) => ITEM(i + 1));
  const probes = [];
  let n = 0;
  const { out } = await run(ONE, {
    askImages: async () => { n++; return { text: n === 1 ? LOOK(items) : LOOK(items.slice(0, 1), '還是看不到') }; },
    probe: (page, q, dir, log, o) => { probes.push(o.steps); return { 結果: '查不到', 答: '看不到', 圖: [], aiCalls: o.steps * 2 }; },
  });
  assert.ok(probes.length >= 1 && probes.length <= PROBE_MAX_Q);
  assert.ok(probes.every((s) => s >= 1));
  const total = Number(out.result.match(/AI (\d+) 次/)[1]);
  assert.ok(total <= AI_MAX, `AI ${total} 次超過上限 ${AI_MAX}`);
  assert.equal(total, 1 + probes.reduce((a, s) => a + s * 2, 0) + 1);
  assert.match(out.result, new RegExp(`AI 次數到上限（${AI_MAX} 次）`));
  assert.equal(out.status, '等人決定');
});

test('題數上限：要看的超過 PROBE_MAX_Q 項，只查前幾項、其餘寫明沒查', async () => {
  const items = Array.from({ length: PROBE_MAX_Q + 2 }, (_, i) => ITEM(i + 1));
  const probes = [];
  let n = 0;
  const { out, calls } = await run(ONE, {
    askImages: async () => { n++; return { text: n === 1 ? LOOK(items) : LOOK(items.slice(PROBE_MAX_Q)) }; },
    probe: (page, q) => { probes.push(q); return { 結果: '答到', 答: 'ok', 圖: [], aiCalls: 1 }; },
  });
  assert.equal(probes.length, PROBE_MAX_Q);
  assert.match(calls.report, /超過題數上限/);
  assert.match(out.result, /還要人看的 2 項/);
});

test('routeVerdict／probeQuestions：分流純函式', () => {
  assert.equal(routeVerdict(null).route, 'retry');
  assert.equal(routeVerdict({ 結論: '要上.89看', 差異: [], 理由: '' }).route, 'retry');
  assert.equal(routeVerdict({ 結論: '文件要改', 差異: [ITEM(1)], 理由: '' }).route, 'draft');
  assert.equal(routeVerdict({ 結論: '對得上', 差異: [], 理由: '' }).route, 'done');
  const r = routeVerdict({ 結論: '要上.89看', 差異: [ITEM(1), ITEM(2)], 理由: '' });
  assert.equal(r.route, 'probe');
  assert.equal(r.questions.length, 2);
  assert.match(r.questions[0].q, /文件寫：複製視窗1/);
  const qs = probeQuestions({ 差異: Array.from({ length: 9 }, (_, i) => ITEM(i)) });
  assert.equal(qs.length, PROBE_MAX_Q);
});
