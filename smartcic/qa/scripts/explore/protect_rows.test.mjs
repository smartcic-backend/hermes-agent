// node --test scripts/explore/protect_rows.test.mjs：探索不動的資料列（admin 不能被刪、停用、編輯）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { protectPattern } from './protect_rows.mjs';

const CFG = '# 註解\n/basicsetting/#/membermanager admin\n\n/vms/#/other 別的字\n';

test('只管設定裡列的頁；沒列的頁回 null（其他頁照舊全部操作）', () => {
  assert.equal(protectPattern(CFG, '/assetsmanager/#/software'), null);
  assert.equal(protectPattern('', '/basicsetting/#/membermanager'), null);
  assert.ok(protectPattern(CFG, '/basicsetting/#/membermanager'));
  assert.ok(protectPattern(CFG, '/basicsetting/#/membermanager?x=1')); // 網址前綴
});

test('admin 那一列擋，其他帳號不擋；要整個詞，不誤擋 sysadmin／qa_admin', () => {
  const re = protectPattern(CFG, '/basicsetting/#/membermanager');
  for (const row of ['admin(danielhtlin) 啟用 編輯 刪除', 'ADMIN 管理者', '帳號 admin 啟用', 'x admin']) assert.ok(re.test(row), row);
  for (const row of ['qa_no_ipam QA沒有IPAM 啟用', 'sysadmin', 'qa_admin', 'administrator']) assert.ok(!re.test(row), row);
});

test('探索自己登入的帳號也算受保護（就算不叫 admin）', () => {
  const re = protectPattern(CFG, '/basicsetting/#/membermanager', 'qa_runner');
  assert.ok(re.test('qa_runner QA 啟用'));
  assert.ok(re.test('admin(x)'));
  assert.ok(!protectPattern(CFG, '/basicsetting/#/membermanager', '').test('qa_runner'));
});

test('帳號裡有正規式符號也不會壞', () => {
  const re = protectPattern(CFG, '/basicsetting/#/membermanager', 'a.b+c');
  assert.ok(re.test('a.b+c 啟用'));
  assert.ok(!re.test('aXb+c'));
});

test('實際設定檔：帳號管理的 admin 有被保護', () => {
  const re = protectPattern(fs.readFileSync(new URL('../../config/explore_protect.txt', import.meta.url), 'utf8'), '/basicsetting/#/membermanager');
  assert.ok(re?.test('admin(danielhtlin) 啟用'));
});
