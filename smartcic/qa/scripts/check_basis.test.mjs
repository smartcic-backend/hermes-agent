// node --test scripts/check_basis.test.mjs：業務測試都要寫斷言依據（舊檔在 baseline 裡可以先不寫，但 baseline 只能變少）
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSource, loadBaseline, scan } from './check_basis.mjs';

test('格式：三種開頭才算', () => {
  assert.equal(checkSource("依據('操作說明 弱點管理：匯出＝目前條件');").ok, true);
  assert.equal(checkSource("依據('使用者 2026-11-24 回答：左邊是部門');").ok, true);
  assert.equal(checkSource("test('x', { annotation: { type: '依據', description: '推測：依畫面行為' } }, async () => {});").ok, true);
  assert.equal(checkSource("依據('業務規則說的');").ok, false);
  assert.equal(checkSource("依據('使用者 11-24 回答：沒寫年份');").ok, false);
  assert.equal(checkSource("test('x', async () => {});").ok, false);
});

test('新的業務測試都有寫依據（不在 baseline 的）', () => {
  const base = new Set(loadBaseline());
  const bad = scan().filter((r) => r.bad.length || !base.has(r.file));
  assert.deepEqual(bad.map((r) => `${r.file}${r.bad.length ? `（格式不對：${r.bad.join('｜')}）` : '（沒寫依據）'}`), []);
});

test('baseline 裡已經補好的要拿掉（node scripts/check_basis.mjs --update）', () => {
  const missing = new Set(scan().map((r) => r.file));
  assert.deepEqual(loadBaseline().filter((f) => !missing.has(f)), []);
});
