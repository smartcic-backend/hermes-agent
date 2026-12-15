import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageDetail } from './explore_report.mjs';

test('探索報告每頁：列出只看不點、點了幾下、點不到、沒變化、查核、缺陷線索（12-15）', () => {
  const v = { name: '資產管理 › 軟體查詢', verdict: '通過', rules: { 錯誤: 'passed' } };
  const rec = { load: { errors: [] }, hover: { items: [1, 2, 3] }, filters: { fields: [{ label: '軟體名稱' }, { label: 'CPE' }] }, dialogs: [] };
  const deep = { screens: [
    { path: ['軟體名稱'], result: '內容變更（同一容器換頁/更新內容）' },
    { path: ['button:(圖示 el-icon is-text.el-tooltip__trigger)', '請輸入 IP'], result: '無明顯變化' },
    { path: ['標籤'], result: '點擊失敗（locator.waitFor: Timeout 5000ms exceeded.）' },
    { path: ['新增', '(自動填必填)'], result: '名稱' },
  ], checks: [{ rule: '匯出格式', ok: true, detail: '「軟體.csv」內容是 text、33 行' }] };
  const md = pageDetail(v, { rec, deep, clues: [] }).join('\n');
  assert.match(md, /### ✅ 資產管理 › 軟體查詢/);
  assert.match(md, /滑過提示 3 個、篩選欄位 2 個（軟體名稱、CPE）/);
  assert.match(md, /點了 3 下（畫面有變 1、點了沒變化 1、點不到 1）/);
  assert.match(md, /⚠ 點不到：標籤/);
  assert.match(md, /點了看不出變化：請輸入 IP/);
  assert.match(md, /查核「匯出格式」：✓/);
  assert.match(md, /缺陷線索：0 筆/);
});

test('沒做點進去送出 → 寫「這次沒做」', () => {
  const md = pageDetail({ name: 'x', verdict: '沒跑完', rules: {} }, { rec: {}, deep: null }).join('\n');
  assert.match(md, /點進去送出：這次沒做/);
});
