// 業務流程員：照看板卡跑寫入測試，一個指令做完（契約_員工skill腳本化.md）。
// 讀卡 → 找出要跑的測試、模組代碼 → run_locked 拿鎖跑 → 整理通過／失敗與報告路徑，印成可直接當卡片 summary 的一段字。
//
//   node skills/run-flow-card/run.mjs --card=t_xxxxxxxx
//   node skills/run-flow-card/run.mjs --tests="tests/specs/_api/IPAM/01_固網.api.spec.ts" [--scope=ipamFixed]   （沒有卡時直接指定）
//   --handoff-out=<檔>：另把通過數、失敗清單、失敗特徵寫成 JSON（給 scripts/flow 固定流程用）
//
// 卡片內文：寫出測試路徑（tests/... 開頭，一支檔或一個資料夾，可多個）；「模組代碼：xxx」可省略，會照測試資料夾推斷。
// 結束碼：0＝測試有跑完（不管紅綠，紅的交缺陷員）；2＝卡片格式不對或測試沒跑起來（訊息說缺什麼）。
import { spawnSync } from 'node:child_process';
import { errorSig, findKnown, loadKnown, summarizeReport } from '../lib/known_failures.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { hermesBin } from '../lib/hermes_paths.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { findTest } from '../lib/test_path.mjs';

const HERMES = hermesBin();
// 測試資料夾（中文）→ 模組代碼（例：資產管理 → assetsmanager）
// 資料夾名→模組代碼（對 系統知識/索引.md 標題；11-25 系統設定沒對到，卡片直接拒跑）
const SCOPE_OF = { 資產管理: 'assetsmanager', IPAM: 'ipamFixed', 系統設定: 'basicsetting', FW規則檢視: 'fwaudit', 資產組態與風險: 'gcb', 弱點管理: 'vms', RAS連線查閱: 'vpnaudit' };

const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
// 報錯時也印一段可照抄的 summary：11-10 自測6 業務流程員拿到錯誤後自己挑測試、自己下指令，排到別人的鎖
const fail = (msg) => {
  console.error(`[run-flow-card] ${msg}`);
  console.log(`\n===== 卡片 summary（照抄，然後結卡；不要自己挑測試、不要自己下指令）=====\n沒跑：${msg}。請總管把測試路徑（tests/... 開頭）寫進卡片內文後重開一張卡。`);
  process.exit(2);
};

let text = '';
const card = arg('card');
if (card) {
  const r = spawnSync(HERMES, ['kanban', 'show', card, '--json'], { windowsHide: true, encoding: 'utf8' });
  if (r.status) fail(`讀不到卡 ${card}：${(r.stderr || r.stdout).trim()}`);
  let j;
  try { j = JSON.parse(r.stdout); } catch { fail(`卡 ${card} 的內容讀不懂`); }
  const t = j.task || j;
  text = `${t.title || ''}\n${t.body || ''}`;
} else if (arg('tests')) {
  text = arg('tests');
} else {
  fail('要帶 --card=<卡號>（或沒有卡時 --tests="<測試路徑>"）');
}

// 測試路徑：tests/ 開頭、到空白或標點為止；只留真的存在的
const extractTests = (s) => [...new Set((s.match(/tests\/[^\s`'"，、。；（）()\]]+/g) || []).map((p) => p.replace(/[.,:;]+$/, '')))]
  // 可帶行號（tests/…spec.ts:206＝只跑那一個測試；辦公室選單一流程開的單會這樣寫，11-18 實測沒跑）：檢查存在時去掉行號，跑的時候保留
  // 舊路徑（測試搬家、改名）照檔名找（lib/test_path.mjs）；找不到的丟掉
  .map((p) => findTest(p)).filter(Boolean);

// 若內文有明確「測試：...」行，優先用該行；否則搜尋全文
const explicitMatch = text.match(/(?:^|\n)\s*測試[：:]\s*(.+)/);
const tests = (explicitMatch ? extractTests(explicitMatch[1]) : []).length
  ? extractTests(explicitMatch[1])
  : extractTests(text);
if (!tests.length) fail('卡片內文沒寫測試路徑（要有 tests/... 開頭、存在的檔案或資料夾）');

const folders = new Set(tests.map((p) => p.split('/').find((seg) => SCOPE_OF[seg] || seg.startsWith('IPAM'))).filter(Boolean));
const scope = arg('scope') || text.match(/模組代碼[：:]\s*([A-Za-z]+)/)?.[1]
  || (folders.size === 1 ? SCOPE_OF[[...folders][0]] || ([...folders][0].startsWith('IPAM') ? 'ipamFixed' : undefined) : undefined);
if (!scope) fail(`看不出模組代碼（測試跨了 ${[...folders].join('、') || '不認得的資料夾'}）；卡片請寫「模組代碼：<代碼>」`);

// trace 只留失敗的；例外：含 test.fail() 的檔（缺陷重現），缺陷還在＝「如預期失敗」，Playwright 算通過、retain-on-failure 會丟掉 trace
// → 照舊全錄（還在要有證據；同 scripts/round/retest_run.mjs）
const srcOf = (p) => {
  const f = path.join(ROOT, p.replace(/:\d+$/, ''));
  try {
    if (!fs.statSync(f).isDirectory()) return fs.readFileSync(f, 'utf8');
    return fs.readdirSync(f, { recursive: true }).filter((x) => /\.spec\.[cm]?[jt]s$/.test(x)).map((x) => fs.readFileSync(path.join(f, x), 'utf8')).join('\n');
  } catch { return ''; }
};
const traceMode = tests.some((t) => /\btest\.fail\(/.test(srcOf(t))) ? 'on' : 'retain-on-failure';
const out = `test-results/card_${card || 'manual'}_${Date.now()}`;
const json = path.join(out, 'results.json');
console.log(`[run-flow-card] 模組 ${scope}｜${tests.join('、')}`);
const run = spawnSync(process.execPath, [
  'scripts/jobs/run_locked.mjs', `--scope=${scope}`, `--purpose=業務流程員 ${card || '手動'}`,
  // trace 只留失敗的：--trace=on 讓 22_報表排程批量刪除 從 18 秒變 4.3 分，寫測試流程的 AI 跑兩支就撞終端機 600 秒（11-26）
  // --env=K=V 照帶給 run_locked（篩選測試的 FILTER_PAGES、FILTER_MODULE，11-18）
  '--env=API_MONITOR_ENABLED=false', ...process.argv.slice(2).filter((a) => a.startsWith('--env=')), `--env=PLAYWRIGHT_JSON_OUTPUT_NAME=${json}`,
  '--', 'npx', 'playwright', 'test', ...tests, '--project=agents-trial', '--workers=1', '--reporter=list,json', `--trace=${traceMode}`, `--output=${out}`, ...(process.argv.includes('--headed') ? ['--headed'] : []), ...(arg('grep') ? [`--grep=${arg('grep')}`] : []), // 只跑某條流程（11-20） // 看畫面（11-17）
], { windowsHide: true, cwd: ROOT, stdio: 'inherit' });

// 看畫面時篩選畫面版開的常駐 Chrome（篩選.ui.spec.ts headedPage）：跑完關掉
const headedPid = paths.state('headed_chrome.pid');
if (fs.existsSync(headedPid)) {
  try { spawnSync('taskkill', ['/PID', fs.readFileSync(headedPid, 'utf8').trim(), '/T', '/F'], { windowsHide: true }); } catch { /* 已經關了 */ }
  fs.rmSync(headedPid, { force: true });
}

const file = path.join(ROOT, json);
if (!fs.existsSync(file)) fail(`測試沒跑起來（結束碼 ${run.status}），沒有 ${json}；看上面的輸出`);
const rep = JSON.parse(fs.readFileSync(file, 'utf8'));
const st = rep.stats || {};
// failed／failedSig 同順序（錯誤特徵，比對已知缺陷用）；11-24 使用者：登入（setup）不算進通過、略過照原因分組
// 11-27 契約乙 D：test.fail 如預期失敗（斷言不符）＝已知缺陷還在 → knownStill，不算通過；測試記的「待人判斷」→ observations
// （判斷邏輯在 scripts/lib/known_failures.mjs summarizeReport，有單元測試）
const { failed, failedSig, failedBasis, knownStill, observations, passed, skipReasons } = summarizeReport(rep);
// 已知缺陷還在要回寫 Notion，得先知道是哪一筆：對照表沒有的，用 test.fail 說明裡的 Notion 標題去 Bug Tracker 找「標題完全一樣」的那筆
if (knownStill.length) {
  const known = loadKnown();
  const need = knownStill.filter((x) => x.note && !findKnown(known, x.line) && !Object.values(known).some((e) => e.title === x.note));
  if (need.length) {
    const r = spawnSync(process.execPath, ['scripts/notion/bug_tracker.mjs', 'search', `--q=${[...new Set(need.map((x) => x.note))].join('|')}`, '--json'], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 120000 });
    let rows = [];
    try { rows = JSON.parse(r.stdout); } catch { /* 讀不到 Notion：不回寫，結果會寫「沒對到 Notion 那筆」 */ }
    for (const x of need) { const hit = rows.find((b) => b.title === x.note); if (hit) x.bug = { id: String(hit.id).replace(/-/g, ''), title: hit.title }; }
  }
}
// 整支檔載入失敗、beforeAll 掛掉、Playwright 全域錯誤：單項都不是 unexpected，以前會變「通過 0、失敗 0」→ 工單收成完成（11-12 Critic）
const globalErrs = (rep.errors || []).map((e) => e.message || String(e)).filter(Boolean);
if (globalErrs.length || !((st.expected ?? 0) + (st.unexpected ?? 0) + (st.flaky ?? 0))) {
  const firstErr = (globalErrs[0] || '').replace(/\x1b\[[0-9;]*m/g, '').split('\n')[0].slice(0, 150);
  failed.push(`整支沒跑起來：${tests.map((t) => path.basename(t)).join('、')}（${firstErr || `通過 0、失敗 0，結束碼 ${run.status}`}）`);
  failedSig.push(errorSig(globalErrs[0] || 'no tests ran'));
  failedBasis.push('');
}

const summary = [
  `跑 ${tests.join('、')}（模組 ${scope}，有拿鎖）：通過 ${passed}、失敗 ${Math.max(st.unexpected ?? 0, failed.length)}${knownStill.length ? `、已知缺陷還在 ${knownStill.length}` : ''}${st.flaky ? `、不穩 ${st.flaky}` : ''}${st.skipped ? `、略過 ${st.skipped}` : ''}，${Math.round((st.duration || 0) / 1000)} 秒。`,
  ...(failed.length ? ['失敗：', ...failed.map((f) => `- ${f}`)] : []),
  ...(knownStill.length ? ['已知缺陷還在（test.fail 如預期失敗）：', ...knownStill.map((x) => `- ${x.line}${x.note ? `：「${x.note}」` : ''}`)] : []),
  ...(observations.length ? ['待人判斷（測試記下、沒寫成斷言）：', ...observations.slice(0, 10).map((o) => `- ${o.line}：${o.note}`)] : []),
  ...(skipReasons.length ? ['略過原因：', ...skipReasons.slice(0, 5).map((x) => `- ${x.reason}（${x.n} 項）`)] : []),
  `報告：${json}${failed.length || knownStill.length ? `；trace 在 ${out}/` : ''}`, // 只留失敗的 trace：全綠時資料夾裡沒有 trace，不寫
].join('\n');

// 有失敗：寫一份交接檔，由 scripts/jobs/job_closer.mjs 開卡給缺陷員（11-11 自測11、12：靠業務流程員記得，一次開了一次沒開；
// 自測13：Hermes 不准員工環境裡的程式用 CLI 開卡，所以交給跑在 Hermes 外面的 job_closer）。
let defectNote = '';
if (failed.length && card) {
  const jobId = text.match(/工單[：:]\s*([0-9a-f-]{32,36})/)?.[1];
  const handoff = {
    card,
    failed, failedSig, // 比對已知失敗（Notion 缺陷的對應測試＋失敗特徵），全是已知就不開缺陷員卡
    trace: out,
    title: `分類失敗：${tests.map((t) => path.basename(t)).join('、')}`.slice(0, 80),
    body: [
      ...(jobId ? [`工單：${jobId}`] : []),
      `來源：業務流程員卡 ${card} 的失敗`,
      '要做什麼：失敗分類與查重（Notion Bug Tracker 已有的不要重開），回寫最後驗證',
      `模組代碼：${scope}`,
      summary,
    ].join('\n'),
  };
  const dir = paths.state('defect_handoff');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${card}.json`), JSON.stringify(handoff, null, 1), 'utf8');
  defectNote = '\n失敗交 job_closer 判斷：已知缺陷直接回寫 Notion 最後驗證，新的才開缺陷員卡；不用自己開。';
}
// 固定流程（scripts/flow，D38）沒有看板卡：結果直接寫成 JSON 給流程下一步，不經 job_closer
if (arg('handoff-out')) {
  const f = path.resolve(ROOT, arg('handoff-out'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  // grep：只跑部分測試時寫出來（寫測試流程要確認 AI 跑的是整支，才沿用結果不重跑，11-26）
  fs.writeFileSync(f, JSON.stringify({ tests, scope, grep: arg('grep') || '', passed, skipped: st.skipped ?? 0, skipReasons, failed, failedSig, failedBasis, knownStill, observations, trace: out, report: json, summary }, null, 1), 'utf8');
}
console.log('\n===== 卡片 summary（照抄）=====\n' + summary + defectNote);
process.exit(0);
