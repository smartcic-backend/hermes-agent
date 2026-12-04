import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scan, readBaseline, compare, RULES } from './check_layout.mjs';
import { ROOT, paths } from './lib/paths.mjs';
import { loadEnv, need } from './lib/env.mjs';

test('沒有新的路徑／設定檔違規（舊的記在 check_layout.baseline.json，只能變少）', () => {
  const { added, fixed } = compare(scan(), readBaseline());
  assert.deepEqual(added, [], `新違規——改法：\n${Object.entries(RULES).map(([k, v]) => `  ${k}：${v.fix}`).join('\n')}`);
  assert.deepEqual(fixed, [], '這些已經改好了，跑 node scripts/check_layout.mjs --update 把 baseline 縮小');
});

test('規則抓得到典型寫法、不誤抓註解', () => {
  const t = (r, s) => RULES[r].re.test(s);
  assert.ok(t('own-root', "const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');")); // layout-ok: 規則本身的測試範例
  assert.ok(t('state-literal', "path.join(ROOT, 'state', 'flows')"));
  assert.ok(t('state-literal', "'state/known_failures.json'"));
  assert.ok(!t('state-literal', "const s = state.flows;"));
  assert.ok(t('dotenv', "import dotenv from 'dotenv';"));
  assert.ok(t('machine-path', String.raw`r"C:\Users\x\PlaywrightAgent"`));
});

test('paths：預設在專案裡、環境變數每次重讀、舊變數照認', () => {
  const keep = { ...process.env };
  try {
    for (const k of ['QA_STATE_DIR', 'QA_STATE_ROOT', 'FLOW_STATE_DIR', 'QA_CACHE_DIR', 'QA_REPORTS_DIR']) delete process.env[k];
    assert.equal(paths.state('a'), path.join(ROOT, 'state', 'a'));
    assert.equal(paths.flows('x.log'), path.join(ROOT, 'state', 'flows', 'x.log'));
    assert.equal(paths.reports('2026-12-04'), path.join(ROOT, 'reports', '2026-12-04'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'paths-'));
    process.env.QA_STATE_DIR = tmp;
    assert.equal(paths.cache('c.json'), path.join(tmp, 'cache', 'c.json'));
    delete process.env.QA_STATE_DIR;
    process.env.QA_STATE_ROOT = tmp;
    assert.equal(paths.state('b'), path.join(tmp, 'state', 'b'));
    process.env.FLOW_STATE_DIR = path.join(tmp, 'f');
    assert.equal(paths.flows(), path.join(tmp, 'f'));
    assert.equal(paths.rel(paths.root('scripts', 'x.mjs')), 'scripts/x.mjs');
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k];
    Object.assign(process.env, keep);
  }
});

test('loadEnv：不蓋呼叫端已經設的值；need 講清楚缺哪個', () => {
  const env = { TEST_BASE_URL: 'http://caller/' };
  loadEnv({ env, platform: 'win32' });
  assert.equal(env.TEST_BASE_URL, 'http://caller/');
  assert.throws(() => need('QA_NOPE_X', {}), /缺環境變數 QA_NOPE_X/);
});
