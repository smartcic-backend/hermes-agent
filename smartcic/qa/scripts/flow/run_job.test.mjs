// run_job 硬砍接續（11-13 a9 H4：async 存檔被硬砍時最後一步沒存，重啟後從頭重跑測試）。
// 真的跑 run_job.mjs 子程序＋SQLite checkpoint；假依賴在 checkKnown（loadKnown）裡 process.exit 模擬被砍。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-kill-'));
const JOB = 'e'.repeat(32);
const deps = path.join(tmp, 'deps.mjs');
fs.writeFileSync(deps, `import fs from 'node:fs';
const log = (k) => fs.appendFileSync(${JSON.stringify(path.join(tmp, 'calls.txt'))}, k + String.fromCharCode(10));
export default {
  showJob: () => ({ 工單: '重測資產管理的網段', 背景: '', 頁面: '' }),
  updateJob: (id, f) => log('update ' + (f.status || '')),
  ensureFresh: (m) => ({ note: m }),
  matchJob: () => ({ rule: '重測功能', steps: ['業務流程員|x|tests/a.spec.ts'] }),
  runTests: () => { log('runTests'); return { tests: ['tests/a.spec.ts'], scope: 'assetsmanager', passed: 2, skipped: 0, failed: [], failedSig: [], trace: 't', report: 'r.json' }; },
  loadKnown: () => { if (process.env.KILL_IN_CHECK) process.exit(9); return {}; },
  report: () => {},
};
`);
const run = (env = {}) => spawnSync(process.execPath, [path.join(HERE, 'run_job.mjs'), `--job=${JOB}`], { encoding: 'utf8', env: { ...process.env, FLOW_STATE_DIR: tmp, FLOW_DEPS: deps, ...env } });

test('checkKnown 時被硬砍 → 重跑從 checkKnown 接續、測試只跑一次、工單完成', () => {
  const r1 = run({ KILL_IN_CHECK: '1' });
  assert.equal(r1.status, 9, r1.stderr + r1.stdout);
  const r2 = run();
  assert.equal(r2.status, 0, r2.stderr + r2.stdout);
  assert.match(r2.stdout, /接著上次做：從「checkKnown」開始/);
  const calls = fs.readFileSync(path.join(tmp, 'calls.txt'), 'utf8').trim().split('\n');
  assert.equal(calls.filter((c) => c === 'runTests').length, 1);
  assert.equal(calls.at(-1), 'update 完成');
});
