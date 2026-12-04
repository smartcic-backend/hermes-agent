// node --test scripts/lib/trace_digest.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { parseLine, findTrace, summarize, digest } from './trace_digest.mjs';
import { prepare } from '../jobs/defect_card.mjs';

test('parseLine 拆出標題、檔案、行號', () => {
  assert.deepEqual(parseLine('(本頁) × 不存在的值（_agents_trial\\_data\\篩選.ui.spec.ts:364）'), { title: '(本頁) × 不存在的值', file: '_agents_trial/_data/篩選.ui.spec.ts', line: 364 });
  assert.equal(parseLine('探索即測試 某頁'), null);
});

test('findTrace 從 JSON 報告找到最後一次的 trace.zip', () => {
  const rep = { suites: [{ suites: [{ specs: [{ title: 'A × 不存在的值', file: '_agents_trial/_data/篩選.ui.spec.ts', line: 364, tests: [{ results: [{ attachments: [{ name: 'trace', path: 'C:/r/first.zip' }] }, { attachments: [{ name: 'trace', path: 'C:/r/last.zip' }] }] }] }] }] }] };
  const readDir = () => [{ name: 'results.json', isDirectory: () => false, isFile: () => true }];
  const got = findTrace('reports/x', 'A × 不存在的值（_agents_trial\\_data\\篩選.ui.spec.ts:364）', readDir, () => JSON.stringify(rep));
  assert.equal(path.normalize(got), path.normalize('C:/r/last.zip'));
  assert.equal(findTrace('reports/x', 'B（other.spec.ts:1）', readDir, () => JSON.stringify(rep)), '');
});

test('findTrace 撞名的測試用 nth 分開，通過的不算', () => {
  const spec = (p, status) => ({ title: '(本頁) × 不存在的值', file: '篩選.ui.spec.ts', line: 364, tests: [{ results: [{ status, attachments: [{ name: 'trace', path: p }] }] }] });
  const rep = { suites: [{ specs: [spec('C:/ok.zip', 'passed'), spec('C:/a.zip', 'failed'), spec('C:/b.zip', 'failed')] }] };
  const readDir = () => [{ name: 'r.json', isDirectory: () => false, isFile: () => true }];
  const line = '(本頁) × 不存在的值（篩選.ui.spec.ts:364）';
  assert.equal(path.normalize(findTrace('x', line, readDir, () => JSON.stringify(rep), 0)), path.normalize('C:/a.zip'));
  assert.equal(path.normalize(findTrace('x', line, readDir, () => JSON.stringify(rep), 1)), path.normalize('C:/b.zip'));
});

test('summarize 失敗請求用完整網址、同網址合併、靜態檔不列', () => {
  const urls = { 4: 'http://h/authcoreapi/module-license/licensed/', 31: 'http://h/authcoreapi/module-license/licensed/', 9: 'http://h/x.ttf', 50: 'http://h/api/users/?name=ZZ_不存在' };
  const s = summarize({ errors: '', actions: '', failed: '  4. GET 404 h 1ms\n  31. GET 404 h 1ms\n  9. GET 404 h 1ms', lists: '  50. GET 200 h?name=ZZ... 1ms' }, (id) => urls[id] || '');
  assert.match(s, /404 http:\/\/h\/authcoreapi\/module-license\/licensed\/（2 次）/);
  assert.doesNotMatch(s, /\.ttf/);
  assert.match(s, /200 http:\/\/h\/api\/users\/\?name=ZZ_不存在/);
});

test('prepare 撞名的失敗分別傳 nth 0、1', () => {
  const got = [];
  const L = '(本頁) × 不存在的值（篩選.ui.spec.ts:364）';
  prepare({ trace: 't', failed: [L, L], failedSig: ['', ''], body: '' }, { options: { 模組: [], 類型: [] }, search: () => [], digest: (d, l, deps, nth) => { got.push(nth); return ''; } });
  assert.deepEqual(got, [0, 1]);
});

test('summarize 去掉框架雜訊、留錯誤／動作／失敗請求／查詢參數', () => {
  const s = summarize({
    errors: '  ✗ Error\n    at x.spec.ts:1:1\n    Error: 篩一個不存在的值應該是 0 筆\n    Expected: 0\n    Received: 477',
    actions: '  1. 0:01  Fixture "page"   0ms\n  2. 0:02  Click getByRole(\'button\', { name: \'確認\' })  10ms\n  3. 0:03  Worker Cleanup  1ms',
    failed: '  42. POST  400  10.11.233.89  29ms',
    lists: '  5. GET  200  /api/users/  10ms\n  6. GET  200  /api/users/?name=ZZ  10ms',
  });
  assert.match(s, /Received: 477/);
  assert.doesNotMatch(s, /at x\.spec/);
  assert.match(s, /Click getByRole/);
  assert.doesNotMatch(s, /Fixture|Worker Cleanup/);
  assert.match(s, /POST 400/);
  assert.match(s, /name=ZZ/);
  assert.doesNotMatch(s, /\/api\/users\/ 10ms/);
});

test('digest 找不到 trace／CLI 壞掉都不丟錯，且一定 close', () => {
  assert.equal(digest('d', 'x（a.spec.ts:1）', { findTrace: () => '' }), '（找不到這支的 trace）');
  const calls = [];
  const r = digest('d', 'x（a.spec.ts:1）', { findTrace: () => 'z.zip', runTrace: (a) => { calls.push(a[0]); if (a[0] === 'errors') throw new Error('boom'); return ''; } });
  assert.match(r, /trace 讀取失敗/);
  assert.equal(calls.at(-1), 'close');
});

test('prepare 把 trace 重點附在每個失敗底下', () => {
  const h = { trace: 'test-results/x', failed: ['帳號管理 › 不存在的值（a.spec.ts:1）'], failedSig: ['Expected 0 Received 477'], body: '模組代碼：assetsmanager' };
  const { text } = prepare(h, { options: { 模組: ['資產管理'], 類型: ['功能邏輯'] }, search: () => [], digest: () => '錯誤：\n  Received: 477' });
  assert.match(text, /trace 重點：\n\s+錯誤：\n\s+Received: 477/);
  assert.match(text, /對照 trace 重點/);
});
