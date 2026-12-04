import test from 'node:test';
import assert from 'node:assert/strict';
import { allowed, parseStep, stepPrompt } from './doc_probe.mjs';

test('能點的：送出／刪除／確定不給點；視窗外匯入、視窗裡下一步例外', () => {
  assert.equal(allowed({ text: '新增', inDialog: false }), true);
  assert.equal(allowed({ text: '刪除', inDialog: false }), false);
  assert.equal(allowed({ text: '送出申請', inDialog: true }), false);
  assert.equal(allowed({ text: '確定', inDialog: true }), false);
  assert.equal(allowed({ text: '匯入', inDialog: false }), true);
  assert.equal(allowed({ text: '匯入', inDialog: true }), false);
  assert.equal(allowed({ text: '下一步', inDialog: true }), true);
  assert.equal(allowed({ text: 'SwitchPort（現在關）', inDialog: true }), true);
});

test('AI 回覆：點／答／查不到；亂回＝null', () => {
  assert.deepEqual(parseStep('{"點":3,"為什麼":"開表單"}'), { click: 3, why: '開表單' });
  assert.deepEqual(parseStep('好的 {"答":"多一個說明欄","附圖":true}'), { answer: '多一個說明欄', keep: true });
  assert.deepEqual(parseStep('{"答":"x","附圖":false}'), { answer: 'x', keep: false });
  assert.deepEqual(parseStep('{"查不到":"要真的送出才看得到"}'), { none: '要真的送出才看得到' });
  assert.equal(parseStep('我不知道'), null);
  assert.equal(parseStep('{"點":"三"}'), null);
});

test('提示：最後一步一定要答；列出歷史與清單', () => {
  const p = stepPrompt('Q', [{ n: 1, text: '新增', kind: '按鈕', inDialog: false }], ['點 按鈕「新增」'], 5, 5);
  assert.match(p, /最後一步/);
  assert.match(p, /1\. \[頁面\] 按鈕 新增/);
  assert.match(p, /1\. 點 按鈕「新增」/);
});
