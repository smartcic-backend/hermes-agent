// round_summary.mjs（每輪結果小檔）＋ dashboard_data.mjs（讀小檔給辦公室）的驗證：node --test scripts/round/round_summary.test.mjs
// 不碰 GitHub、不碰真的 Notion（NOTION_API_BASE 指到關著的埠，缺陷清單＝空）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.NOTION_API_BASE = 'http://127.0.0.1:9';
const { summarize, REPORTS } = await import('./round_summary.mjs');
const { mapRound, classify } = await import('../office/dashboard_data.mjs');

const spec = (file, title, status, msg) => ({ file, title, tests: [{ status, results: status === 'expected' ? [{ status: 'passed' }] : [{ status: 'failed', error: { message: msg }, attachments: [{ name: 'trace', contentType: 'application/zip', path: path.join(REPORTS, '1999-01-01', 'nope', 'trace.zip') }] }] }] });
function fakeRound(name = 'round-vms_101500') {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rs-')), '2026-11-27', name);
  fs.mkdirSync(path.join(dir, '1_冒煙'), { recursive: true });
  fs.writeFileSync(path.join(dir, '1_冒煙', 'results.json'), JSON.stringify({
    stats: { startTime: '2026-11-27T02:15:00Z', duration: 5000, expected: 2, unexpected: 1, flaky: 0, skipped: 0 },
    suites: [{ title: '_pom_smoke/弱點管理/A.smoke.spec.ts', file: '_pom_smoke/弱點管理/A.smoke.spec.ts', specs: [
      spec('_pom_smoke/弱點管理/A.smoke.spec.ts', '列表打得開', 'expected'),
      spec('_pom_smoke/弱點管理/A.smoke.spec.ts', '篩選', 'expected'),
      spec('_pom_smoke/弱點管理/A.smoke.spec.ts', '匯出', 'unexpected', 'Error: expect(received).toBe(expected)\n\nExpected: 200\nReceived: 500'),
    ] }],
  }));
  fs.writeFileSync(path.join(dir, '3b_業務流程.log'), 'Running 3 tests'); // 還在跑的步驟（沒有 results.json）
  return dir;
}

test('summarize：筆數、通過清單、失敗訊息；範圍去掉開跑時間；還沒跑完的步驟 complete=false', () => {
  const s = summarize(fakeRound());
  assert.equal(s.id, '2026-11-27/round-vms_101500');
  assert.equal(s.scope, 'vms');
  assert.deepEqual([s.passed, s.failed, s.total], [2, 1, 3]);
  assert.deepEqual(s.passedTests['_pom_smoke/弱點管理/A.smoke.spec.ts'], ['列表打得開', '篩選']);
  assert.equal(s.failures.length, 1);
  assert.match(s.failures[0].error, /toBe/);
  assert.match(s.failures[0].errorFull, /Received: 500/);
  assert.equal(s.complete, false);
  assert.ok(JSON.stringify(s).length < 5000, '小檔要小');
});

test('summarize：不是一輪、或沒有任何步驟跑完 → null', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rs-'));
  assert.equal(summarize(d), null);
  const r = path.join(d, '2026-11-27', 'round');
  fs.mkdirSync(r, { recursive: true });
  fs.writeFileSync(path.join(r, '1_冒煙.log'), '');
  assert.equal(summarize(r), null);
});

test('mapRound：只讀小檔（reports／Notion 都沒有也能出）；分類照規則；附件本機沒有＝localOnly', async () => {
  const s = summarize(fakeRound());
  const m = await mapRound('', [s]);
  assert.equal(m.round.id, s.id);
  assert.equal(m.round.rate, 67);
  assert.equal(m.items.length, 1);
  assert.equal(m.items[0].cat, '疑似新缺陷');
  assert.equal(m.items[0].module, '弱點管理');
  assert.deepEqual(m.items[0].attachments, []);
  assert.equal(m.items[0].localOnly, true);
});

test('classify：Notion「對應測試」對到的算已知缺陷', () => {
  const f = { file: '_flow/x.spec.ts', title: '匯出', error: 'boom', errorFull: 'boom', status: '失敗' };
  const c = classify(f, [{ statusGroup: '修復中', name: 'A_B_匯出壞', status: '已發 issue', tests: ['_flow/x.spec.ts › 匯出'] }], null);
  assert.equal(c.cat, '已知缺陷還在');
});
