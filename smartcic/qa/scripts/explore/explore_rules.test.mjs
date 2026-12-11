// node --test scripts/explore/explore_rules.test.mjs：探索排程規則（以前在 config/explore_parallel.txt、explore_pilot.txt）
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupOf, ORDER_RULES, PILOTS, SPLIT } from './explore_rules.mjs';

test('分組跟模組鎖一致：IPAM 固網行網同組，其他各自一組', () => {
  assert.equal(groupOf('ipamFixed'), groupOf('ipamMobile'));
  assert.notEqual(groupOf('gcb'), groupOf('vms'));
});
test('順序、分線、代表頁照搬（12-11 搬家前的內容）', () => {
  assert.equal(ORDER_RULES.length, 5);
  assert.ok(ORDER_RULES.every((r) => r.first.startsWith('/fwaudit/#/') && r.after.startsWith('/fwaudit/#/') && r.why));
  assert.deepEqual(SPLIT, { assetsmanager: 5, gcb: 3 });
  assert.equal(PILOTS.length, 8);
  assert.equal(new Set(PILOTS.map((p) => p.page.split('/')[1])).size, 8, '一個模組一頁');
  assert.ok(PILOTS.find((p) => p.page === '/vms/#/reportManage').checks.has('date'));
});
