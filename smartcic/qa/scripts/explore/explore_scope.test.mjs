// explore.mjs 範圍／鎖／結果文字（11-27 契約丙）：node --test scripts/explore/explore_scope.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { seedWithLock, newPageCandidates, scopeProgress, todoModules, layerNote, dataChangedWarning, makeOnlyHit, progressFiles, onlyProgressLines } from './explore_scope.mjs';

const SRC = fs.readFileSync(new URL('./explore.mjs', import.meta.url), 'utf8');

test('灌種子前先拿鎖、灌完放掉（P8）', async () => {
  const calls = [];
  const r = await seedWithLock({ acquire: async () => { calls.push('acquire'); return 'tok'; }, release: async (t) => calls.push(`release:${t}`), seed: async () => { calls.push('seed'); return { status: 0 }; } });
  assert.deepEqual(calls, ['acquire', 'seed', 'release:tok']);
  assert.equal(r.locked, true);
  assert.equal(r.result.status, 0);
});

test('拿不到鎖不灌種子', async () => {
  let seeded = false;
  const r = await seedWithLock({ acquire: async () => '', release: async () => {}, seed: async () => { seeded = true; } });
  assert.equal(seeded, false);
  assert.equal(r.locked, false);
});

test('灌種子丟錯也會放鎖；--no-lock 不拿鎖', async () => {
  let released = false;
  await assert.rejects(seedWithLock({ acquire: async () => 't', release: async () => { released = true; }, seed: async () => { throw new Error('x'); } }));
  assert.equal(released, true);
  let acquired = false;
  await seedWithLock({ noLock: true, acquire: async () => { acquired = true; return 't'; }, release: async () => {}, seed: async () => 1 });
  assert.equal(acquired, false);
});

test('explore.mjs 的 envAllows 灌種子走 seedWithLock（不再直接 spawnSync 種子）', () => {
  const body = SRC.slice(SRC.indexOf('async function envAllows('), SRC.indexOf('// onlyPage：只做這一頁'));
  assert.ok(body.length > 0, '找不到 async function envAllows');
  assert.match(body, /seedWithLock\(/);
  // 灌種子只能出現在 seedWithLock 的 seed 回呼裡（拿到鎖之後才跑）
  assert.equal(body.split('[SEEDS[m]]').length - 1, 1);
  assert.match(body, /seed: async \(\) => spawnSync\(process\.execPath, \[SEEDS\[m\]\]/);
});

test('--only 時新頁問題卡只含選到的頁、排除模組首頁', () => {
  const onlyHit = makeOnlyHit('/assetWeaknessList');
  const got = newPageCandidates(['/gcb/#/', '/gcb/#/assetWeaknessList', '/gcb/#/CPE', '/gcb/#/hasPom'], { pomPages: new Set(['/gcb/#/hasPom']), onlyHit });
  assert.deepEqual(got, ['/gcb/#/assetWeaknessList']);
  // 沒給 --only：全部新頁，但首頁照樣排除
  assert.deepEqual(newPageCandidates(['/gcb/#/', '/gcb/#/CPE'], { pomPages: new Set(), onlyHit: makeOnlyHit('') }), ['/gcb/#/CPE']);
  assert.match(SRC, /newPageCandidates\(s\?\.newPages/);
});

test('還沒完成清單只列 --only 範圍', () => {
  const onlyHit = makeOnlyHit('/assetWeaknessList');
  const p = { readonly: { done: ['/gcb/#/assetWeaknessList'], failed: [], todo: ['/gcb/#/CPE', '/gcb/#/gcbSchedule'], stale: [], dataGone: [] } };
  const s = scopeProgress(p, onlyHit);
  assert.deepEqual(s.readonly.done, ['/gcb/#/assetWeaknessList']);
  assert.deepEqual(s.readonly.todo, []);
  assert.deepEqual(todoModules(['gcb', 'vms'], { runModules: ['gcb'], scoped: true }), ['gcb']);
  assert.deepEqual(todoModules(['gcb', 'vms'], { runModules: ['gcb'], scoped: false }), ['gcb', 'vms']);
  assert.match(SRC, /scopeProgress\(/);
});

test('點進去送出 0 頁不印「改過資料」、結果寫只做唯讀', () => {
  assert.equal(dataChangedWarning(0), '');
  assert.match(dataChangedWarning(2), /改過資料/);
  assert.match(layerNote({ doReadonly: true, doDeep: true, deepRan: 0, deepSkipped: ['資產弱點修補'] }), /^只做唯讀：點進去送出 0 頁（資產弱點修補 標「只做唯讀」/);
  assert.equal(layerNote({ doReadonly: true, doDeep: true, deepRan: 3 }), '唯讀＋點進去送出 3 頁');
  assert.equal(layerNote({ doReadonly: true, doDeep: false, deepRan: 0 }), '只做唯讀（--readonly）');
  assert.doesNotMatch(SRC, /if \(DO_DEEP\) console\.log\('\\n⚠️ 點進去送出那一層改過資料/);
  assert.match(SRC, /dataChangedWarning\(deepRan\)/);
});

test('有 --round-dir 時即時進度另寫一份到這輪資料夾（P13）', () => {
  assert.deepEqual(progressFiles({ out: 'O', roundDir: '', join: path.posix.join }), ['O/即時進度.md']);
  assert.deepEqual(progressFiles({ out: 'O', roundDir: 'R', join: path.posix.join }), ['O/即時進度.md', 'R/1E_探索即測試/即時進度.md']);
});

test('--only 的即時進度只列選到的頁', () => {
  const lines = onlyProgressLines([{ module: 'gcb', page: '/gcb/#/assetWeaknessList', name: '資產弱點修補', canDeep: false }], () => ({ pages: { '/gcb/#/assetWeaknessList': { readonly: { status: 'done' } } } }));
  const txt = lines.join('\n');
  assert.match(txt, /只看這次選的 1 頁/);
  assert.match(txt, /唯讀　　　 ✅ 做完/);
  assert.match(txt, /不做（只做唯讀的頁）/);
  assert.doesNotMatch(txt, /CPE/);
});
