// AI 分析一條失敗（analyze_fail.mjs）＋失敗清單（fail_items.mjs）單元測試：deps 全換假的（不碰 Notion、不叫 Hermes）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { analyze } from './analyze_fail.mjs';
import { aiKey, classify, reasonOf, render, shortName, traceOf } from './fail_items.mjs';

const JOB = 'e'.repeat(32);
const BUG = 'c'.repeat(32);
const L1 = 'F06 IP回收：畫面申請 → 畫面核可（_agents_trial/_flow/資產管理/F06_IP回收.flow.spec.ts:11）';
const L2 = 'F40 查詢與報表 → 報表排程管理：新增 3 筆 → 刪除（_agents_trial/_flow/資產管理/F40_報表排程批量刪除.flow.spec.ts:23）';
const S1 = 'TimeoutError: page.waitForResponse: Timeout <數>ms exceeded while waiting for event "response"';
const S2 = 'Error: 刪除後要有成功訊息 expect(received).toContain(expected) // indexOf Expected substring: "成功" Received string: ""';
const OK = (動作 = '建單') => JSON.stringify({ 失敗: 1, 動作, 標題: '資產管理_報表排程管理_批量刪除後無成功訊息', 類型: '功能邏輯', 前後端: '前端', 說明: 'x' });

test('白話原因：測試自己寫的說明優先；逾時講白話（11-26 資產 43 條的真失敗訊息）', () => {
  assert.equal(shortName(L1), 'F06 IP回收');
  assert.equal(shortName('【系統自測M1】資產管理 › 網段管理 種子網段的位置（tests/x.spec.ts:4）'), '資產管理 › 網段管理 種子網段的位置');
  assert.equal(reasonOf(S1), '等 API 回應逾時');
  assert.equal(reasonOf(S2), '刪除後要有成功訊息');
  assert.equal(reasonOf('Error: 網段管理列表找不到 198.51.100.64 expect(received).toBe(expected) // Object.is equality Expected: true Received: false'), '網段管理列表找不到 198.51.100.64');
  assert.equal(reasonOf('TimeoutError: locator.click: Timeout <數>ms exceeded.'), '等畫面元素逾時（click）');
  assert.equal(reasonOf(''), '（沒抓到失敗訊息）');
});

test('render：新失敗、已知、環境分開；第一行是結論；AI 分析過的接在那條後面、全分析過工單完成', () => {
  const run = { failed: [L1, L2, '登入並保存登入狀態（_agents_trial/auth.setup.ts:16）'], failedSig: [S1, S2, 'x'], passed: 47, report: 'r.json' };
  const known = { [`F06 IP回收：畫面申請 → 畫面核可｜F06_IP回收.flow.spec.ts`]: { id: BUG, title: '回收沒清空', sig: S1 } };
  const items = classify(run, known);
  assert.deepEqual(items.map((x) => x.kind), ['known', 'new', 'login']);
  const s = { run, items, verified: { [BUG]: '「回收沒清空」還在' } };
  const a = render(s);
  assert.equal(a.status, '等人決定');
  assert.equal(a.result.split('\n')[0], '⚠ 1 條新失敗要看（通過 47、失敗 3，其中已知缺陷 1、環境／沒跑起來 1）');
  assert.match(a.result, /新失敗\n1\. F40 查詢與報表 → 報表排程管理：刪除後要有成功訊息/);
  assert.match(a.result, /已知缺陷（這次也失敗）\n・F06 IP回收：「回收沒清空」還在/);
  assert.match(a.result, /・環境：登入步驟失敗：登入並保存登入狀態/);
  // 辦公室把「失敗 N」全部加總：AI 的一句話不能帶「失敗 1：」
  const b = render(s, { [aiKey(L2, S2)]: { note: '失敗 1：新缺陷，已建「資產管理_報表排程管理_x」' } });
  assert.match(b.result, /   → AI：新缺陷，已建/);
  assert.equal((b.result.match(/失敗 \d+/g) || []).length, 1);
  assert.match(b.result.split('\n')[0], /^✓ 新失敗都分析過了/);
  assert.equal(b.status, '等人決定', '登入失敗還是要人看');
  const c = render({ run: { failed: [L2], failedSig: [S2], passed: 3 }, items: classify({ failed: [L2], failedSig: [S2] }, {}) }, { [aiKey(L2, S2)]: { note: '環境問題，不建單（x）' } });
  assert.equal(c.status, '完成');
});

test('traceOf：只找那一條自己的 trace.zip（同名的照順序配）', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-tr-'));
  const spec = (title, line, zip) => ({ title, line, file: '_agents_trial/_flow/資產管理/F06_IP回收.flow.spec.ts', tests: [{ results: [{ status: 'failed', attachments: [{ name: 'trace', path: zip }] }] }] });
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ suites: [{ specs: [spec('F06 IP回收：畫面申請 → 畫面核可', 11, 'a/trace.zip'), spec('F06 IP回收：畫面申請 → 畫面核可', 11, 'b/trace.zip')] }] }));
  const run = { failed: [L1, L1], failedSig: ['x', 'y'], trace: dir };
  assert.equal(traceOf(run, 1), path.resolve(dir, 'a/trace.zip'));
  assert.equal(traceOf(run, 2), path.resolve(dir, 'b/trace.zip'));
});

function fakes({ state, answers = [OK()], known = {}, ai = {} } = {}) {
  const calls = { ask: [], apply: [], verify: [], update: [], saved: [], prep: [] };
  const store = { ...ai };
  const d = {
    loadState: async () => state,
    loadKnown: () => known,
    loadAI: () => ({ ...store }),
    saveAI: (id, k, rec) => { calls.saved.push([k, rec]); store[k] = rec; return { ...store }; },
    prepare: (h) => { calls.prep.push(h); return { text: '===== 已替你查好 =====', meta: { types: ['功能邏輯'], trace: h.trace, fails: h.failed.map((line, i) => ({ line, sig: h.failedSig[i], module: '資產管理', page: '報表排程管理' })) } }; },
    ask: async (p) => { calls.ask.push(p); return { text: answers[Math.min(calls.ask.length - 1, answers.length - 1)] }; },
    apply: (a) => { calls.apply.push(a); return '失敗 1：新缺陷，已建「x」'; },
    bugVerify: (a) => { calls.verify.push(a); return { status: 0, line: 'ok' }; },
    updateJob: (id, f) => calls.update.push(f),
  };
  return { d, calls };
}
const RUN = { failed: [L1, L2], failedSig: [S1, S2], passed: 47, trace: 'test-results/x', report: 'r.json', scope: 'assetsmanager' };
const STATE = { rule: '指定測試路徑', tests: ['tests/_agents_trial/_flow/資產管理/F06_IP回收.flow.spec.ts'], run: RUN, items: classify(RUN, {}), verified: {}, status: '等人決定' };

test('AI 分析一條：只交那一條（位置對）、問一次、代建單、記下來、重寫工單結果（還有一條沒分析＝等人決定）', async () => {
  const { d, calls } = fakes({ state: STATE });
  const r = await analyze(JOB, 2, d);
  assert.equal(r.ok, true);
  assert.equal(calls.ask.length, 1);
  assert.deepEqual(calls.prep[0].failed, [L2]);
  assert.deepEqual(calls.prep[0].nths, [0]);
  assert.equal(calls.apply.length, 1);
  assert.equal(r.note, '新缺陷，已建「x」');
  assert.equal(calls.saved[0][0], aiKey(L2, S2));
  assert.equal(calls.update.at(-1).status, '等人決定');
  assert.match(calls.update.at(-1).result, /^⚠ 1 條新失敗要看/);
  assert.match(calls.update.at(-1).result, /2\. F40 查詢與報表 → 報表排程管理：刪除後要有成功訊息\n   → AI：新缺陷，已建「x」/);
});

test('兩條都分析過 → 工單完成；已經分析過的同一條不再叫 AI', async () => {
  const { d, calls } = fakes({ state: STATE, ai: { [aiKey(L1, S1)]: { note: '環境問題，不建單（x）' } } });
  const r = await analyze(JOB, 2, d);
  assert.equal(r.status, '完成');
  const again = await analyze(JOB, 2, d);
  assert.equal(again.ok, true);
  assert.equal(calls.ask.length, 1, '第二次按同一條不叫 AI');
});

test('按下去時已經是已知缺陷（主線跑完後有人建單）→ 不叫 AI', async () => {
  const known = { [`F40 查詢與報表 → 報表排程管理：新增 3 筆 → 刪除｜F40_報表排程批量刪除.flow.spec.ts`]: { id: BUG, title: '批量刪除沒訊息', sig: S2 } };
  const { d, calls } = fakes({ state: STATE, known });
  const r = await analyze(JOB, 2, d);
  assert.equal(r.ok, true);
  assert.equal(calls.ask.length, 0);
  assert.match(r.note, /已經是已知缺陷「批量刪除沒訊息」/);
});

test('格式錯兩次 → 不建單、不記、回錯誤（可以再按）', async () => {
  const { d, calls } = fakes({ state: STATE, answers: ['亂回', '還是亂回'] });
  const r = await analyze(JOB, 2, d);
  assert.equal(r.ok, false);
  assert.equal(calls.ask.length, 2);
  assert.equal(calls.apply.length, 0);
  assert.equal(calls.saved.length, 0);
  assert.match(r.error, /兩次都沒照格式回/);
});

test('缺陷已修重測：AI 判成環境問題 → 回寫那筆缺陷「這輪沒測到」；提示帶缺陷 id', async () => {
  const state = { ...STATE, rule: '缺陷已修重測', tests: ['tests/x.spec.ts'], extra: { bugId: BUG, summary: '重測 x：整支通過 1、失敗 1', hint: `\n這是缺陷 ${BUG} 修好後的重測。` } };
  const { d, calls } = fakes({ state, answers: [OK('環境問題')] });
  d.apply = () => '失敗 1：環境問題，不建單（x）';
  const r = await analyze(JOB, 1, d);
  assert.equal(r.ok, true);
  assert.match(calls.ask[0], new RegExp(BUG));
  assert.deepEqual(calls.verify.at(-1), [`--id=${BUG}`, '--result=這輪沒測到', '--trace=test-results/x']);
  assert.match(r.note, /已回寫最後驗證「這輪沒測到」/);
});

test('舊版流程跑的工單（沒有 items）→ 不分析、講原因', async () => {
  const { d, calls } = fakes({ state: { ...STATE, items: null } });
  const r = await analyze(JOB, 1, d);
  assert.equal(r.ok, false);
  assert.equal(calls.ask.length, 0);
});
