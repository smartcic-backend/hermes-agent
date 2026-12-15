// 失敗判斷（契約乙 11-27）：已知缺陷特徵空也認得出、test.fail 的已知缺陷還在要列出來、全部略過不能算完成。
// 純函式測試：不碰 Notion、不跑 Playwright。bug_verify 回寫補特徵用假 Notion＋暫存 state。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { classify, render } from './fail_items.mjs';
import { findKnown, recordKnown, summarizeReport, findSig } from '../lib/known_failures.mjs';
import { applyAnswer } from '../jobs/defect_card.mjs';

import { ROOT } from '../lib/paths.mjs';
const BUG = '41b74f4b404281d9962dcc192aaf4b8f';
// 11-27 worker 1 的重跑失敗單（state/flows/42574f4b40428103a4c5e331215d8e35_run.json）原樣
const F06 = 'F06 IP回收：畫面申請 → 畫面核可，申請中 IP 仍已配發，核可後未配發、一級維運清空、單子在回收完成（_agents_trial/_flow/資產管理/F06_IP回收.flow.spec.ts:11）';
const F23 = 'F23 機房、作業系統還有 IP 在用：畫面刪除被擋、兩筆都還在（_agents_trial/_flow/資產管理/F23_刪除被用到的機房作業系統.flow.spec.ts:12）';
const S06 = 'TimeoutError: page.waitForResponse: Timeout <數>ms exceeded while waiting for event "response"';
const S23 = 'Error: 機房還有 IP 在用，畫面卻刪得掉 expect(received).toBeGreaterThanOrEqual(expected) Expected: >= 400 Received: 204';
const K23 = 'F23 機房、作業系統還有 IP 在用：畫面刪除被擋、兩筆都還在｜F23_刪除被用到的機房作業系統.flow.spec.ts';
const KNOWN = { [K23]: { id: BUG, title: '資產管理_機房地點管理與作業系統管理_仍有IP使用中可直接刪除', sig: '' } };

test('B：已知缺陷特徵空 → 測試名對上、失敗是斷言不符就判已知（F23 真資料）；逾時不算', () => {
  const items = classify({ failed: [F06, F23], failedSig: [S06, S23] }, KNOWN);
  assert.deepEqual(items.map((x) => x.kind), ['new', 'known']);
  assert.equal(items[1].bug.id, BUG);
  // 同一支測試這次是逾時（沒走到斷言）→ 不能當成已知（可能壞成別的樣子）
  const t = classify({ failed: [F23], failedSig: [S06] }, KNOWN);
  assert.equal(t[0].kind, 'new');
  assert.equal(t[0].near.id, BUG);
  // 特徵有記、不同 → 照舊不算已知
  const d = classify({ failed: [F23], failedSig: [S23] }, { [K23]: { ...KNOWN[K23], sig: 'Error: 別的 expect(x).toBe(y) Expected: 1 Received: 2' } });
  assert.equal(d[0].kind, 'new');
});

test('B：標題前面多了流程代碼（甲補的「F02 」）→ 還認得；不同代碼不會誤配', () => {
  const kOld = 'IP配發退回：申請 → 退回 → 抽單｜01_配發.api.spec.ts';
  const known = { [kOld]: { id: BUG, title: 'x', sig: S23 } };
  const withCode = 'F02 IP配發退回：申請 → 退回 → 抽單（_agents_trial/_api/資產管理/01_配發.api.spec.ts:44）';
  assert.equal(findKnown(known, withCode)?.key, kOld, '舊 key 沒代碼、新標題有 → 配得到');
  assert.equal(classify({ failed: [withCode], failedSig: [S23] }, known)[0].kind, 'known');
  // 反過來：known 有代碼、這次標題沒有
  const known2 = { ['F02 IP配發退回：申請 → 退回 → 抽單｜01_配發.api.spec.ts']: { id: BUG, title: 'x', sig: S23 } };
  assert.ok(findKnown(known2, 'IP配發退回：申請 → 退回 → 抽單（_agents_trial/_api/資產管理/01_配發.api.spec.ts:44）'));
  // 兩邊都有代碼、代碼不同 → 不配（F12 跟 F02 標題後面一樣也不行）
  assert.equal(findKnown(known2, 'F12 IP配發退回：申請 → 退回 → 抽單（_agents_trial/_api/資產管理/01_配發.api.spec.ts:90）'), null);
  // 檔名不同 → 不配
  assert.equal(findKnown(known, 'F02 IP配發退回：申請 → 退回 → 抽單（_agents_trial/_flow/資產管理/F02-F12_退回抽單重新申請.flow.spec.ts:9）'), null);
  // 標題只差在代碼以外的字 → 不配
  assert.equal(findKnown(known, 'F02 IP配發退回：申請 → 退回（_agents_trial/_api/資產管理/01_配發.api.spec.ts:44）'), null);
  // F23 的 key 本來就帶代碼，原樣配
  assert.equal(findKnown(KNOWN, F23)?.key, K23);
});

test('B：回寫還在 → known_failures 那筆補上特徵；沒特徵時不洗掉舊的', () => {
  const a = recordKnown(structuredClone(KNOWN), { line: F23, sig: S23, id: BUG, title: 't', url: 'u' });
  assert.equal(a.known[K23].sig, S23);
  // 只補特徵（固定流程 --failed，不建新條目）：沒在表上的不新增
  const b = recordKnown({}, { line: F23, sig: S23, id: BUG, title: 't', backfillOnly: true });
  assert.deepEqual(b.known, {});
  // 已有特徵、這次沒抓到 → 保留舊的
  const c = recordKnown({ [K23]: { id: BUG, title: 't', sig: S23 } }, { line: F23, sig: '', id: BUG, title: 't' });
  assert.equal(c.known[K23].sig, S23);
});

test('B：找特徵——固定流程的 state/flows/*_run.json 也找（以前只看 defect_handoff）', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-sig-'));
  fs.mkdirSync(path.join(tmp, 'state', 'flows'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'state', 'flows', `${'a'.repeat(32)}_run.json`), JSON.stringify({ failed: [F06, F23], failedSig: [S06, S23] }));
  assert.equal(findSig(path.join(tmp, 'state'), F23), S23);
  assert.equal(findSig(path.join(tmp, 'state'), 'X（a.spec.ts:1）'), '');
});

test('B：缺陷員判「還在」→ 代做的 bug_verify 帶 --sig', () => {
  const note = applyAnswer([{ 失敗: 1, 動作: '還在', 缺陷id: BUG }], { fails: [{ line: F23, sig: S23 }], trace: 't' }, { dry: true });
  assert.match(note, new RegExp(`--sig=${S23.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
});

test('B：固定流程回寫還在（--failed、沒 --test）→ 假 Notion 那筆（對應測試有、特徵空）補上特徵', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-bv-'));
  fs.mkdirSync(path.join(tmp, 'state', 'flows'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'state', 'flows', `${'b'.repeat(32)}_run.json`), JSON.stringify({ failed: [F06, F23], failedSig: [S06, S23] }));
  const page = { url: 'https://x', properties: { 名稱: { type: 'title', title: [{ plain_text: '資產管理_機房…' }] }, 狀態: { multi_select: [{ name: '待修' }] }, 對應測試: { rich_text: [{ plain_text: K23 }] }, 失敗特徵: { rich_text: [] } } };
  const patches = [];
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => { if (q.method === 'PATCH') patches.push(JSON.parse(b)); r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(page)); }); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const code = await new Promise((ok) => {
    const c = spawn(process.execPath, [path.join(ROOT, 'scripts', 'notion', 'bug_verify.mjs'), `--id=${BUG}`, '--result=還在', '--if-open', `--failed=${F23}`],
      { windowsHide: true, cwd: tmp, env: { ...process.env, NOTION_TOKEN: 'fake', NOTION_API_BASE: base, QA_STATE_ROOT: tmp }, stdio: 'ignore' });
    c.on('exit', ok);
  });
  srv.close();
  assert.equal(code, 0);
  const txt = (p, k) => (p.properties?.[k]?.rich_text || []).map((t) => t.text.content).join('');
  const last = patches.at(-1);
  assert.equal(txt(last, '失敗特徵'), S23);
  assert.equal(txt(last, '對應測試'), K23, '只補特徵，不新增條目');
});

// Playwright json：test.fail 的測試「如預期失敗」＝status expected、expectedStatus failed
const spec = (title, line, t) => ({ title, line, file: '_agents_trial/_api/資產管理/01_配發.api.spec.ts', tests: [t] });
const REP = { stats: { expected: 3, unexpected: 0, skipped: 0 }, suites: [{ specs: [
  spec('登入並保存登入狀態', 16, { status: 'expected', expectedStatus: 'passed', results: [{ status: 'passed' }] }),
  spec('修改申請說明 PATCH', 60, { status: 'expected', expectedStatus: 'failed', annotations: [{ type: 'fail', description: '已知缺陷（Notion「資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁」）：PATCH 只改申請說明回 500' }],
    results: [{ status: 'failed', error: { message: 'Error: 改申請說明 expect(received).toBe(expected)\n\nExpected: 200\nReceived: 500' } }] }),
  spec('建配發', 20, { status: 'expected', expectedStatus: 'passed', annotations: [{ type: '待人判斷', description: '少欄位 → HTTP 201 沒擋' }], results: [{ status: 'passed' }] }),
] }] };

test('D：test.fail 如預期失敗 → handoff 列「已知還在」、不算通過；待人判斷的觀察也收', () => {
  const r = summarizeReport(REP);
  assert.equal(r.failed.length, 0);
  assert.equal(r.knownStill.length, 1);
  assert.match(r.knownStill[0].line, /^修改申請說明 PATCH（.*01_配發\.api\.spec\.ts:60）$/);
  assert.equal(r.knownStill[0].note, '資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁');
  assert.equal(r.passed, 1, '登入、已知還在都不算通過');
  assert.equal(r.observations.length, 1);
  assert.match(r.observations[0].note, /HTTP 201/);
  // test.fail 但不是斷言失敗（逾時）→ 沒走到斷言，當新失敗
  const rep2 = structuredClone(REP);
  rep2.suites[0].specs[1].tests[0].results[0].error.message = 'Test timeout of 240000ms exceeded.';
  const r2 = summarizeReport(rep2);
  assert.equal(r2.knownStill.length, 0);
  assert.equal(r2.failed.length, 1);
});

test('D：已知還在在工單結果另列、照樣回寫（有對到缺陷 id 的才回寫）', () => {
  const run = { failed: [], failedSig: [], passed: 1, knownStill: [
    { line: '修改申請說明 PATCH（_agents_trial/_api/資產管理/01_配發.api.spec.ts:60）', sig: 's', note: '資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁', bug: { id: BUG, title: '資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁' } },
    { line: 'B19 未啟用盤點（_agents_trial/_缺陷重現/B19.spec.ts:30）', sig: 's2', note: '資產管理_資產盤點確認_已停用的盤點仍可按確認' },
  ], observations: [{ line: '建配發（x.spec.ts:20）', note: '少欄位 → HTTP 201 沒擋' }] };
  const items = classify(run, {});
  assert.deepEqual(items.map((x) => x.kind), ['known', 'still']);
  assert.equal(items[0].expected, true);
  assert.equal(items[0].n, 1);
  const out = render({ run, items, verified: { [BUG]: '「資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁」還在' } });
  const first = out.result.split('\n')[0];
  assert.doesNotMatch(first, /全部通過/);
  assert.match(first, /已知缺陷還在 2/);
  assert.match(out.result, /已知缺陷還在（test\.fail 標記，如預期失敗）\n・修改申請說明 PATCH：「資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁」還在\n・B19 未啟用盤點：「資產管理_資產盤點確認_已停用的盤點仍可按確認」（沒對到 Notion 那筆，沒回寫）/);
  assert.match(out.result, /待人判斷（測試記下、沒寫成斷言）\n・建配發：少欄位 → HTTP 201 沒擋/);
  assert.equal(out.status, '完成');
});

test('E：全部略過（通過 0、失敗 0、略過>0）→ 狀態不是完成', () => {
  const out = render({ run: { failed: [], failedSig: [], passed: 0, skipped: 19, skipReasons: [{ reason: '.89 沒 Rapid7 資料', n: 19 }] }, items: [] });
  assert.match(out.result.split('\n')[0], /^⚠ 全部略過/);
  assert.equal(out.status, '等人決定');
  // 流程已經定的狀態照舊
  assert.equal(render({ run: { failed: [], passed: 0, skipped: 3 }, items: [], status: '失敗' }).status, '失敗');
  // 有通過的略過照舊完成
  assert.equal(render({ run: { failed: [], passed: 2, skipped: 3 }, items: [] }).status, '完成');
});

// 固定流程整條（retest.mjs，deps 換假的）：test.fail 已知還在照樣回寫、特徵空的已知判已知、全部略過不完成
test('固定流程：F23 特徵空 → 判已知、回寫還在；test.fail 已知還在也回寫；全部略過 → 等人決定', async () => {
  const { MemorySaver } = await import('@langchain/langgraph');
  const { buildRetest } = await import('./retest.mjs');
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-b-'));
  const go = async (runOut, known = {}) => {
    const calls = { verify: [], update: [] };
    const deps = {
      showJob: () => ({ 工單: '重跑失敗', 背景: '', 頁面: '' }),
      updateJob: (id, f) => calls.update.push(f),
      ensureFresh: () => ({ note: '' }),
      matchJob: () => ({ rule: '指定測試路徑', steps: ['業務流程員|x|tests/specs/_api/資產管理/01_配發.api.spec.ts'] }),
      runTests: () => ({ scope: 'assetsmanager', skipped: 0, trace: 'test-results/x', report: 'r.json', ...runOut }),
      loadKnown: () => known,
      bugVerify: (a) => { calls.verify.push(a); return { status: 0, line: 'ok' }; },
      report: () => {},
      ensureSeeds: () => ({ note: '', failed: [] }), // 12-15：不能真的跑種子腳本
    };
    const g = buildRetest(deps, { checkpointer: new MemorySaver(), logDir });
    const out = await g.invoke({ jobId: 'f'.repeat(32) }, { configurable: { thread_id: `${Math.random()}` } });
    return { out, calls };
  };
  const a = await go({ passed: 0, failed: [F06, F23], failedSig: [S06, S23] }, KNOWN);
  assert.equal(a.calls.verify.length, 1);
  assert.ok(a.calls.verify[0].includes(`--id=${BUG}`) && a.calls.verify[0].includes(`--failed=${F23}`));
  assert.match(a.out.result, /已知缺陷（這次也失敗）\n・F23 機房、作業系統還有 IP 在用：/);
  const B2 = 'd'.repeat(32);
  const b = await go({ passed: 4, failed: [], failedSig: [], knownStill: [{ line: '修改申請說明 PATCH（_agents_trial/_api/資產管理/01_配發.api.spec.ts:60）', sig: 's', note: 'N', bug: { id: B2, title: 'N' } }] });
  assert.equal(b.calls.verify.length, 1);
  assert.ok(b.calls.verify[0].includes(`--id=${B2}`));
  assert.equal(b.out.status, '完成');
  assert.match(b.out.result.split('\n')[0], /^✓ 沒有新失敗（通過 4、失敗 0、已知缺陷還在 1）/);
  const c = await go({ passed: 0, failed: [], failedSig: [], skipped: 19, skipReasons: [{ reason: '.89 沒 Rapid7 資料', n: 19 }] });
  assert.equal(c.out.status, '等人決定');
  assert.equal(c.calls.update.at(-1).status, '等人決定');
});

test('失敗分層（12-11）：環境、知識過時、腳本由程式先分，其他才是 new（交 AI）', () => {
  const run = {
    failed: ['A 稽核（x.spec.ts:1）', 'B 機房（y.spec.ts:2）', 'C 編輯（z.spec.ts:3）', 'D 配發（w.spec.ts:4）'],
    failedSig: [
      'Error: 查詢失敗 Splunk: No route to host',
      'Error: 沒有「新增機房位置」這個視窗，可用：（無）',
      "TypeError: page.新增機房 is not a function",
      'Error: expect(received).toBe(expected) Expected: 1 Received: 2',
    ],
  };
  assert.deepEqual(classify(run, {}).map((x) => x.kind), ['env', 'stale', 'script', 'new']);
  const { status, result } = render({ run: { ...run, passed: 0 } });
  assert.equal(status, '等人決定');
  assert.match(result, /知識過時：頁面物件跟畫面對不上/);
});
