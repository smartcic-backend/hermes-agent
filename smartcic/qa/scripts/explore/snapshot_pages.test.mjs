// 拍畫面頁面清單的驗證：node scripts/explore/snapshot_pages.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { pickPages, snapshotPages } from './snapshot_pages.mjs';

const LIST = '# 註解\n/vms/#/a\n# /gcb/#/paused   ← 暫停\n/tgipwebui/#/x\n';
const EXCL = '# 說明\nexclude tgipwebui 範圍外\nexclude /fwaudit/#/applicationUpload 上傳類\ndeep-skip /vms/#/a 只做唯讀\n';

test('目錄的頁（含探索排除的單頁）也要拍', () => {
  const p = pickPages(LIST, ['/fwaudit/#/applicationUpload', '/basicsetting/#/membermanager'], EXCL);
  assert.ok(p.includes('/fwaudit/#/applicationUpload'));
  assert.ok(p.includes('/basicsetting/#/membermanager'));
});
test('清單的頁、註解行照拍；重複只留一個', () => {
  const p = pickPages(LIST, ['/vms/#/a'], EXCL);
  assert.ok(p.includes('/gcb/#/paused'));
  assert.equal(p.filter((u) => u === '/vms/#/a').length, 1);
});
test('整個模組排除的（範圍外）不拍', () => {
  assert.ok(!pickPages(LIST, ['/tgipwebui/#/y'], EXCL).some((u) => u.startsWith('/tgipwebui/')));
});
test('--only 只留網址含那段的', () => {
  assert.deepEqual(pickPages(LIST, ['/fwaudit/#/applicationUpload'], EXCL, 'FWAUDIT'), ['/fwaudit/#/applicationUpload']);
});
test('--only 給完整網址＝只拍那一頁，不連到開頭一樣的別頁（11-27 P5）', () => {
  assert.deepEqual(pickPages(['/vms/#/a', '/vms/#/ab', '/gcb/#/x/vms/#/a'].join('\n'), [], EXCL, '/vms/#/a'), ['/vms/#/a']);
});
test('實際檔案：協辨單上傳、系統設定 5 頁、離線更新都在；沒有範圍外模組', async () => {
  const p = await snapshotPages();
  for (const u of ['/fwaudit/#/applicationUpload', '/gcb/#/offlineUpload', '/vms/#/uploadFile', '/vms/#/levelSplit', '/basicsetting/#/membermanager', '/basicsetting/#/SysParamsManage', '/ipamMobile/#/sdAllocate'])
    assert.ok(p.includes(u), `少了 ${u}`);
  assert.ok(!p.some((u) => /^\/(tgipwebui|dataplatform)\//.test(u)));
});
test('--only 給完整網址（含 #）＝只拍那一頁，不會連到網址開頭一樣的別頁；逗號分隔可給多頁', () => {
  const cat = ['/assetsmanager/#/assetsManager/userIpAllotment/apply', '/assetsmanager/#/assetsManager/userIpAllotment/applyHistory', '/assetsmanager/#/assetsManager/DataCenter'];
  assert.deepEqual(pickPages('', cat, EXCL, '/assetsmanager/#/assetsManager/userIpAllotment/apply'), [cat[0]]);
  assert.deepEqual(pickPages('', cat, EXCL, `${cat[0]},${cat[2]}`), [cat[0], cat[2]]);
});
