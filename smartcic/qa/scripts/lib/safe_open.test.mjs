// safe_open.mjs（上 .89 只開視窗的共用規則）的驗證：node --test scripts/lib/safe_open.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DANGER, OPEN_TEXT, SAFE_ICONS, safePick } from './safe_open.mjs';

// openCandidates 在瀏覽器裡算 safeIcon；這裡照同一條規則造假的候選
const cand = (text, icons = []) => ({ id: text || icons.join(','), text, icons, safeIcon: icons.some((c) => SAFE_ICONS.includes(c)), inRow: true });

test('複製在白名單：文字「複製」、只有複製圖示（el-icon-document-copy）都會點（契約戊 C2）', () => {
  assert.match('複製', OPEN_TEXT);
  assert.ok(SAFE_ICONS.includes('el-icon-document-copy'));
  const pick = safePick([cand('複製'), cand('', ['el-icon-document-copy'])]);
  assert.equal(pick.length, 2);
});

test('刪除仍不點：刪除、刪除已選、只有刪除圖示都不在挑出來的清單', () => {
  assert.match('刪除', DANGER);
  assert.match('刪除已選', DANGER);
  assert.ok(!SAFE_ICONS.includes('el-icon-delete'));
  const pick = safePick([cand('刪除'), cand('刪除已選'), cand('', ['el-icon-delete']), cand('複製後送出')]);
  assert.deepEqual(pick, []);
});

test('原本會點的照舊：新增、編輯圖示、檢視', () => {
  const pick = safePick([cand('新增'), cand('', ['el-icon-edit']), cand('檢視')]);
  assert.equal(pick.length, 3);
});
