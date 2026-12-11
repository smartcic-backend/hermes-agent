import { flowDir, flowRel } from './flow_dir.mjs';
import { logExtra } from './flow_log.mjs';
// 固定流程：重測功能（D38 試點，專案管理/設計_固定流程.md「試點（M1）步驟表」）。
// 讀工單 → 確認畫面 → 補種子 → 跑測試（失敗的留 trace）→ 已知失敗比對（已知的回寫還在）→ 回寫工單。
// 11-26 使用者：主線不叫 AI。新失敗列在工單結果、工單等人決定；要 AI 看哪一條，在辦公室那條按「AI 分析」（analyze_fail.mjs，一次一條）。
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
import { classify, render, NOT_RUN, NO_SEED } from './fail_items.mjs';
import { ensureFresh, defaultDeps as updateDeps } from './update_doc.mjs';
import { RETEST, onlyGrep } from './catalog.mjs';
import { MODULE_CODE } from '../round/module_pages.mjs';
import { ensureSeeds } from './seed_step.mjs';
import { stepNames } from './flow_steps.mjs';
import { ROOT } from '../lib/paths.mjs';
export { ROOT };

export const RULES = ['重測功能', '指定測試路徑']; // 試點只收這兩條（其他工單結束碼 3、不動）
// 小指令（Notion 類）2 分逾時；跑測試另寫在 runTests：不設逾時（等鎖由 run_locked 管，最多 240 分；11-13 a9 驗證退件）
const node = (script, args) => spawnSync(process.execPath, [script, ...args], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 120000 });
const firstLine = (r) => (r.stdout || r.stderr || '').trim().split('\n')[0];

export const defaultDeps = {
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
    if (!fs.existsSync(f)) throw new Error(`測試沒跑起來：${fs.readFileSync(log, 'utf8').trim().split('\n').slice(-3).join(' ')}（完整輸出 ${path.relative(ROOT, log)}）`);
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  },
  loadKnown: () => loadKnown(),
  // 確認畫面推「這張單用到哪些頁」用（freshScope）：模組的頁（同 update_doc 的 modulePages）、測試檔內文
  modulePages: (m) => updateDeps.modulePages(m),
  readTest: (t) => fs.readFileSync(path.join(ROOT, t), 'utf8'),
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

// 辦公室畫面用：每步的中文名、誰在做（AI 判斷那步是缺陷員，其他是業務流程員的腳本）
// 失敗訊息有「瀏覽器／頁面被關閉」＝有人關了看畫面的視窗（Playwright：Target page, context or browser has been closed）
export const CLOSED_RE = /Target page, context or browser has been closed|Browser has been closed|browser has disconnected/i;
export function browserClosed(traceDir) {
  try { return CLOSED_RE.test(fs.readFileSync(path.resolve(ROOT, traceDir || '', 'results.json'), 'utf8')); } catch { return false; }
}

// 篩選畫面/<模組>/ 的每頁檔也要補（重跑失敗可能只剩這幾支，11-27 P18）
const SEED_SPEC = /_data\/(篩選\.(api|ui)\.spec\.ts$|篩選畫面\/[^/]+)/;
export { NOT_RUN, NO_SEED };
export const STEPS = stepNames('重測／業務流程');  // 步驟表只有一份：flow_steps.json
const ORDER = ['readJob', 'fresh', 'seed', 'runTests', 'checkKnown', 'close'];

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
  verified: keep({}), // 已知缺陷回寫的結果：{ 缺陷id: '「標題」還在' }
  aiCalls: keep(0),
  aiMs: keep(0),
  notes: keep([]),
  freshNote: keep(''), // 確認畫面是新的（契約_更版與文件一條流程 13 節）
  blocked: keep([]), // 畫面跟頁面知識不一樣、等人回答改版還是缺陷的頁 → 受影響的測試 [{ test, url, why, card }]（12-11）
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

// variant（第二批，11-17）：跑一輪、探索幾頁、缺陷已修重測共用「已知比對 → 回寫工單」，只換掉這幾步：
//   readJob(s, d)：回 { job, rule, tests, ... } 或 { status, result }；runTests(s, d)：回 { run }（run 要有 failed、failedSig、trace、scope）或 { status, result }
//   close(s, d)：回 { status, result }（不給＝用重測功能的寫法）；render(s, ai)：純函式的工單結果（AI 分析後重寫用）；label：紀錄檔的流程名
// 這張單要先確認哪些模組的畫面是新的：畫面版（_flow）、篩選（_data）讀頁面物件；API 版、探索不用。跑一輪內含業務流程，也要
export function freshModules(s, variantLabel) {
  if (variantLabel === '跑一輪') {
    const codes = s.extra?.codes || [];
    return Object.keys(MODULE_CODE).filter((n) => !codes.length || codes.includes(MODULE_CODE[n]));
  }
  if (variantLabel) return [];
  const out = new Set();
  for (const t of s.tests || []) {
    const folder = t.match(/(?:_agents_trial|specs)\/_flow\/([^/]+)\//)?.[1];
    if (folder) for (const [m, f] of Object.entries(RETEST)) if (f === folder && MODULE_CODE[m]) out.add(m);
    if (/(?:_agents_trial|specs)\/_data\//.test(t)) {
      const j = s.job || {};
      for (const m of Object.keys(MODULE_CODE)) if ((j.模組 || []).includes(m) || String(j.工單 || '').includes(m)) out.add(m);
    }
  }
  return [...out];
}

// 這張單用到模組的哪些頁（11-27 P21：只重跑幾支也整模組重拍，實例 26 分 vs 測試 6 分）→ [{ module, pages|null, why }]
//   畫面版（_flow）：模組每一頁算「碰到哪些測試」（同 batch2 testsTouching：測試檔寫到這頁網址 # 後那段或頁名），跟這張單的測試取交集
//   篩選（_data）：背景「篩選頁：a、b」的頁名對到網址；沒寫就看測試檔本身（篩選畫面/<模組>/<頁>.spec.ts）
//   推不出（測試只走共用 _lib、篩選沒選頁…）＝ pages: null → 整模組重拍，why 寫原因
//   IPAM 固網／行網共用一個測試資料夾：一邊推得出頁、另一邊一頁都沒碰到 → 那邊不拍（不要因此整模組重拍）
export function freshScope(s, variantLabel, { modulePages, readTest } = {}) {
  const mods = freshModules(s, variantLabel);
  if (variantLabel) return mods.map((module) => ({ module, pages: null, why: '' }));
  const fp = (s.job?.背景 || '').match(/篩選頁[：:]\s*(.+)/)?.[1]?.split(/[、,]/).map((x) => x.trim()).filter(Boolean) || [];
  const tests = (s.tests || []).map((t) => String(t).replace(/\\/g, '/'));
  const text = Object.fromEntries(tests.map((t) => { try { return [t, readTest(t)]; } catch { return [t, '']; } }));
  const rows = mods.map((module) => {
    let all = [];
    try { all = modulePages(module) || []; } catch { /* 讀不到清單 → 整模組 */ }
    const flowT = tests.filter((t) => { const f = t.match(/(?:_agents_trial|specs)\/_flow\/([^/]+)\//)?.[1]; return f && RETEST[module] === f; });
    const dataT = tests.filter((t) => /(?:_agents_trial|specs)\/_data\//.test(t));
    const hit = new Set();
    let unknown = '';
    if (flowT.length) for (const p of all) { const hash = p.url.split('#')[1]; if (flowT.some((t) => (hash && text[t].includes(hash)) || (p.name && text[t].includes(p.name)))) hit.add(p.url); }
    if (dataT.length && freshModules({ ...s, tests: dataT }).includes(module)) {
      if (fp.length) {
        const miss = fp.filter((n) => !all.some((p) => p.name === n));
        if (miss.length) unknown = `篩選頁對不到網址：${miss.join('、')}`;
        for (const p of all) if (fp.includes(p.name)) hit.add(p.url);
      } else {
        const got = all.filter((p) => dataT.some((t) => /篩選畫面\//.test(t) && ((p.name && text[t].includes(p.name)) || t.includes(`/${p.name}.`))));
        if (got.length) got.forEach((p) => hit.add(p.url)); else unknown = '篩選沒選頁';
      }
    }
    return { module, hit: [...hit], unknown, flow: flowT.length > 0 };
  });
  return rows.flatMap((r) => {
    if (r.unknown || !r.hit.length) {
      // 共用資料夾的另一個模組推得出頁、這個一頁都沒碰到 → 這張單不用這個模組的頁
      if (!r.unknown && r.flow && rows.some((x) => x !== r && x.flow && x.hit.length && RETEST[x.module] === RETEST[r.module])) return [];
      return [{ module: r.module, pages: null, why: `推不出用到哪些頁${r.unknown ? `（${r.unknown}）` : ''}，整模組重拍` }];
    }
    return [{ module: r.module, pages: r.hit, why: '' }];
  });
}

export function buildRetest(deps = defaultDeps, { checkpointer, interruptAfter, logDir = flowDir(), variant } = {}) {
  const d = { ...defaultDeps, ...deps, logDir };

  async function fresh(s) {
    if (!freshModules(s, variant?.label).length) return {};
    const force = /強制重拍/.test(s.job?.背景 || '');
    // 頁層級（11-27 P21）：只拍這張單的測試用到、今天還沒拍過的頁；推不出就整模組（note 寫明）
    const scope = freshScope(s, variant?.label, { modulePages: d.modulePages, readTest: d.readTest });
    const blocked = [];
    const freshNote = scope.map(({ module, pages, why }) => { const r = (d.ensureFresh || ensureFresh)(module, { force, ...(pages ? { pages } : {}) }); blocked.push(...(r.blocked || [])); return why ? `${r.note}（${why}）` : r.note; }).join('；');
    return { freshNote, blocked };
  }

  // 篩選測試（_data/篩選.api|ui.spec）開跑前補種子（11-24 使用者選「自動補」）：照背景「模組代碼」跑那個模組的種子腳本（拿鎖、已存在跳過）
  async function seed(s) {
    if (!(s.tests || []).some((t) => SEED_SPEC.test(t))) return {};
    const codes = (s.job?.背景 || '').match(/模組代碼[：:]\s*([A-Za-z,]+)/)?.[1]?.split(',') || [];
    if (!codes.length) return { seedNote: '背景沒寫模組代碼，沒補種子' };
    d.updateJob(s.jobId, { progress: `派工方式：固定流程（${s.rule}）；補 ${codes.join('、')} 的種子中` });
    return { seedNote: (d.ensureSeeds || ensureSeeds)(codes, { root: ROOT, logDir: path.join(logDir, `${s.jobId}_work`) }).note };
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
    // 12-11：畫面跟頁面知識不一樣、還在等人回答改版還是缺陷 → 用到那裡的測試先不跑（跑了只會報「按鈕不見」這種沒判斷過的失敗）
    const held = new Set((s.blocked || []).map((b) => b.test));
    if (held.size && s.tests?.some((t) => held.has(t))) {
      const keepTests = s.tests.filter((t) => !held.has(t));
      const why = [...new Set((s.blocked || []).filter((b) => s.tests.includes(b.test)).map((b) => `${b.why}（${b.card || '問題已開'}）`))].join('；');
      const note = `先不跑 ${s.tests.length - keepTests.length} 支（畫面跟頁面知識不一樣，等你回答改版還是缺陷）：${s.tests.filter((t) => held.has(t)).join('、')}｜${why}`;
      if (!keepTests.length) return { status: '等人決定', result: [note, `跑了什麼：沒有`].join('\n') };
      return runTests({ ...s, tests: keepTests, blocked: [], freshNote: [s.freshNote, note].filter(Boolean).join('；') }).then((r) => ({ freshNote: [s.freshNote, note].filter(Boolean).join('；'), tests: keepTests, ...r }));
    }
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
  // 缺種子、登入失敗、整支沒跑起來＝環境／腳本問題（11-24、11-26）；其他是新失敗——主線不叫 AI，列在工單結果等人決定（11-26 使用者）
  async function checkKnown(s) {
    const items = classify(s.run, d.loadKnown());
    const verified = {};
    const knownNotes = [];
    for (const x of items.filter((i) => i.kind === 'known')) {
      if (verified[x.bug.id]) continue;
      const r = d.bugVerify([`--id=${x.bug.id}`, '--result=還在', '--if-open', `--trace=${s.run.trace}`, `--failed=${x.line}`]);
      verified[x.bug.id] = r.status === 4 ? `「${x.bug.title}」回歸 → 已重開（待核對）` : r.status ? `「${x.bug.title}」回寫失敗：${r.line}` : `「${x.bug.title}」還在`;
      knownNotes.push(verified[x.bug.id]);
    }
    return { items, verified, knownNotes, newFails: items.filter((i) => i.kind === 'new').map(({ line, sig }) => ({ line, sig })) };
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
    .addNode('fresh', logged('fresh', fresh, logDir, d))
    .addNode('seed', logged('seed', seed, logDir, d))
    .addNode('runTests', logged('runTests', runTests, logDir, d))
    .addNode('checkKnown', logged('checkKnown', checkKnown, logDir, d))
    .addNode('close', logged('close', close, logDir, d))
    .addEdge(START, 'readJob')
    .addConditionalEdges('readJob', (s) => (s.status ? 'close' : 'fresh'))
    .addEdge('fresh', 'seed')
    .addEdge('seed', 'runTests')
    .addConditionalEdges('runTests', (s) => (s.status ? 'close' : 'checkKnown'))
    .addEdge('checkKnown', 'close')
    .addEdge('close', END);
  return g.compile({ checkpointer, ...(interruptAfter ? { interruptAfter } : {}) });
}
