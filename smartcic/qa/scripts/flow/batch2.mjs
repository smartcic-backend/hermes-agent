// 固定流程第二批（契約_固定流程搬遷第二批.md，使用者 11-17「都搬」）：
//   探索幾頁、跑一輪、缺陷已修重測 → 共用 retest.mjs 的「已知比對 → AI 判斷一次 → 建單」（variant）
//   已更版 → 11-24 搬到 update_doc.mjs（這裡只留 promotePom、testsTouching 給它用）
//   測試整個模組但沒寫已重置 → 不跑，開問題卡問人（使用者 11-17）
// 節點只包現有腳本：explore.mjs、round_result_card.mjs（→ run_round.mjs）、retest_run.mjs。
//
//   import { VARIANTS, ruleVariant } from './batch2.mjs'
import { flowDir } from './flow_dir.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { errorSig } from '../lib/known_failures.mjs';
import { jobFromStdout } from '../jobs/job_schema.mjs';
import { MODULE_CODE } from '../round/module_pages.mjs';
import { render } from './fail_items.mjs';
import { stepNames } from './flow_steps.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { renderPom } from '../pom-gen/render_pom.mjs';
import { POM_DIRS } from '../pom-gen/build_pom.mjs';
import { commitKnowledge } from '../lib/knowledge_store.mjs';

const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
// 系統設定沒有頁面物件、也不在 MODULE_CODE（catalog.mjs 的 NO_POM），這裡要認得它的網址
const CODES = { ...MODULE_CODE, 系統設定: 'basicsetting' };
const URL_RE = /\/[A-Za-z]+\/#\/[A-Za-z0-9_/]+/g;
const jobText = (j) => [j.工單, j.背景, j.頁面].filter(Boolean).join('\n');
const modulesIn = (j) => ((j.模組 || []).length ? Object.keys(CODES).filter((n) => j.模組.includes(n)) : Object.keys(CODES).filter((n) => String(j.工單 || '').includes(n)));

// 跑專案腳本：輸出導到檔案（run_round、explore 輸出很大，不經 pipe）；回 { status, text }
export function runScript(cmd, args, logFile, { env, timeout } = {}) {
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const fd = fs.openSync(logFile, 'w');
  try {
    const r = spawnSync(cmd, args, { cwd: ROOT, windowsHide: true, stdio: ['ignore', fd, fd], env: { ...process.env, ...env }, timeout });
    return { status: r.status ?? 1, text: fs.readFileSync(logFile, 'utf8') };
  } finally { fs.closeSync(fd); }
}
const summaryOf = (text) => (text.split('===== 卡片 summary（照抄）=====')[1] || '').trim().split('\n')[0] || text.trim().split('\n').at(-1) || '';

// 探索即測試的 結果.md：「- ❌ <頁>：失敗」下一行是原因（round_result_card.mjs 同一個讀法）
export function exploreFailures(md) {
  const failed = [], failedSig = [];
  for (const m of md.matchAll(/^- ❌ (.+?)：失敗\s*\n\s+- (.+)$/gm)) { failed.push(`探索即測試 ${m[1]}`); failedSig.push(errorSig(m[2])); }
  return { failed, failedSig, line: (md.match(/\*\*(通過 \d+、失敗 \d+[^*]*)\*\*/) || [])[1] || '' };
}
// retest_run 的交接檔：失敗特徵一行一個「<line>｜<sig>」
export function handoffFailures(h) {
  if (h.failed) return { failed: h.failed, failedSig: h.failedSig || [], failedBasis: h.failedBasis || [] };
  const pairs = [...String(h.body || '').matchAll(/^失敗特徵：(.+)｜(.*)$/gm)];
  return { failed: pairs.map((p) => p[1]), failedSig: pairs.map((p) => p[2]) };
}
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// 工作資料夾跟著流程的 logDir（單元測試給暫存資料夾，不寫進專案的 state/）
const fdir = (s, d) => path.join(d.logDir || flowDir(), `${s.jobId}_work`);

function begin(d, s, rule, owner, progress) {
  const j = d.showJob(s.jobId);
  const m = d.matchJob({ title: j.工單, context: j.背景, page: j.頁面 });
  if (m.rule !== rule) return { j, bad: { job: j, rule: m.rule || '', status: '不收', result: m.rule ? `規則「${m.rule}」不是${rule}` : m.why } };
  return { j, m, start: (p = progress, more = {}) => d.updateJob(s.jobId, { status: '處理中', owner, progress: `派工方式：固定流程（${rule}）；${p}`, ...more }) };
}
const finish = (d, s, status, lines) => {
  const result = lines.filter(Boolean).join('\n');
  d.updateJob(s.jobId, { status, result, progress: `固定流程（${s.rule}）做完：${status}` });
  return { status, result };
};
// 共用收尾（11-26 使用者：主線不叫 AI）：每條失敗一行、第一行是結論（fail_items.render）；render(s, ai) 是純函式，AI 分析做完一條也用它重寫
const done = (d, s, r, more = {}) => {
  d.updateJob(s.jobId, { status: r.status, result: r.result, progress: `固定流程（${s.rule}）做完：${r.status}` });
  return { ...r, ...more };
};

// ---------- 探索幾頁 ----------
const explore = {
  label: '探索幾頁',
  async readJob(s, d) {
    const { j, bad, start } = begin(d, s, '探索幾頁', '固定流程');
    if (bad) return bad;
    const urls = [...new Set(jobText(j).match(URL_RE) || [])];
    if (!urls.length) return { job: j, rule: '探索幾頁', status: '失敗', result: '工單背景沒有頁面網址（/<模組>/#/<頁>）' };
    // 預估時間（11-18 使用者：探索也要有）：照同模組上次探索一頁花多久 × 頁數；沒紀錄就不填
    const eta = (d.estimateExplore || estimateExplore)(urls);
    start(`探索即測試 ${urls.length} 頁（${eta != null ? `照上次約 ${eta} 分鐘` : '第一次探索這個模組，還沒有時間可參考'}）`, eta != null ? { eta } : {});
    return { job: j, rule: '探索幾頁', tests: urls, extra: { urls, headed: /看畫面[：:]\s*是/.test(j.背景 || '') } };
  },
  // 同一個模組的頁一次交給 explore.mjs（--only 逗號分隔，11-18 使用者）：點進去送出照 explore_rules.mjs 的 SPLIT 分線同時跑；
  // 不同模組各跑一次（各拿各的模組鎖）。結果寫在流程自己的資料夾 explore_<模組>，不動 state/materials/<今天>
  async runTests(s, d) {
    const failed = [], failedSig = [], lines = [];
    const byCode = new Map();
    for (const u of s.extra.urls) { const c = u.split('/')[1]; byCode.set(c, [...(byCode.get(c) || []), u]); }
    const done = [], noOutput = [], skips = [];
    for (const [code, urls] of byCode) {
      const out = path.join(fdir(s, d), `explore_${code}`);
      const t0 = Date.now();
      const r = (d.explore || defaultExplore)(code, urls.join(','), out, s.extra.headed);
      // 看畫面時把瀏覽器關掉＝人工中斷（11-18 使用者）：後面的模組不跑，結果寫「人工停止」（辦公室當成停掉）
      let log = '';
      try { log = fs.readFileSync(`${out}.log`, 'utf8'); } catch { /* 沒 log */ }
      if (s.extra.headed && /Target page, context or browser has been closed|Browser has been closed/i.test(log)) {
        const left = s.extra.urls.filter((u) => !done.includes(u)).join('、');
        return { status: '失敗', result: `人工停止（看畫面的瀏覽器被關掉，當作中斷）：沒探索完 ${left}${lines.length ? `；已做完：${lines.join('；')}` : ''}；要結果請重跑` };
      }
      // 有產出結果才記時間（中途停掉的不準）：平均到每頁；測試注入假的 explore 時不寫真檔
      if (r.md && (!d.explore || d.recordRound)) try {
        const min = (Date.now() - t0) / 60000;
        (d.recordRound || recordRound)([`explore:${code}`], min / urls.length);
        // 只跑一頁時也記這一頁自己的時間（11-18 使用者：IP配發申請 照模組平均估 3 分，實際久很多）
        if (urls.length === 1) (d.recordRound || recordRound)([`explore:${urls[0]}`], min);
      } catch { /* 記不了不影響結果 */ }
      const f = exploreFailures(r.md);
      failed.push(...f.failed); failedSig.push(...f.failedSig);
      // 被環境檢查擋下（資料不夠…）的模組：結果.md 只剩「通過 0、失敗 0」，原因只寫在 <模組>/summary.json，這裡把它當結論（12-09）
      if (r.skipped) { skips.push(...urls); lines.push(`${urls.join('、')}：沒測（${r.skipped}）`); }
      else lines.push(`${urls.join('、')}：${f.line || (r.md ? '看結果.md' : `沒產出結果（結束碼 ${r.status}）`)}`);
      if (!r.md) noOutput.push(...urls);
      done.push(...urls);
    }
    return { run: { failed, failedSig, trace: rel(fdir(s, d)), scope: s.extra.urls[0].split('/')[1], passed: 0, report: rel(fdir(s, d)) }, extra: { ...s.extra, lines, noOutput, skips } };
  },
  // 探索沒有「通過幾支」：數字在每個模組那行（結果.md 的「通過 N、失敗 M」），第一行不再重寫一次（辦公室會把兩處加總）
  // 沒產出結果.md（登入失敗、explore 當掉）就沒有失敗項目可列：不能落到「✓ 全部通過」（12-08）
  render(s, ai) {
    const out = render(s, ai, { counts: '', head: [`測了什麼：${s.extra.urls.length} 頁探索即測試（規則「探索幾頁」）`, ...s.extra.lines.map((l) => `- ${l}`)] });
    const miss = s.extra.noOutput || [];
    const skipped = s.extra.skips || [];
    if (!miss.length && !skipped.length) return out;
    // 被擋的頁根本沒測，不是通過：結論放第一行，原因與要怎麼處理在下面各頁那行（12-09 使用者：接單後就有這個結論，要直接顯示）
    const heads = [
      skipped.length ? `⛔ 沒測到：${skipped.length} 頁被環境檢查擋下，一頁都沒測（不是通過），原因和處理方式在下面` : '',
      miss.length ? `✗ 沒跑完：${miss.length} 頁探索沒產出結果，看報告資料夾裡的 explore_<模組>.log` : '',
    ].filter(Boolean);
    const [, ...rest] = out.result.split('\n');
    return { status: '等人決定', result: [...heads, ...rest].join('\n') };
  },
  close(s, d) {
    if (s.status && !s.run) return finish(d, s, s.status, [s.result]);
    return done(d, s, this.render(s));
  },
};
// headed＝辦公室勾「看畫面」（11-18 使用者：探索也要能看畫面）
function defaultExplore(code, url, out, headed) {
  const r = runScript(process.execPath, ['scripts/explore/explore.mjs', `--module=${code}`, `--only=${url.split(',').map((u) => u.split('#')[1]).join(',')}`, '--redo=all', `--out=${out}`, ...(headed ? ['--headed'] : [])], `${out}.log`);
  let md = '';
  try { md = fs.readFileSync(path.join(out, '結果.md'), 'utf8'); } catch { /* 沒產出 */ }
  // explore.mjs 把模組被擋的原因（環境檢查：資料不夠…）和處理方式寫在 <out>/<模組>/summary.json
  let skipped = '';
  try {
    const sm = JSON.parse(fs.readFileSync(path.join(out, code, 'summary.json'), 'utf8'));
    if (sm.skipped) skipped = sm.dataCheck?.fix ? `${sm.skipped}。要處理：${sm.dataCheck.fix}（確定要做可加 --force）` : sm.skipped;
  } catch { /* 沒有 summary.json：沒被擋或沒跑到 */ }
  return { status: r.status, md, skipped };
}

// ---------- 測試整個模組（沒寫已重置）：不跑，問人 ----------
const wholeModule = {
  label: '測試整個模組',
  async readJob(s, d) {
    const { j, bad } = begin(d, s, '測試整個模組', '固定流程');
    if (bad) return bad;
    const mods = modulesIn(j);
    let line;
    try {
      line = (d.questionCard || defaultQuestion)(['--type=環境', '--who=使用者', ...(mods[0] ? [`--module=${mods[0]}`] : []), `--key=flow-whole:${s.jobId}`,
        `--question=要測整個${mods.join('、') || '模組'}，但 .89 沒寫已重置。要先重置 .89 再跑一輪嗎？`,
        '--why=整個模組要灌種子、探索會寫資料，沒重置可能跟現有資料打架（使用者 11-17：沒重置就擋下來問）',
        `--blocks=工單 ${s.jobId}`, '--fallback=先不跑', '--options=重置後跑一輪（在開始測試勾 .89 已重置重開）|不跑']);
    } catch (e) { return { job: j, rule: '測試整個模組', status: '失敗', result: `沒寫 .89 已重置，沒跑；開問題失敗：${e.message}` }; }
    return { job: j, rule: '測試整個模組', status: '等人決定', result: `沒寫 .89 已重置，沒跑；已開問題：${line}` };
  },
  close(s, d) { return finish(d, s, s.status || '等人決定', [s.result]); },
};
function defaultQuestion(args) {
  const r = spawnSync(process.execPath, ['scripts/jobs/question_card.mjs', 'open', ...args], { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 120000 });
  // 開卡失敗（欄位不合格、Notion 寫不進去）要讓流程知道，不能當成問過了（11-17 第一次實跑：--type 填錯卻回報已開問題卡）
  if (r.status) throw new Error((r.stderr || r.stdout || '').trim().split('\n')[0]);
  return (r.stdout || '').trim().split('\n')[0];
}

// ---------- 跑一輪 ----------
// 預估時間（11-17 使用者：照上次跑的時間估）：每輪跑完把實際分鐘數記在 state/round_durations.json，
// 開單時先找同一組模組上次花多久；沒有就把各模組單獨跑的時間加起來；都沒有就不填。
const DUR_FILE = paths.state('round_durations.json')
const durKey = (codes) => (codes.length ? [...codes].sort().join('+') : '全部')
export function estimateRound(codes, file = DUR_FILE) {
  let rec = {}
  try { rec = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
  const last = (k) => (Array.isArray(rec[k]) && rec[k].length ? rec[k].at(-1).min : null)
  const same = last(durKey(codes))
  if (same != null) return Math.round(same)
  if (codes.length > 1) { const each = codes.map((c) => last(c)); if (each.every((x) => x != null)) return Math.round(each.reduce((a, b) => a + b, 0)) }
  return null
}
export function recordRound(codes, min, file = DUR_FILE) {
  let rec = {}
  try { rec = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { /* 第一次 */ }
  const k = durKey(codes)
  rec[k] = [...(rec[k] || []), { min: Math.round(min), at: new Date().toISOString() }].slice(-5)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(rec, null, 2))
}
// 探索一頁的時間記在同一個檔，key 是 explore:<模組代碼>（一頁一筆）
export function estimateExplore(urls, file = DUR_FILE) {
  let rec = {}
  try { rec = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
  let sum = 0
  for (const u of urls) {
    // 先用這一頁自己的紀錄，沒有才用同模組每頁平均
    const own = rec[durKey([`explore:${u}`])]
    const list = Array.isArray(own) && own.length ? own : rec[`explore:${u.split('/')[1]}`]
    if (!Array.isArray(list) || !list.length) return null
    sum += list.reduce((a, b) => a + b.min, 0) / list.length
  }
  return Math.max(1, Math.round(sum))
}
const round = {
  label: '跑一輪',
  async readJob(s, d) {
    const { j, bad, start } = begin(d, s, '跑一輪', '固定流程');
    if (bad) return bad;
    const codes = modulesIn(j).map((n) => CODES[n]);
    const eta = d.estimateRound ? d.estimateRound(codes) : d.round ? null : estimateRound(codes);
    d.updateJob(s.jobId, { status: '處理中', owner: '固定流程', progress: `派工方式：固定流程（跑一輪）；${codes.join('、') || '全部模組'} 跑一輪中（${eta != null ? `照上次約 ${eta} 分鐘` : '第一次跑這組模組，還沒有時間可參考'}）`, eta });
    return { job: j, rule: '跑一輪', tests: codes, extra: { codes } };
  },
  async runTests(s, d) {
    const handoff = path.join(fdir(s, d), 'handoff');
    fs.rmSync(handoff, { recursive: true, force: true });
    const body = [`工單：${s.jobId}`, '工單背景：已重置', ...(s.extra.codes.length ? [`模組代碼：${s.extra.codes.join(',')}`] : [])].join('\n');
    const t0 = Date.now();
    const r = (d.round || defaultRound)(body, handoff, path.join(fdir(s, d), 'round.log'));
    // 只記有跑完的（結束碼 0），中途停掉的時間不準
    // 測試注入假的 round 時不寫真檔（除非也注入 recordRound）
    if (!r.status && (!d.round || d.recordRound)) try { (d.recordRound || recordRound)(s.extra.codes, (Date.now() - t0) / 60000) } catch { /* 記不了不影響結果 */ }
    const summary = summaryOf(r.text);
    if (r.status && r.status !== 0) return { status: '失敗', result: `跑一輪沒跑完（結束碼 ${r.status}）：${summary}` };
    const h = fs.existsSync(handoff) ? fs.readdirSync(handoff).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(handoff, f))).find(Boolean) : null;
    const f = h ? handoffFailures(h) : { failed: [], failedSig: [] };
    const report = summary.match(/結果 (\S+)$/)?.[1] || '';
    const docs = summary.match(/要更新文件的頁：(\S+?)(?:；|。|$)/)?.[1] || '';
    return { run: { ...f, trace: h?.trace || report, scope: s.extra.codes.length === 1 ? s.extra.codes[0] : '', passed: 0, report }, extra: { ...s.extra, summary, docs } };
  },
  // 數字在 summary 那行（run_round 的「通過 N、失敗 M」），第一行不重寫
  render(s, ai) {
    return render(s, ai, { counts: '', head: [`跑了什麼：${s.extra.codes.join('、') || '全部模組'} 跑一輪（規則「跑一輪」）`, `結果：${s.extra.summary}`], tail: [s.extra.docNote] });
  },
  close(s, d) {
    if (s.status && !s.run) return finish(d, s, s.status, [s.result]);
    let docNote = '';
    if (s.extra.docs) {
      try {
        const id = (d.openDraftJob || defaultDraftJob)({ title: `寫文件草稿：跑一輪 ${s.extra.codes.join('、') || '全部模組'}`, module: modulesIn(s.job)[0] || '', background: `跑一輪工單 ${s.jobId} 找出要更新文件的頁，照 ${s.extra.docs} 寫草稿（只寫草稿、不發佈）` });
        docNote = `要更新文件的頁 → 已開「寫文件草稿」工單 ${id}`;
      } catch (e) { docNote = `要更新文件，但開工單失敗：${e.message}`; }
    }
    // docNote 記回 state：AI 分析後重寫結果時照抄，不會再開一次草稿工單
    const extra = { ...s.extra, docNote };
    return done(d, s, this.render({ ...s, extra }), { extra });
  },
};
function defaultRound(body, handoff, log) {
  return runScript(process.execPath, ['scripts/round/round_result_card.mjs', `--body=${body}`], log, { env: { QA_HANDOFF_DIR: handoff } });
}
function defaultDraftJob({ title, module, background }) {
  const r = spawnSync(process.execPath, ['scripts/jobs/job.mjs', 'open', `--title=${title}`, '--kind=寫文件', ...(module ? [`--module=${module}`] : []), `--background=${background}`, '--by=固定流程', '--json', '--source=人工點測試'], { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 120000 });
  if (r.status) throw new Error((r.stderr || r.stdout || '').trim().slice(0, 200));
  const { id } = jobFromStdout(r.stdout);
  return id;
}

// ---------- 缺陷已修重測 ----------
const bugRetest = {
  label: '缺陷已修重測',
  async readJob(s, d) {
    const { j, bad, start } = begin(d, s, '缺陷已修重測', '缺陷員');
    if (bad) return bad;
    const body = [`工單：${s.jobId}`, jobText(j)].join('\n');
    const bugId = body.match(/bug_verify\.mjs --id=([0-9a-f]{32})/)?.[1] || body.replace(/-/g, '').match(/notion\.(?:so|com)\/(?:p\/)?(?:[^\s/]*?-)?([0-9a-f]{32})/)?.[1] || '';
    start('跑重現測試中');
    return { job: j, rule: '缺陷已修重測', tests: [(body.match(/tests\/\S+?\.spec\.ts/) || [])[0] || ''], extra: { body, bugId } };
  },
  async runTests(s, d) {
    const handoff = path.join(fdir(s, d), 'handoff');
    fs.rmSync(handoff, { recursive: true, force: true });
    const r = (d.bugRetest || defaultBugRetest)(s.extra.body, handoff, path.join(fdir(s, d), 'retest.log'));
    const summary = summaryOf(r.text);
    if (r.status === 2) return { status: '失敗', result: `沒跑：${summary}` };
    const h = fs.existsSync(handoff) ? fs.readdirSync(handoff).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(handoff, f))).find(Boolean) : null;
    // 對不到頁名：腳本判斷不了，交人
    if (h && /^重測對不到頁面/.test(h.title || '')) return { status: '等人決定', result: `${summary}\n${h.body}` };
    const f = h ? handoffFailures(h) : { failed: [], failedSig: [] };
    const report = summary.match(/報告：(\S+)$/)?.[1] || h?.trace || '';
    // 判斷時提示：這是哪一筆缺陷的重測（同一原因 → 還在＋這個 id）
    const hint = s.extra.bugId && f.failed.length ? `\n這是缺陷 ${s.extra.bugId} 修好後的重測。失敗跟這筆缺陷同一原因 → "動作":"還在"、"缺陷id":"${s.extra.bugId}"；是 500／逾時／登入失效這類 → "動作":"環境問題"。` : '';
    return { run: { ...f, trace: h?.trace || report, scope: '', passed: 0, report }, extra: { ...s.extra, summary, hint } };
  },
  // 失敗＝還沒修好或環境問題，要 AI 分析那條才知道；AI 判成環境／腳本問題時回寫「這輪沒測到」改在 analyze_fail.mjs 做
  render(s, ai) {
    return render(s, ai, { counts: '', head: [`重測：${s.tests[0] || '（看工單）'}（規則「缺陷已修重測」）`, `結果：${s.extra.summary}`] });
  },
  close(s, d) {
    if (s.status && !s.run) return finish(d, s, s.status, [s.result]);
    return done(d, s, this.render(s));
  },
};
function defaultBugRetest(body, handoff, log) {
  return runScript(process.execPath, ['scripts/round/retest_run.mjs', `--body=${body}`], log, { env: { QA_HANDOFF_DIR: handoff } });
}

// ---------- 已更版一頁（不叫 AI）----------
// 可能受影響的業務流程測試：tests/specs/_api、_flow 裡寫到這頁網址（#/ 後那段）或頁名的檔
export function testsTouching(hash, pageName, root = ROOT) {
  const out = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.(ts|mjs)$/.test(e.name)) {
        const t = fs.readFileSync(f, 'utf8');
        if ((hash && t.includes(hash)) || (pageName && t.includes(pageName))) out.push(path.relative(root, f).split(path.sep).join('/'));
      }
    }
  };
  for (const k of ['_api', '_flow']) walk(path.join(root, 'tests', 'specs', k));
  return out.sort();
}
// 換上重產的頁面物件（11-20 使用者：流程要自己做完，不靠文件提醒人；舊版備份、新版直接換上，同 11-03 決定）
// update_page_check 把這頁重產到 pom/候選/<今天>/<run>/（11-27 起每次一份，P1）；這裡找 page＝這個網址的候選模型，
// 舊的 models/pages/review 備份到 pom/舊版/<今天>/<頁名>/<時分秒>/（11-27 起每次換上各留一份，P2：以前 <今天>更版前/ 同天第二次會蓋掉真正的舊版），
// 候選版覆蓋上去。篩選測試、業務流程畫面版讀的都是 pom/，不換上就一直用舊定位（例：搜尋框提示字改了）。
//   promotePom(url, { cand, root, day, at })：cand＝這張單產的那份候選（update_page_check 的 結果.json／pageCheck 回的 cand）；
//   沒給 cand 才退回舊的 pom/候選/<今天>/（舊呼叫法 promotePom(url, root, day) 也照收）
//   dry：只比、不換（12-11 止血：測試工單的確認畫面只讀，有差異回 diff:true，要換上走「已更版」單）
export function promotePom(url, opts = {}, legacyDay) {
  const o = typeof opts === 'string' ? { root: opts, day: legacyDay } : opts;
  const root = o.root || ROOT, day = o.day || today();
  const cand = o.cand ? path.resolve(root, o.cand) : path.join(root, 'pom', '候選', day);
  const mdir = path.join(cand, 'models');
  if (!fs.existsSync(mdir)) return { done: false, why: '這次沒有重產出候選頁面物件' };
  const hit = fs.readdirSync(mdir).filter((f) => f.endsWith('.json')).find((f) => { try { return JSON.parse(fs.readFileSync(path.join(mdir, f), 'utf8')).page === url; } catch { return false; } });
  if (!hit) return { done: false, why: '候選裡沒有這頁（重產失敗，見 _頁面物件清單.md）' };
  const name = hit.replace(/\.json$/, '');
  const files = [['models', `${name}.json`], ['pages', `${name}頁.ts`], ['review', `${name}.md`]];
  const bakBase = path.join(root, 'pom', '舊版', day, name, (o.at || new Date()).toTimeString().slice(0, 8).replace(/:/g, ''));
  let bak = bakBase;
  for (let i = 2; fs.existsSync(bak); i++) bak = `${bakBase}-${i}`;
  const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
  // 保留舊版實測過的篩選參數：新版同名欄位沒抓到參數（例：gcb 空環境沒資料可試）就沿用舊的（11-24 使用者選「換上前保留手動補的」）
  const oldModel = read(path.join(root, 'pom', 'models', `${name}.json`));
  const { model, kept } = keepParams(oldModel && JSON.parse(oldModel), JSON.parse(read(path.join(mdir, hit))));
  // 候選跟現有一樣（去掉 generatedAt 等每次都不同的欄位；頁面物件 .ts 改回 ../lib/ 後也一樣）→ 不換、不寫備份（11-27 實測：畫面沒變也每次換上＋備份）
  const strip = (m) => { if (!m) return null; const { generatedAt, ...rest } = typeof m === 'string' ? JSON.parse(m) : m; return JSON.stringify(rest); };
  // .ts 由模型產，模型一樣 .ts 就一樣（12-11）
  const sameTs = true;
  if (oldModel && strip(oldModel) === strip(model) && sameTs) return { done: false, same: true, name, why: '沒有變化', moved: [], kept: kept.map((k) => k.field) };
  if (o.dry) return { done: false, diff: true, name, why: '跟現有不一樣（只比、沒換上）', moved: [], kept: kept.map((k) => k.field) };
  // 12-11：頁面物件從 metadata 產（scripts/pom-gen/build_pom.mjs）。換上＝新模型寫進這頁 metadata 的「頁面物件」，再照它重產 pom/ 那幾個檔。
  //   舊的 pom/ 檔照舊備份一份到 pom/舊版/（metadata 的版本由知識庫自己記）
  const metaFile = metaPages({ root }).find((p) => p.url.toLowerCase() === String(url).toLowerCase())?.file;
  if (!metaFile) return { done: false, name, why: 'metadata 沒有這頁，沒地方存頁面物件（要先跑材料更新）' };
  const moved = [];
  for (const [sub, f] of files) {
    const to = path.join(root, 'pom', sub, f);
    if (fs.existsSync(to)) { fs.mkdirSync(path.join(bak, sub), { recursive: true }); fs.writeFileSync(path.join(bak, sub, f), fs.readFileSync(to)); }
  }
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
  meta.頁面物件 = model;
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2) + '\n');
  commitKnowledge(`換上頁面物件：${name}（${url}）`, { root });
  const r = renderPom(model, POM_DIRS(root), { root });
  fs.writeFileSync(r.files.model, JSON.stringify(model, null, 2));
  for (const p of Object.values(r.files)) moved.push(path.relative(root, p).split(path.sep).join('/'));
  return { done: true, name, moved, kept: kept.map((k) => k.field), backup: path.relative(root, bak).split(path.sep).join('/') };
}
// 新版 textFields／selectFields 參數是 null、舊版有 → 用舊的（回傳合併後的模型＋沿用了哪些）
const KEPT_NOTE = '（更版後重產沒抓到參數，沿用舊版）';
export function keepParams(oldM, newM) {
  const kept = [];
  const model = structuredClone(newM);
  for (const k of ['textFields', 'selectFields']) {
    for (const [field, v] of Object.entries(model[k] || {})) {
      const o = oldM?.[k]?.[field];
      // 註記只加一次（11-27 實測：每次換上再接一段，已疊 4 次）
      if (v && v.param == null && o?.param != null) { model[k][field] = { ...v, param: o.param, confidence: `${String(o.confidence || '').split(KEPT_NOTE).join('')}${KEPT_NOTE}` }; kept.push({ field, param: o.param }); }
    }
  }
  return { model, kept };
}
// 候選版的頁面物件是在 pom/候選/<日>/pages/ 產的，import 路徑多三層；換到 pom/pages/ 要改回 ../lib/（11-24 實跑：11 頁全壞）
// 沿用的參數也寫回頁面物件裡的設定（"欄位": null → "欄位": "<參數>"）
export function fixPageTs(ts, kept = []) {
  let out = ts.replace(/(['"])(?:\.\.\/)+lib\//g, '$1../lib/');
  for (const { field, param } of kept) out = out.replace(`${JSON.stringify(field)}: null`, `${JSON.stringify(field)}: ${JSON.stringify(param)}`);
  return out;
}
export const VARIANTS = { 探索幾頁: explore, 測試整個模組: wholeModule, 跑一輪: round, 缺陷已修重測: bugRetest };
// 步驟中文名（外掛畫面用）：步驟表只有一份 flow_steps.json（plugin_api.py 也讀它，11-27 使用者：只留一份）
// 探索幾頁／跑一輪／缺陷已修重測都走 retest.mjs 同一張圖 readJob→fresh→seed→runTests→checkKnown→close，fresh／seed 沒事做時一閃就過
export const BATCH2_STEPS = Object.fromEntries(Object.keys(VARIANTS).map((k) => [k, stepNames(k)]));
