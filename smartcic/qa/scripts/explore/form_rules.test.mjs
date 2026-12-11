// node --test scripts/explore/form_rules.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formValue, SEED_TAG } from './form_rules.mjs';

test('涵蓋搬家前 explore_form_values.json 的每一欄', () => {
  const u = { username: 'qa-user' };
  assert.equal(formValue('一級維運：', u), 'qa-user');
  assert.equal(formValue('* 設計人員', u), 'qa-user');
  assert.equal(formValue('設備類型', u), '實體設備');
  assert.equal(formValue('搜尋網段', u), '192.0.2.0');
  assert.equal(formValue('作業系統', u), SEED_TAG); // QA-SEED-Windows
  assert.equal(formValue('機房位置', u), SEED_TAG); // QA-SEED-機房A
  assert.equal(formValue('', u), null);
});
