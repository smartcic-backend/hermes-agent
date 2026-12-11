// run_round.mjs 的驗證：node --test scripts/round/run_round.test.mjs
// 外部動作全換假的（不連 .89、不跑 Playwright、不灌種子），只驗：跑哪些步驟、順序、參數、拿鎖、印的字。
// 鎖的那個案例用真的 env_lock.mjs（暫存鎖檔）：body 丟錯也會放鎖、拿不到鎖整輪停且不跑 body（舊 env_lock.test ⑭ 驗 ps1 版的同一件事）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parseArgs, realDeps, runRound } from './run_round.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'run-round-'));
let n = 0;

function fakeDeps({ seedFail = {}, lockFail = '', http = 200, flowMods = ['assetsmanager', 'ipamFixed', 'ipamMobile'], stats = { expected: 3, unexpected: 1, flaky: 0, skipped: 0 } } = {}) {
  const calls = [], lines = [], locks = [];
  const d = {
    log: (s) => lines.push(s),
    now: () => new Date(2026, 11, 1, 9, 5, 7),
    baseUrl: () => 'http://aut',
    hasNotionToken: () => true,
    httpCheck: async (url) => { calls.push(['http', url]); if (http !== 200) throw new Error('連不上'); return 200; },
    flowModules: () => flowMods,
    node: (args, o = {}) => { calls.push(['node', ...args, o.env?.QA_ENV_LOCK ? `鎖=${o.env.QA_ENV_LOCK}` : '']); return seedFail[args[0]] ?? 0; },
    playwright: (args, o) => {
      calls.push(['pw', ...args.filter((a) => !a.startsWith('--output=') && !a.startsWith('--reporter')), o.env.QA_ENV_LOCK ? '有鎖' : '沒鎖', o.env.FILTER_IPAM || '', o.env.API_MONITOR_ENABLED || '']);
      fs.mkdirSync(path.dirname(o.env.PLAYWRIGHT_JSON_OUTPUT_FILE), { recursive: true });
      fs.writeFileSync(o.env.PLAYWRIGHT_JSON_OUTPUT_FILE, JSON.stringify({ stats }));
      return 0;
    },
    lockAcquire: (purpose, scope) => { locks.push(`拿 ${purpose}@${scope || '整台'}`); return purpose === lockFail ? null : `tok-${locks.length}`; },
    lockRelease: (t) => { locks.push(`放 ${t}`); return 0; },
  };
  return { d, calls, lines, locks };
}
const outDir = () => path.join(tmp, `r${++n}`);
const scripts = (calls) => calls.filter((c) => c[0] === 'node').map((c) => path.basename(c[1], '.mjs'));

test('參數：--x、--x=v、PowerShell 的 -X v 都認得；-OnlyExploreTest 帶出 exploreTest；看不懂的擋', () => {
  assert.deepEqual(parseArgs(['-ExploreTest', '-Modules', 'assetsmanager,ipamFixed', '-NoDocs', '-Fresh', '-OutDir', 'reports\\x']),
    { workers: 5, modules: ['assetsmanager', 'ipamFixed'], exploreTest: true, noDocs: true, fresh: true, outDir: 'reports\\x' });
  assert.deepEqual(parseArgs(['--workers=1', '--modules=vms', '--modules=gcb', '--only-explore-test']), { workers: 1, modules: ['vms', 'gcb'], onlyExploreTest: true, exploreTest: true });
  assert.throws(() => parseArgs(['--nope']), /不認得/);
  assert.throws(() => parseArgs(['--workers=0']), /正整數/);
  assert.throws(() => parseArgs(['abc']), /看不懂/);
});

test('整輪（沒帶參數）：種子 → 業務流程 → 冒煙 → 篩選 → 專門 → 快照 → 文件比對 → 跟上一輪比 → 回寫 → 總報告', async () => {
  const { d, calls, lines, locks } = fakeDeps();
  const out = outDir();
  assert.equal(await runRound({ ...parseArgs([]), outDir: out }, d), 0);
  assert.equal(lines[0], `[0] 報告資料夾 ${out}`);
  assert.deepEqual(calls[0], ['http', 'http://aut/login']);
  assert.deepEqual(scripts(calls), ['seed_basicsetting', 'seed_syscode', 'seed_asset', 'seed_asset', 'seed_vms', 'seed_fwaudit', 'seed_vpnaudit', 'seed_ipam', 'check_seed_state', 'api_coverage',
    'page_snapshot', 'diff_pages', 'doc_check', 'compare_rounds', 'notion_writeback', 'round_report']);
  const pw = calls.filter((c) => c[0] === 'pw');
  assert.deepEqual(pw.map((c) => c.slice(1)), [
    ['test', '--project=agents-trial', '_flow', '_api', '--trace=on', '--workers=1', '有鎖', '', 'false'],
    ['test', '--project=agents-trial', '_pom_smoke', '--workers=5', '沒鎖', '', ''],
    ['test', '--project=agents-trial', '_data', '--workers=5', '沒鎖', 'skip', ''],
    ['test', '--project=agents-trial', '_data', '--workers=1', '沒鎖', 'only', ''],
    ['test', '--project=agents-trial', '[\\\\/]_匯入[\\\\/]', '[\\\\/]查詢與報表[\\\\/]', '[\\\\/]資產盤點[\\\\/]', '--workers=5', '沒鎖', '', ''],
  ]);
  // 種子各拿各的模組鎖、業務流程鎖整台；每把都有放
  assert.deepEqual(locks.filter((l) => l.startsWith('拿')), ['拿 種子（共用）@basicsetting', '拿 種子（資產管理）@assetsmanager', '拿 種子（弱點管理）@vms', '拿 種子（FW規則檢視）@fwaudit', '拿 種子（RAS連線查閱）@vpnaudit', '拿 種子（IPAM）@ipamFixed', '拿 業務流程@整台']);
  assert.equal(locks.filter((l) => l.startsWith('放')).length, 7);
  // 種子在鎖裡跑（子程序拿得到 QA_ENV_LOCK）；鎖外的不帶
  assert.match(calls.find((c) => c[1] === 'scripts/seed/seed_ipam.mjs').at(-1), /^鎖=tok-/);
  assert.equal(calls.find((c) => c[1] === 'scripts/explore/page_snapshot.mjs').at(-1), '');
  assert.ok(lines.some((l) => /^\[3b\] 3b_業務流程 結束 09:05：通過 3、失敗 1、不穩 0、跳過 0$/.test(l)));
  assert.equal(lines.at(-1), `完成。報告在 ${path.join(out, '報告.html')}`);
});

test('每個階段先印「[代號] 名稱 開始 時:分」：檢查系統、等環境鎖、補種子、核對種子都要讓辦公室看得到現在在做什麼', async () => {
  const { d, lines } = fakeDeps();
  assert.equal(await runRound({ ...parseArgs(['--modules=assetsmanager']), outDir: outDir() }, d), 0);
  const STEP_RE = /^\[([\p{L}\p{N}_.]+)\]\s+(.+?)\s+開始\s+(\d{1,2}:\d{2})/u; // office_view.mjs 認的格式
  const steps = lines.map((l) => l.match(STEP_RE)).filter(Boolean).map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(steps.slice(0, 6), ['0 檢查系統', '鎖 等環境鎖：種子（共用）', '0.5 種子資料', '鎖 等環境鎖：種子（資產管理）', '0.5 補種子：資產管理', '鎖 等環境鎖：業務流程']);
  assert.ok(steps.includes('3a 核對種子'));
  // 等鎖的那行一定在拿鎖之前印（拿不到會卡到 4 小時，畫面要停在這行）
  assert.ok(lines.indexOf(`[鎖] 等環境鎖：種子（共用） 開始 09:05`) < lines.indexOf('[0.5] 種子資料 開始 09:05'));
});

test('只測資產管理（測試資產管理.cmd 那行）：業務流程只挑資產管理、探索即測試帶模組＋--redo=all、頁面物件只產資產管理、-NoDocs 收在業務流程', async () => {
  const { d, calls, lines, locks } = fakeDeps();
  const out = outDir();
  assert.equal(await runRound({ ...parseArgs(['-ExploreTest', '-Modules', 'assetsmanager', '-NoDocs', '-Fresh']), outDir: out }, d), 0);
  assert.deepEqual(scripts(calls), ['seed_basicsetting', 'seed_asset', 'seed_asset', 'check_seed_state', 'api_coverage', 'prep_materials', 'explore', 'regen_pom', 'regen_pom']);
  const pw = calls.filter((c) => c[0] === 'pw').map((c) => c.slice(3, -3).join(' '));
  assert.deepEqual(pw, ['_flow[\\\\/].*資產管理 _api[\\\\/].*資產管理 --trace=on --workers=1', '[\\\\/]_匯入[\\\\/] [\\\\/]查詢與報表[\\\\/] [\\\\/]資產盤點[\\\\/] --workers=5']);
  const ex = calls.find((c) => c[1] === 'scripts/explore/explore.mjs');
  assert.deepEqual(ex.slice(2, 6), ['--parallel=7', '--module=assetsmanager', '--redo=all', `--round-dir=${out}`]);
  assert.ok(calls.filter((c) => c[1] === 'scripts/pom-gen/regen_pom.mjs').every((c) => c.includes('--only=/assetsmanager/')));
  // 只有一個模組：業務流程、探索準備用模組鎖
  assert.ok(locks.includes('拿 業務流程@assetsmanager') && locks.includes('拿 探索即測試準備@assetsmanager'));
  assert.ok(lines.includes('[1E] 探索即測試沒產出結果，看 ' + path.join(out, '1E_探索即測試.log')));
  assert.equal(lines.at(-1), `完成（-NoDocs：跑到業務流程就結束）。報告在 ${out}`);
});

test('模組沒有業務流程測試：業務流程跳過、不重產頁面物件；種子核對沒過：業務流程不跑、標環境不符', async () => {
  let f = fakeDeps();
  await runRound({ ...parseArgs(['--modules=vms', '--explore-test', '--no-docs']), outDir: outDir() }, f.d);
  assert.ok(f.lines.includes('[3b] vms 沒有業務流程測試，跳過'));
  assert.ok(f.lines.includes('[1F] vms 沒有業務流程測試，不重產頁面物件'));
  assert.equal(f.calls.filter((c) => c[0] === 'pw').length, 0);
  f = fakeDeps({ seedFail: { 'scripts/seed/check_seed_state.mjs': 1 } });
  await runRound({ ...parseArgs(['--modules=assetsmanager', '--no-docs', '--skip-old']), outDir: outDir() }, f.d);
  assert.ok(f.lines.some((l) => l.startsWith('[3b] 環境不符')));
  assert.equal(f.calls.filter((c) => c[0] === 'pw').length, 0);
});

test('系統沒回應：結束碼 1，什麼都不跑；拿不到鎖：結束碼 1，鎖裡的不跑、後面也不跑', async () => {
  let f = fakeDeps({ http: 500 });
  assert.equal(await runRound({ ...parseArgs([]), outDir: outDir() }, f.d), 1);
  assert.equal(scripts(f.calls).length, 0);
  assert.match(f.lines.at(-1), /系統沒有回應/);
  f = fakeDeps({ lockFail: '種子（資產管理）' });
  assert.equal(await runRound({ ...parseArgs([]), outDir: outDir() }, f.d), 1);
  assert.deepEqual(scripts(f.calls), ['seed_basicsetting', 'seed_syscode']);
  assert.match(f.lines.at(-1), /等不到環境鎖，停止（種子（資產管理））/);
});

test('真的環境鎖：步驟丟錯也會放鎖；別人拿著（別台主機）等不到就停、不跑鎖裡的', async () => {
  const lock = path.join(tmp, 'env-lock.json');
  const keep = { f: process.env.ENV_LOCK_FILE, w: process.env.ENV_LOCK_WAIT_MIN, p: process.env.ENV_LOCK_POLL_MS };
  Object.assign(process.env, { ENV_LOCK_FILE: lock, ENV_LOCK_WAIT_MIN: '0.02', ENV_LOCK_POLL_MS: '100' });
  try {
    const { d } = fakeDeps();
    const real = { ...d, lockAcquire: realDeps.lockAcquire, lockRelease: realDeps.lockRelease };
    await assert.rejects(runRound({ ...parseArgs([]), outDir: outDir() }, { ...real, node: () => { throw new Error('boom'); } }), /boom/);
    assert.deepEqual(fs.readdirSync(tmp).filter((x) => x.startsWith('env-lock')), [], '丟錯後鎖檔要放掉');
    fs.writeFileSync(lock.replace(/\.json$/, '.basicsetting.json'), JSON.stringify({ owner: 'o', host: 'other-host', pid: 1, purpose: 'p', since: new Date().toISOString(), token: 'basicsetting~t' }));
    let ran = false;
    const r = await runRound({ ...parseArgs([]), outDir: outDir() }, { ...real, node: () => { ran = true; return 0; } });
    assert.equal(r, 1);
    assert.equal(ran, false);
  } finally {
    for (const [k, v] of [['ENV_LOCK_FILE', keep.f], ['ENV_LOCK_WAIT_MIN', keep.w], ['ENV_LOCK_POLL_MS', keep.p]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

test('TEST_BASE_URL 沒設：講設定有問題（不說系統掛了），也不去連線、不跑任何步驟', async () => {
  const { d, calls, lines } = fakeDeps();
  d.baseUrl = () => { throw new Error('缺環境變數 TEST_BASE_URL'); };
  assert.equal(await runRound({ ...parseArgs([]), outDir: outDir() }, d), 1);
  assert.ok(lines.some((l) => /設定有問題.*TEST_BASE_URL/.test(l)), lines.join('\n'));
  assert.ok(!lines.some((l) => /系統沒有回應/.test(l)));
  assert.deepEqual(calls, []);
});
