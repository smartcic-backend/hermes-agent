// node --test scripts/seed/seed_answers.test.mjs：種子答案的筆數由種子資料算（12-11 取代 config/seed_answers.txt）
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEED_ANSWERS } from './seed_answers.mjs';

test('7 頁、筆數跟搬家前的 txt 一樣', () => {
  assert.deepEqual(SEED_ANSWERS.map((a) => [a.page, a.keyword, a.count]), [
    ['/gcb/#/templateManage', 'QA-SEED', 2], ['/gcb/#/orgManage', 'QA-SEED', 2], ['/gcb/#/gcbSchedule', 'QA-SEED', 2],
    ['/gcb/#/unauthorizedSoftwarePolicy', 'QA-SEED', 2], ['/gcb/#/alermSet', 'QA-SEED', 1],
    ['/ipamMobile/#/pool/privatePool', '100.66.0.0', 1], ['/ipamMobile/#/sdAllocate', 'QA-IPAM種子-SD', 3],
  ]);
  assert.equal(SEED_ANSWERS.find((a) => a.page === '/gcb/#/orgManage').itemSel, '.el-scrollbar__view > .box');
});
