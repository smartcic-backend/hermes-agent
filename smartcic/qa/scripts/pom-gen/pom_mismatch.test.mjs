// 頁面物件對不上（12-15）：修視窗、修頁面上方、開卡、回答。全部用暫存資料夾，不開瀏覽器、不碰看板。
//   node --test scripts/pom-gen/pom_mismatch.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { askMismatch, fixDialog, fixPom, fixTop, onAnswer, sameTitle, stillThere, testOf } from './pom_mismatch.mjs';

const URL = '/assetsmanager/#/twmadmin/network';
const MODEL = {
  name: '網段管理', page: URL, listApi: '/api/network', tabs: { 全部: 'all' },
  textFields: { 網段: { param: 'cidr' }, 說明: { param: null } },
  rowActions: { 全部: { 編輯: { icon: 'el-icon-edit' } } }, pageButtons: ['新增'],
  dialogs: {
    新增網段: { kind: 'div.panel', openedBy: ['新增'], fields: [
      { name: '網段', kind: 'text', role: 'textbox', ariaName: '網段 ：', required: true },
      { name: '機房', kind: 'select' },
      { name: '請輸入關鍵字', kind: 'text', unlabeled: true },
      { name: 'Select all rows', role: 'checkbox' },
    ], buttons: ['儲存', '取消'] },
    '提醒｜刪除': { kind: 'el-message-box', openedBy: ['刪除'], fields: [], buttons: ['確定', '取消'] },
  },
};

function kit({ capture } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pom-mm-'));
  const meta = path.join(root, '系統知識', '頁面', '資產管理', '網段管理.json');
  fs.mkdirSync(path.dirname(meta), { recursive: true });
  fs.writeFileSync(meta, JSON.stringify({ 模組: '資產管理', 頁名: '網段管理', 網址: URL, 頁面物件: MODEL }));
  if (capture) {
    fs.mkdirSync(path.join(root, 'state', 'pom-mismatch'), { recursive: true });
    fs.writeFileSync(path.join(root, 'state', 'pom-mismatch', 'abcdefghijkl.json'), JSON.stringify({ page: URL, what: '欄位', at: 'x', ...capture }));
  }
  const readMeta = () => JSON.parse(fs.readFileSync(meta, 'utf8')).頁面物件;
  return { root, readMeta };
}
const noBuild = () => {};
const noCommit = () => '';

test('視窗標題對照：<單號> 當萬用字元、｜後面不比、（無標題）都算', () => {
  assert.ok(sameTitle('編輯IP配發申請表 - <單號>', '編輯IP配發申請表 - A20261103-00005'));
  assert.ok(sameTitle('提醒｜刪除', '提醒'));
  assert.ok(sameTitle('（無標題）｜複製', '隨便'));
  assert.ok(!sameTitle('新增網段', '新增機房'));
});

test('視窗欄位改名：用現場換掉這個視窗的欄位；現場量不到的（沒 label、只有 role）留著；role 等舊資訊沿用', () => {
  const cap = { where: '新增網段', item: '機房', what: '欄位', live: { title: '新增網段', fields: [{ name: '網段', kind: 'text', required: true }, { name: '機房地點', kind: 'select' }], buttons: ['儲存', '取消'] } };
  const { model, key } = fixDialog(MODEL, cap);
  assert.equal(key, '新增網段');
  const names = model.dialogs.新增網段.fields.map((f) => f.name);
  assert.deepEqual(names, ['網段', '機房地點', '請輸入關鍵字', 'Select all rows']);
  assert.deepEqual(model.dialogs.新增網段.fields[0], { name: '網段', kind: 'text', role: 'textbox', ariaName: '網段 ：', required: true });
  assert.deepEqual(model.dialogs.新增網段.openedBy, ['新增']);
  assert.ok(!stillThere(model, cap)); // 測試要的「機房」畫面上沒了 → 要改測試
  assert.ok(stillThere(model, { ...cap, item: '機房地點' }));
  assert.ok(MODEL.dialogs.新增網段.fields.some((f) => f.name === '機房')); // 原本的模型沒被改到
});

test('視窗標題換了（ListPage 是部分比對，「新增網段設定」本來就對得到，這裡用完全不同的標題）：舊鍵拿掉、用畫面上的標題、單號拿掉', () => {
  const cap = { where: '新增網段', item: '新增網段', what: '視窗', live: { title: '建立網段 - A20261215-00001', fields: [{ name: '網段', kind: 'text' }], buttons: ['儲存'] } };
  const { model, key } = fixDialog(MODEL, cap);
  assert.equal(key, '建立網段');
  assert.ok(!model.dialogs.新增網段);
  assert.deepEqual(model.dialogs.建立網段.openedBy, ['新增']);
  assert.ok(!stillThere(model, cap));
});

test('頁面物件少了一個視窗：加上去，測試要的那個就有了', () => {
  const cap = { where: '匯入網段', item: '匯入網段', what: '視窗', live: { title: '匯入網段', fields: [{ name: '檔案', kind: 'upload' }], buttons: ['上傳'] } };
  const { model } = fixDialog(MODEL, cap);
  assert.deepEqual(model.dialogs.匯入網段, { kind: '', openedBy: [], fields: [{ name: '檔案', kind: 'upload' }], buttons: ['上傳'] });
  assert.ok(stillThere(model, cap));
});

test('頁面上方：只換分頁、列操作、按鈕、篩選；視窗留舊的；新的沒量到參數沿用舊的', () => {
  const measured = { name: '網段管理', page: URL, listApi: '/api/network', tabs: { 全部: 'all', 停用: 'off' }, textFields: { 網段: { param: null } }, rowActions: { 全部: { 修改: { icon: 'el-icon-edit' } } }, pageButtons: ['新增', '匯出'], dialogs: {} };
  const m = fixTop(MODEL, measured);
  assert.deepEqual(m.tabs, { 全部: 'all', 停用: 'off' });
  assert.deepEqual(m.textFields, { 網段: { param: 'cidr' } });
  assert.deepEqual(Object.keys(m.dialogs), ['新增網段', '提醒｜刪除']);
  assert.ok(stillThere(m, { where: '頁面', what: '分頁', item: '停用' }));
  assert.ok(stillThere(m, { where: '頁面', what: '按鈕', item: '匯出' }));
  assert.ok(!stillThere(m, { where: '頁面', what: '列操作', item: '編輯' }));
});

test('fixPom：寫進 metadata、commit、build；頁面上方才重新實測', () => {
  const k = kit({ capture: { where: '新增網段', item: '機房', live: { title: '新增網段', fields: [{ name: '網段', kind: 'text' }, { name: '機房', kind: 'select', required: true }], buttons: ['儲存'] } } });
  const msgs = [];
  let measured = 0, built = 0;
  const r = fixPom('abcdefghijkl', { root: k.root, measure: () => { measured++; return MODEL; }, build: () => { built++; }, commit: (m) => msgs.push(m) });
  assert.deepEqual(r, { name: '網段管理', url: URL, where: '「新增網段」視窗', still: true });
  assert.equal(measured, 0);
  assert.equal(built, 1);
  assert.match(msgs[0], /修頁面物件（測試對不上）：網段管理 「新增網段」視窗欄位「機房」/);
  assert.equal(k.readMeta().dialogs.新增網段.fields.find((f) => f.name === '機房').required, true);
});

test('測試檔：失敗行（specs/…:行號）→ tests/specs/…', () => {
  assert.equal(testOf('F20 網段：畫面新增（specs/_flow/資產管理/F20.flow.spec.ts:12）'), 'tests/specs/_flow/資產管理/F20.flow.spec.ts');
  assert.equal(testOf('沒有檔名'), '');
});

test('開卡：同一個地方的查重鍵一樣；記下等它的工單和測試（同一張單不重複）', () => {
  const k = kit({ capture: { where: '新增網段', item: '機房', live: { title: '新增網段', fields: [{ name: '機房地點', kind: 'select' }], buttons: ['儲存'] } } });
  const opened = [];
  const open = (args) => { opened.push(args); return 'QC-5'; };
  const line = 'F20 網段（specs/_flow/資產管理/F20.flow.spec.ts:12）';
  assert.equal(askMismatch({ id: 'abcdefghijkl', jobId: 'J1', line }, { root: k.root, open }), 'QC-5');
  askMismatch({ id: 'abcdefghijkl', jobId: 'J1', line }, { root: k.root, open });
  const a = Object.fromEntries(opened[0].map((x) => x.replace(/^--/, '').split(/=(.*)/s).slice(0, 2)));
  assert.equal(a.key, `頁面物件不符:${URL}|新增網段|機房`);
  assert.equal(a.module, '資產管理');
  assert.match(a.question, /網段管理 「新增網段」視窗找不到欄位「機房」.*改版（修頁面物件），還是缺陷/);
  assert.match(a.why, /機房地點/);
  const cards = JSON.parse(fs.readFileSync(path.join(k.root, 'state', 'pom-mismatch', '_cards.json'), 'utf8'));
  assert.deepEqual(cards[a.key], { jobs: ['J1'], tests: ['tests/specs/_flow/資產管理/F20.flow.spec.ts'], capture: 'abcdefghijkl', card: 'QC-5' });
});

test('回答：改版且測試要的東西還在 → 重跑；已經沒了 → 開改測試單；缺陷 → 開缺陷、不修；別種卡不理', () => {
  const setup = (live) => {
    const k = kit({ capture: { where: '新增網段', item: '機房', live } });
    askMismatch({ id: 'abcdefghijkl', jobId: 'J1', line: 'x（specs/_flow/a/F.flow.spec.ts:1）' }, { root: k.root, open: () => 'QC-1' });
    return k;
  };
  const key = `頁面物件不符:${URL}|新增網段|機房`;
  const fix = (id, o) => fixPom(id, { ...o, build: noBuild, commit: noCommit, measure: () => MODEL });

  let k = setup({ title: '新增網段', fields: [{ name: '機房', kind: 'select', required: true }], buttons: ['儲存'] });
  let r = onAnswer(key, '改版（照現在的畫面修頁面物件，修完重跑）', { root: k.root, fix });
  assert.deepEqual(r.rerun, ['J1']);
  assert.equal(onAnswer(key, '改版', { root: k.root, fix }).note, '找不到這張卡等的現場紀錄，沒動作'); // 處理過就清掉

  k = setup({ title: '新增網段', fields: [{ name: '機房地點', kind: 'select' }], buttons: ['儲存'] });
  const edits = [];
  r = onAnswer(key, '改版', { root: k.root, fix, editTest: (x) => { edits.push(x); return 'J9'; } });
  assert.deepEqual(r.rerun, []);
  assert.equal(edits[0].test, 'tests/specs/_flow/a/F.flow.spec.ts');
  assert.match(r.note, /「機房」畫面上已經沒有，開了改測試單 J9/);

  k = setup({ title: '新增網段', fields: [], buttons: [] });
  const bugs = [];
  r = onAnswer(key, '缺陷（畫面不該變，開缺陷單）', { root: k.root, fix: () => { throw new Error('不該修'); }, createBug: (b) => { bugs.push(b); return '已建'; } });
  assert.match(bugs[0].text, /「新增網段」視窗找不到欄位「機房」/);
  assert.equal(k.readMeta().dialogs.新增網段.fields.length, 4);

  assert.equal(onAnswer('寫測試:J1', '改版', { root: k.root }), null);
});
