import { flowDir, flowRel } from './flow_dir.mjs';
import { failSummary } from '../lib/fail_reason.mjs';
import { logExtra } from './flow_log.mjs';
// 固定流程：重測功能（D38 試點，專案管理/設計_固定流程.md「試點（M1）步驟表」）。
// 讀工單 → 補種子 → 跑測試（失敗的留 trace）→ 已知失敗比對（已知的回寫還在）→ 有新失敗時 AI 先看、給建議 → 回寫工單。
// 12-29 使用者：有新失敗就自動叫 AI 先看（suggest_fail.mjs，只給建議），工單一樣等人決定；人在辦公室按「照建議做」或自己選（decide_fail.mjs）。
//
//   import { buildRetest, defaultDeps } from './retest.mjs'
//   const g = buildRetest(deps, { checkpointer, interruptAfter })
//
// deps 可整包換掉（單元測試不碰 Notion、不跑 Playwright、不叫 Hermes）。
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { writeMeta, writeStatus } from './local_status.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { loadKnown } from '../lib/known_failures.mjs';
import { matchJob } from '../jobs/dispatch_table.mjs';
import { classify, render, NOT_RUN, NO_SEED, traceOf } from './fail_items.mjs';
import { askMismatch } from '../pom-gen/pom_mismatch.mjs';
import { onlyGrep } from './catalog.mjs';
import { ensureSeeds } from './seed_step.mjs';
import { autoFix, suggestAll, suggestDeps } from './suggest_fail.mjs';
import { 模組代碼表, 代碼of測試資料夾 } from '../lib/modules.mjs';
import { stepNames } from './flow_steps.mjs';
import { ROOT } from '../lib/paths.mjs';
export { ROOT };

export const RULES = ['重測功能', '指定測試路徑']; // 試點只收這兩條（其他工單結束碼 3、不動）
// 小指令（Notion 類）2 分逾時；跑測試另寫在 runTests：不設逾時（等鎖由 run_locked 管，最多 240 分；11-13 a9 驗證退件）
const node = (script, args) => spawnSync(process.execPath, [script, ...args], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 120000 });
const firstLine = (r) => (r.stdout || r.stderr || '').trim().split('\n')[0];

export const defaultDeps = {
  ...suggestDeps,
  showJob(id) {
    const r = node('scripts/jobs/job.mjs', ['show', `--id=${id}`, '--json']);
    if (r.status) throw new Error(`讀不到工單 ${id}：${(r.stderr || r.stdout).trim()}`);
    return JSON.parse(r.stdout);
  },
  updateJob(id, f) {
    writeStatus(id, f); // 本機先寫：畫面「進行中」讀這份，不等 Notion（11-17）
    const args = ['update', `--id=${id}`];
    for (const [k, v] of Object.entries(f)) if (v != null) args.push(`--${k}=${v}`);
    const r = node('scripts/jobs/job.mjs', args);
    if (r.status) throw new Error(`工單回寫失敗：${(r.stderr || r.stdout).trim()}`);
  },
  matchJob,
  // 輸出導到檔案、不經 pipe（整個模組回歸會超過 spawnSync 1MB 上限被砍，11-13 a9 驗證）；
  // 跑之前刪掉舊結果檔，--fresh 重跑時不會讀到上一次的（同上）
  runTests(tests, out, { headed, scope, env = [], grep = '' } = {}) {
    const f = path.resolve(ROOT, out);
    const log = f.replace(/\.json$/, '.log');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.rmSync(f, { force: true });
    const fd = fs.openSync(log, 'w');
    try {
      spawnSync(process.execPath, ['scripts/cards/run_flow_card.mjs', `--tests=${tests.join(' ')}`, `--handoff-out=${out}`, ...(headed ? ['--headed'] : []), ...(scope ? [`--scope=${scope}`] : []), ...(grep ? [`--grep=${grep}`] : []), ...env.map((e) => `--env=${e}`)], { windowsHide: true, cwd: ROOT, stdio: ['ignore', fd, fd] });
    } finally { fs.closeSync(fd); }
    if (!fs.existsSync(f)) throw new Error(`測試沒跑起來：${failSummary(fs.readFileSync(log, 'utf8'))}（完整輸出 ${path.relative(ROOT, log)}）`);
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  },
  loadKnown: () => loadKnown(),
  // 頁面物件跟畫面對不上（測試記了現場）→ 開「改版還是缺陷」問題卡，回卡號（12-15，scripts/pom-gen/pom_mismatch.mjs）
  askMismatch,
  bugVerify(args) { const r = node('scripts/notion/bug_verify.mjs', args); return { status: r.status, line: firstLine(r) }; },
  // ai_status：員工列顯示「正在做第幾步」；做完 done（11-13 第 5 步：固定流程沒有看板卡，辦公室看不到誰在做）
  report(step, s, phase) {
    const role = '業務流程員';
    const task = `${s.job?.工單 || s.jobId}（固定流程）`;
    if (phase === 'done') node('scripts/office/ai_status.mjs', ['done', `--role=${role}`, `--note=${task}：${s.status || '完成'}`]);
    else if (step === 'readJob') node('scripts/office/ai_status.mjs', ['start', `--role=${role}`, `--task=${task}`, `--total=${ORDER.length}`]);
    if (phase !== 'done') node('scripts/office/ai_status.mjs', ['step', `--role=${role}`, `--n=${ORDER.indexOf(step) + 1}`, `--name=${STEPS[step]}`, `--total=${ORDER.length}`]);
  },
};

// 辦公室畫面用：每步的中文名、誰在做（都是腳本）
// 失敗訊息有「瀏覽器／頁面被關閉」＝有人關了看畫面的視窗（Playwright：Target page, context or browser has been closed）
export const CLOSED_RE = /Target page, context or browser has been closed|Browser has been closed|browser has disconnected/i;
export function browserClosed(traceDir) {
  try { return CLOSED_RE.test(fs.readFileSync(path.resolve(ROOT, traceDir || '', 'results.json'), 'utf8')); } catch { return false; }
}

// 篩選畫面/<模組>/ 的每頁檔也要補（重跑失敗可能只剩這幾支，11-27 P18）
/** 這張工單要補哪些模組的種子（12-15）：背景「模組代碼」＞測試／探索的網址推的＞工單的模組欄 */
export function seedCodes(s) {
  const bg = s.job?.背景 || '';
  const fromBg = bg.match(/模組代碼[：:]\s*([A-Za-z,]+)/)?.[1]?.split(',') || [];
  const fromTests = (s.tests || []).map((t) => {
    const u = String(t).replace(/\\/g, '/');
    const folder = u.match(/tests\/specs\/_[a-z]+\/([^/]+)\//)?.[1];
    return u.match(/^\/([A-Za-z]+)\/#/)?.[1] || (folder ? 代碼of測試資料夾(folder) : '');
  });
  const MODULE_CODE = 模組代碼表();
  const fromJob = [].concat(s.job?.模組 || []).map((m) => MODULE_CODE[m] || '');
  return [...new Set([...fromBg, ...fromTests, ...fromJob].map((c) => c.trim()).filter(Boolean))];
}
export { NOT_RUN, NO_SEED };
export const STEPS = stepNames('重測／業務流程');  // 步驟表只有一份：flow_steps.json
const ORDER = Object.keys(STEPS);

// 主線的工單結果（純函式）：AI 分析做完一條也用這支重寫結果（analyze_fail.mjs）
const dirsOf = (tests) => [...new Set(tests.map((t) => path.posix.dirname(String(t).replace(/\\/g, '/')).replace(/^tests\/((?:_agents_trial|specs)\/)?/, '')))];
export function renderMain(s, ai = {}) {
  const dirs = dirsOf(s.tests || []);
  return render(s, ai, { head: [`跑了 ${s.tests.length} 支測試檔：${dirs.slice(0, 3).join('、')}${dirs.length > 3 ? ` 等 ${dirs.length} 個資料夾` : ''}（規則「${s.rule}」）`] });
}

const keep = (d) => Annotation({ reducer: (_, b) => b, default: () => d });
const State = Annotation.Root({
  jobId: keep(''),
  job: keep(null),
  rule: keep(''),
  tests: keep([]),
  run: keep(null),
  knownNotes: keep([]),
  newFails: keep([]), // { line, sig }
  items: keep(null), // fail_items.classify 的結果（checkKnown 做的）；有這個才走新格式結果、辦公室才有每條的按鈕
  suggest: keep({}), // AI 的建議 { 失敗的 key: 建議 }（12-29）
  suggestNote: keep(''),
  handled: keep({}), // 主線自己處理掉的失敗（測試壞了、已開單讓 AI 改）
  verified: keep({}), // 已知缺陷回寫的結果：{ 缺陷id: '「標題」還在' }
  aiCalls: keep(0),
  aiMs: keep(0),
  notes: keep([]),
  pomCards: keep({}), // 頁面物件對不上的現場 id → 問題卡號（12-15）
  seedNote: keep(''), // 篩選測試開跑前補種子（11-24）
  extra: keep({}), // 各流程自己的資料（模組、頁、報告路徑…）
  status: keep(''), // 完成｜等人決定｜失敗｜不收
  result: keep(''),
});

// 每步寫一行 state/flows/<工單>.jsonl：步驟、耗時、重點（驗證「被砍後不重跑」也看這個）
function logged(name, fn, logDir, d) {
  return async (s) => {
    const t0 = Date.now();
    // 讀工單那步做完才回報（才有工單名稱；11-13 實測員工列顯示成工單 id）
    if (name !== 'readJob') { try { d?.report?.(name, s, 'start'); } catch { /* 畫面回報失敗不影響流程 */ } }
    const out = await fn(s);
    if (name === 'readJob' && out?.status !== '不收') { try { d?.report?.(name, { ...s, ...out }, 'start'); } catch { /* 同上 */ } }
    if (name === 'close' && out?.status) { try { d?.report?.(name, { ...s, ...out }, 'done'); } catch { /* 同上 */ } }
    if (logDir && s.jobId) {
      fs.mkdirSync(logDir, { recursive: true });
      const brief = { step: name, ms: Date.now() - t0, at: new Date().toISOString(), ...(out?.status ? { status: out.status } : {}), ...logExtra(name, out) };
      fs.appendFileSync(path.join(logDir, `${s.jobId}.jsonl`), JSON.stringify(brief) + '\n', 'utf8');
    }
    return out;
  };
}

// variant（第二批，11-17）：探索幾頁、缺陷已修重測共用「已知比對 → 回寫工單」，只換掉這幾步：
//   readJob(s, d)：回 { job, rule, tests, ... } 或 { status, result }；runTests(s, d)：回 { run }（run 要有 failed、failedSig、trace、scope）或 { status, result }
//   close(s, d)：回 { status, result }（不給＝用重測功能的寫法）；render(s, ai)：純函式的工單結果（AI 分析後重寫用）；label：紀錄檔的流程名
export function buildRetest(deps = defaultDeps, { checkpointer, interruptAfter, logDir = flowDir(), variant } = {}) {
  const d = { ...defaultDeps, ...deps, logDir };

  // 開跑前補種子（11-24 篩選先做；12-15 使用者：很少直接跑一輪了，每種工單開頭都要檢查、補種子）：
  //   照工單推出模組（seedCodes），跑那些模組的種子腳本（拿鎖、已存在跳過、缺的補）
  async function seed(s) {
    const codes = seedCodes(s);
    if (!codes.length) return { seedNote: '推不出是哪個模組，沒補種子' };
    d.updateJob(s.jobId, { progress: `派工方式：固定流程（${s.rule}）；補 ${codes.join('、')} 的種子中` });
    const note = (d.ensureSeeds || ensureSeeds)(codes, { root: ROOT, logDir: path.join(logDir, `${s.jobId}_work`) }).note;
    // 補完要把進度換掉（12-15 使用者：已經在跑環境檢查了，進度還寫「補種子中」，看不出在跑什麼）
    d.updateJob(s.jobId, { progress: `派工方式：固定流程（${s.rule}）；種子補完（${note || '都在'}），開始${s.rule === '探索幾頁' ? `探索 ${(s.tests || []).length} 頁` : `跑 ${(s.tests || []).length} 支測試`}` });
    return { seedNote: note };
  }

  async function readJob(s) {
    if (variant?.readJob) return variant.readJob(s, d);
    const j = d.showJob(s.jobId);
    const m = d.matchJob({ title: j.工單, context: j.背景, page: j.頁面 });
    if (!RULES.includes(m.rule)) return { job: j, rule: m.rule || '', status: '不收', result: m.rule ? `規則「${m.rule}」還沒有固定流程` : m.why };
    let tests = [...new Set(m.steps.flatMap((st) => (st.split('|')[2] || '').split(/\s+/)).filter((p) => p.startsWith('tests/')))];
    // 背景「版本：API 版／畫面版」→ 只留 _api 或 _flow（11-17 使用者）
    const bg = j.背景 || ''
    if (/版本[：:]\s*API/.test(bg)) tests = tests.filter((p) => /[\\/]_api[\\/]/.test(p))
    else if (/版本[：:]\s*畫面/.test(bg)) tests = tests.filter((p) => /[\\/]_flow[\\/]/.test(p))
    if (!tests.length) return { job: j, rule: m.rule, status: '等人決定', result: `這個功能沒有${/API/.test(bg) ? ' API 版' : '畫面版'}的測試` };
    d.updateJob(s.jobId, { status: '處理中', owner: '業務流程員', progress: `派工方式：固定流程（${m.rule}）；跑 ${tests.length} 支測試中` });
    return { job: j, rule: m.rule, tests };
  }

  async function runTests(s) {
        if (variant?.runTests) { try { return await variant.runTests(s, d); } catch (e) { return { status: '失敗', result: `跑測試失敗：${e.message}` }; } }
    try {
      const headed = /看畫面[：:]\s*是/.test(s.job?.背景 || '');
      // 篩選測試（辦公室「篩選」頁籤，11-18）：背景寫「模組代碼：x」「篩選頁：a、b」→ 帶給 run-flow-card（_data 資料夾推不出模組）
      const bg = s.job?.背景 || '';
      const scope = bg.match(/模組代碼[：:]\s*([A-Za-z]+)/)?.[1];
      const fp = bg.match(/篩選頁[：:]\s*(.+)/)?.[1]?.trim();
      const env = [...(fp ? [`FILTER_PAGES=${fp}`] : []), ...(scope && /篩選\.(api|ui)\.spec/.test(s.tests.join(' ')) ? [`FILTER_MODULE=${scope}`] : [])];
      // 背景「只跑：F33」→ 只跑標題以流程代碼開頭的測試（同檔其他流程不跑）；代碼不只 F（IPAM P01，11-27）；
      // 「不篩標題：<檔名>」＝沒有代碼標題或已用行號限定的檔，grep 用檔名放行（open_job 業務流程、契約甲）
      const only = bg.match(/只跑[：:]\s*([A-Z]{1,2}\d+[a-z]?)/)?.[1];
      const loose = bg.match(/^不篩標題[：:](.*)$/m)?.[1]?.trim().split(/\s+/).filter(Boolean) || [];
      const run = d.runTests(s.tests, flowRel(`${s.jobId}_run.json`), { headed, scope, env, grep: only ? onlyGrep(only, loose) : '' });
      // 看畫面時把瀏覽器關掉＝人工中斷（11-18 使用者）：不比已知、不叫 AI、不開缺陷；結果寫「人工停止」（辦公室當成停掉，不上色）
      if (headed && run.failed?.length && browserClosed(run.trace)) {
        return { run, status: '失敗', result: [`人工停止（看畫面的瀏覽器被關掉，當作中斷）：${run.failed.length} 支沒跑完，要結果請重跑`, `跑了什麼：${s.tests.join('、')}`, `報告：${run.report}`].join('\n') };
      }
      // 選的頁／條件產生 0 支測試（Playwright：No tests found）＝沒東西可跑，不是受測系統缺陷：不比已知、不叫 AI、不開缺陷
      // （11-20：篩選畫面版選了沒有畫面篩選的頁，AI 把它判成新缺陷建進 Notion）
      if (run.failed?.length && run.failed.every((l) => /No tests found/.test(l))) {
        return { run, status: '等人決定', result: [`沒有可跑的測試：選的頁／條件產生 0 支測試（No tests found），不是缺陷`, `跑了什麼：${s.tests.join('、')}`, `報告：${run.report}`].join('\n') };
      }
      return { run };
    } catch (e) {
      return { status: '失敗', result: `跑測試失敗：${e.message}` };
    }
  }

  // 每條失敗分類（fail_items.classify）：已知的（測試名＋特徵都對上）回寫還在（回歸會被 bug_verify 重開）；
  // 缺種子、登入失敗、整支沒跑起來＝環境／腳本問題（11-24、11-26）；其他是新失敗——AI 先看、給建議，列在工單結果等人決定
  async function checkKnown(s) {
    const items = classify(s.run, d.loadKnown());
    const verified = {};
    const knownNotes = [];
    for (const x of items.filter((i) => i.kind === 'known')) {
      if (verified[x.bug.id]) continue;
      const own = s.run.trace ? traceOf(s.run, x.n) : ''; // 這條自己的 trace（12-30：不帶整個資料夾）
      const r = d.bugVerify([`--id=${x.bug.id}`, '--result=還在', '--if-open', ...(own ? [`--trace=${own}`] : []), `--failed=${x.line}`]);
      verified[x.bug.id] = r.status === 4 ? `「${x.bug.title}」回歸 → 已重開（待核對）` : r.status ? `「${x.bug.title}」回寫失敗：${r.line}` : `「${x.bug.title}」還在`;
      knownNotes.push(verified[x.bug.id]);
    }
    // 頁面物件跟畫面對不上（12-15）：每個地方開一張「改版還是缺陷」問題卡；回答改版會修頁面物件、重跑這張單
    const pomCards = {};
    for (const x of items.filter((i) => i.kind === 'pom')) {
      if (x.mismatch in pomCards) continue;
      try { pomCards[x.mismatch] = d.askMismatch({ id: x.mismatch, jobId: s.jobId, line: x.line }); } catch (e) { pomCards[x.mismatch] = `!${e.message}`; } // ! 開頭＝開卡失敗，結果上顯示原因
    }
    return { items, verified, knownNotes, pomCards, newFails: items.filter((i) => i.kind === 'new').map(({ line, sig }) => ({ line, sig })) };
  }

  // AI 先看新失敗：是不是缺陷只給建議、人決定；測試自己壞了的直接開單讓 AI 改。AI 探索的發現本來就是 AI 看出來的，不用再看一次
  async function aiLook(s) {
    const a = await suggestAll(s, s.jobId, d, { onStart: (n) => d.updateJob(s.jobId, { progress: `派工方式：固定流程（${s.rule}）；測試跑完，AI 先看 ${n} 項新失敗（最多 5 分鐘）` }) });
    const f = autoFix({ ...s, ...a }, s.jobId, d);
    return { ...a, handled: f.handled, suggestNote: [a.suggestNote, f.fixNote].filter(Boolean).join('；') };
  }

  async function close(s) {
    if (s.status === '不收') return {};
    if (variant?.close) return variant.close(s, d);
    // 跑測試那步就定了結果（人工停止、No tests found、沒跑起來）：照它寫
    const { status, result } = s.items ? renderMain(s) : { status: s.status || '完成', result: s.result };
    d.updateJob(s.jobId, { status, result, progress: `固定流程（${s.rule}）做完：${status}` });
    return { status, result };
  }

  const g = new StateGraph(State)
    .addNode('readJob', logged('readJob', readJob, logDir, d))
    .addNode('seed', logged('seed', seed, logDir, d))
    .addNode('runTests', logged('runTests', runTests, logDir, d))
    .addNode('checkKnown', logged('checkKnown', checkKnown, logDir, d))
    .addNode('aiLook', logged('aiLook', aiLook, logDir, d))
    .addNode('close', logged('close', close, logDir, d))
    .addEdge(START, 'readJob')
    .addConditionalEdges('readJob', (s) => (s.status ? 'close' : 'seed'))
    .addEdge('seed', 'runTests')
    .addConditionalEdges('runTests', (s) => (s.status ? 'close' : 'checkKnown'))
    .addConditionalEdges('checkKnown', (s) => (!s.run.byAI && s.items.some((x) => ['new', 'script'].includes(x.kind)) ? 'aiLook' : 'close'))
    .addEdge('aiLook', 'close')
    .addEdge('close', END);
  return g.compile({ checkpointer, ...(interruptAfter ? { interruptAfter } : {}) });
}
