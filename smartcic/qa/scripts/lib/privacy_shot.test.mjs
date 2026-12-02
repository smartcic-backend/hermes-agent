// privacy_shot.mjs（文件截圖馬賽克）的驗證：node --test scripts/lib/privacy_shot.test.mjs
// 不開瀏覽器：用假的文字框／輸入框座標測「哪些區域要遮」（瀏覽器裡用同一份 SECRET_SRC 正規式）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { secretMatches, secretRects, SECRET_SRC } from './privacy_shot.mjs';

const box = (x, y, w, h) => ({ x, y, w, h });

test('帳號@主機 會被找出來（契約戊 F）', () => {
  assert.deepEqual(secretMatches('tgipwebfw@sysapi').map((m) => m.text), ['tgipwebfw@sysapi']);
  assert.deepEqual(secretMatches('Host: 172.18.2.70，帳號 tgipwebfw@sysapi').map((m) => m.text), ['tgipwebfw@sysapi']);
});

test('IP、CIDR 不遮（11-27 使用者：IP 可以不用遮）', () => {
  for (const t of ['172.18.2.70', '網段 10.11.0.0/16 已配發']) assert.deepEqual(secretMatches(t), [], t);
});

test('一般文字、日期、數字、版本號不會被當成要遮', () => {
  for (const t of ['防火牆管理', '2026-11-27 10:31:05', '2026/11/27', '共 111 筆', '1.5', '443', 'v1.2.3', '測試連線', 'Host', 'IP 位址', '帳號', '999.1.1.1']) {
    assert.deepEqual(secretMatches(t), [], t);
  }
});

test('secretRects：文字框只遮命中的那一段（按字數比例）、標籤本身不遮', () => {
  const r = secretRects({ texts: [{ text: '帳號：tgipwebfw@sysapi', box: box(100, 50, 190, 20) }, { text: 'Host', box: box(0, 0, 40, 20) }, { text: '172.18.2.70', box: box(0, 30, 110, 20) }] });
  assert.equal(r.length, 1);
  // 「帳號：」3 個字、共 19 字 → 從 100+190*3/19 開始，寬 190*16/19
  assert.ok(Math.abs(r[0].x - (100 + 190 * 3 / 19)) < 0.01);
  assert.ok(Math.abs(r[0].w - 190 * 16 / 19) < 0.01);
  assert.equal(r[0].y, 50);
});

test('secretRects：輸入框值是帳號@主機 → 遮；標籤含帳號／密碼／主機／Host 且有值 → 遮；IP 欄位、一般欄位不遮', () => {
  const inputs = [
    { label: 'Host', value: '172.18.2.70', box: box(10, 10, 200, 30) },
    { label: '帳號', value: 'tgipwebfw@sysapi', box: box(10, 50, 200, 30) },
    { label: '密碼', value: 'xxxxxx', box: box(10, 90, 200, 30) },
    { label: '主機名稱', value: 'fw-mgmt-01', box: box(10, 130, 200, 30) },
    { label: '備註', value: '連 svc@fw-mgmt 的那台', box: box(10, 170, 200, 30) },
    { label: '名稱', value: '測試防火牆', box: box(10, 210, 200, 30) },
    { label: 'Port', value: '443', box: box(10, 250, 200, 30) },
    { label: '描述', value: '', box: box(10, 290, 200, 30) },
    { label: 'IP', value: '10.11.0.1', box: box(10, 330, 200, 30) },
    { label: '備註', value: '連 172.18.2.70 的那台', box: box(10, 370, 200, 30) },
  ];
  const ys = secretRects({ inputs }).map((r) => r.y);
  assert.deepEqual(ys, [10, 50, 90, 130, 170]);
});

test('SECRET_SRC 是字串（要傳進瀏覽器 evaluate 用）', () => {
  for (const k of ['acct', 'label']) assert.equal(typeof SECRET_SRC[k], 'string');
});
