// AI 節點載入 skill（12-02）：不叫真的 AI，只驗 skill 文字怎麼拼、節點用到的 skill 都在。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { skillText, withSkill } from './ask_ai.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('skillText：去掉 frontmatter；找不到 skill 直接丟錯', () => {
  const t = skillText('analyze-failure');
  assert.ok(!t.startsWith('---'));
  assert.match(t, /^# analyze-failure/);
  assert.throws(() => skillText('沒有這個skill'), /找不到 skill/);
});

test('withSkill：skill 在前、原問題在後；沒給 skill 原樣回', () => {
  const p = withSkill('問題第一行\n格式', 'retest-issue');
  assert.ok(p.indexOf('# retest-issue') < p.indexOf('問題第一行'));
  assert.equal(withSkill('原樣', ''), '原樣');
});

test('每個 AI 節點用到的 skill 都存在（寫錯名字跑到一半才爆）', () => {
  const files = ['scripts/flow/analyze_fail.mjs', 'scripts/flow/issue_retest.mjs', 'scripts/flow/doc_compare.mjs', 'scripts/flow/write_chat.mjs', 'scripts/flow/write_test.mjs', 'scripts/doc_probe.mjs'];
  const used = new Set();
  for (const f of files) for (const m of fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/skill: '([\w-]+)'/g)) used.add(m[1]);
  assert.deepEqual([...used].sort(), ['analyze-failure', 'compare-doc', 'retest-issue', 'write-chat', 'write-flow-test']);
  for (const s of used) assert.ok(skillText(s).length > 200, s);
});
