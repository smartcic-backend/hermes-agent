// node --test scripts/lib/meta_diff.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { affectedTests, describeDiff, metaDiff } from './meta_diff.mjs';

const meta = { 畫面: { 表格欄位: ['Select all rows', '一級維運', '名稱'], 頁面按鈕: ['新增'], 頁籤: ['A'] }, 連結: { 測試: ['t1.spec.ts', 't2.spec.ts'] } };
const yaml = ['- tab "A"', '- table:', '  - row "x":', '    - columnheader "Select all rows"', '    - columnheader "負責人"', '    - columnheader "名稱"', '- button "新增"', '- button "前往"'].join('\n');

test('只比開頁看得到的：欄位改名抓得到；畫面多出的按鈕（分頁、圖示）不算；全選不算', () => {
  const d = metaDiff(meta, yaml);
  assert.deepEqual(d.gone, [{ kind: '表格欄位', name: '一級維運' }]);
  assert.deepEqual(d.added, [{ kind: '表格欄位', name: '負責人' }]);
  assert.equal(describeDiff(d), '不見：表格欄位「一級維運」；多了：表格欄位「負責人」');
  assert.equal(metaDiff({ 畫面: { 表格欄位: ['名稱', '負責人', 'Select all rows'], 頁面按鈕: ['新增'], 頁籤: ['A'] } }, yaml).same, true);
});

test('受影響的測試：測試檔提到不見的名稱', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'md-'));
  fs.writeFileSync(path.join(root, 't1.spec.ts'), "await p.filter('一級維運', 'x')");
  fs.writeFileSync(path.join(root, 't2.spec.ts'), "await p.filter('名稱', 'x')");
  assert.deepEqual(affectedTests(meta, [{ kind: '表格欄位', name: '一級維運' }], { root }), ['t1.spec.ts']);
});
