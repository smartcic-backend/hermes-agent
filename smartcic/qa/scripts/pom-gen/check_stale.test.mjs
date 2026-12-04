// scripts/pom-gen/check_stale.mjs 的單元測試：真的 repo 要乾淨；假的資料夾驗規則（strict／註解／例外／路徑）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { check, scanFiles, codePart, ALLOW } from './check_stale.mjs';

test('這個 repo：沒有已停用的字樣、沒有已刪的路徑', () => {
  const r = check();
  const msg = [...r.hits.map((h) => `${h.file}:${h.line} 「${h.term}」 ${h.text}`), ...r.stalePaths.map((p) => `路徑又出現：${p}`)].join('\n');
  assert.equal(r.hits.length + r.stalePaths.length, 0, msg);
});

test('真的有掃到畫面、plugin_api、skill、流程程式（不是空掃）', () => {
  const rels = scanFiles().map((f) => f.rel);
  assert.ok(rels.some((r) => r.endsWith('plugins/qa-map/ui.js')), 'ui.js');
  assert.ok(rels.some((r) => r.endsWith('plugin_api.py')), 'plugin_api.py');
  assert.ok(rels.some((r) => /skills\/[^/]+\/SKILL\.md$/.test(r)), 'skill');
  assert.ok(rels.some((r) => r === 'scripts/flow/run_job.mjs'), 'flow');
  assert.ok(!rels.some((r) => r.endsWith('.test.mjs')), '流程測試檔不掃');
});

test('每個例外都要寫原因', () => {
  for (const a of ALLOW) assert.ok(a.why && a.why.length > 4, JSON.stringify(a));
});

function fake(files) {
  const root = mkdtempSync(join(tmpdir(), 'stale-'));
  for (const [p, body] of Object.entries(files)) {
    mkdirSync(join(root, p, '..'), { recursive: true });
    writeFileSync(join(root, p), body);
  }
  return root;
}
const SCAN = [
  { file: 'ui.js', strict: true },
  { dir: 'flow', ext: '.mjs', skipTests: true },
  { file: 'api.py' },
];

test('畫面加回一句「開 Notion 工單」→ 紅（連註解也不放）', () => {
  const root = fake({ 'ui.js': "const a = 1\nconst t = '開 Notion 工單'\n// 交總管\n" });
  try {
    const r = check({ root, scan: SCAN, allow: [], stalePaths: [] });
    assert.deepEqual(r.hits.map((h) => [h.line, h.term]), [[2, 'Notion 工單'], [3, '交總管']]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('流程程式／py：註解放過，字串照抓；測試檔不掃', () => {
  const root = fake({
    'flow/a.mjs': "// 問題卡（舊說法，註解）\nconst x = '已開問題卡' // 行尾 push main\n * 問題卡\n",
    'flow/a.test.mjs': "test('開問題卡', () => {})\n",
    'api.py': "# Notion 工單\nreturn {'error': '問題卡編號不對'}  # qachief\n",
  });
  try {
    const r = check({ root, scan: SCAN, allow: [], stalePaths: [] });
    assert.deepEqual(r.hits.map((h) => `${h.file}:${h.line}:${h.term}`).sort(), ['api.py:2:問題卡', 'flow/a.mjs:2:問題卡']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('例外清單裡的放過；網址的 // 不當註解', () => {
  assert.equal(codePart("const u = 'http://x/工作排程器'", 'a.mjs'), "const u = 'http://x/工作排程器'");
  const root = fake({ 'flow/h.mjs': "const s = '打開工作排程器'\n" });
  try {
    const allow = [{ file: 'flow/h.mjs', term: '工作排程器', why: '測試' }];
    assert.equal(check({ root, scan: SCAN, allow, stalePaths: [] }).hits.length, 0);
    assert.equal(check({ root, scan: SCAN, allow: [], stalePaths: [] }).hits.length, 1);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('已刪的路徑又出現 → 紅；還沒做到那步（pending）的放過', () => {
  const root = fake({ '員工/總管派工對照表.json': '{}', 'scripts/wake_chief.mjs': '' });
  try {
    const r = check({ root, scan: [], stalePaths: [{ path: '員工/總管派工對照表.json' }, { path: 'scripts/wake_chief.mjs', pending: 3 }, { path: '沒有的' }] });
    assert.deepEqual(r.stalePaths, ['員工/總管派工對照表.json']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
