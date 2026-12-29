// 固定流程「探索幾頁」：工單寫的那幾頁 → 每頁叫一次 AI 探索 → 回寫工單。
//   進：工單說明裡的頁（lib/page_ref.mjs，開單和這裡同一份格式）
//   出：每頁一筆 verdict { page, name, verdict: 通過｜失敗｜沒跑完, fails, warns, changed, env }（ai_explore.mjs 的 結果.json）
// 要看的頁都一定有一筆：探索沒交代的頁在這裡補「沒跑完」，不會有頁悄悄不見。
import fs from 'node:fs';
import path from 'node:path';
import { failReason } from '../lib/fail_reason.mjs';
import { pageUrls } from '../lib/page_ref.mjs';
import { paths } from '../lib/paths.mjs';
import { begin, done, fdir, finish, jobText, readJson, rel, runScript } from './batch2.mjs';
import { render } from './fail_items.mjs';
import { DEFAULT, nameOf } from './ai_models.mjs';
import { readAgain, saveAgain } from './start.mjs';

const RULE = '探索幾頁';
const moduleOf = (url) => url.split('/')[1];
const count = (verdicts, k) => verdicts.filter((v) => v.verdict === k).length;

export const explore = {
  label: RULE,
  async readJob(s, d) {
    const { j, bad, start } = begin(d, s, RULE, '固定流程');
    if (bad) return bad;
    const urls = pageUrls(jobText(j));
    if (!urls.length) return { job: j, rule: RULE, status: '失敗', result: '工單背景沒有頁面網址（/<模組>/#/<頁>）' };
    // 預估時間（11-18 使用者：探索也要有）：照同模組上次探索一頁花多久 × 頁數；沒紀錄就不填
    const eta = (d.estimateExplore || estimateExplore)(urls);
    start(`探索即測試 ${urls.length} 頁（${eta != null ? `照上次約 ${eta} 分鐘` : '第一次探索這個模組，還沒有時間可參考'}）`, eta != null ? { eta } : {});
    return { job: j, rule: RULE, tests: urls, extra: { urls } };
  },
  // 不同模組各跑一次：會改資料，各拿各的模組鎖
  async runTests(s, d) {
    const verdicts = [], notes = [];
    // 模型：重跑時選的 → 開單時選的（寫在工單背景）→ 預設。用了哪個記回去，重跑的選單才帶得出來
    const { hint = '', model: picked } = (d.readAgain || readAgain)(s.jobId);
    const model = picked || jobText(s.job).match(/用的模型：(\S+)/)?.[1] || DEFAULT;
    if (!d.explore) saveAgain(s.jobId, { model });
    let target;
    for (const code of new Set(s.extra.urls.map(moduleOf))) {
      const urls = s.extra.urls.filter((u) => moduleOf(u) === code);
      const out = path.join(fdir(s, d), `explore_${code}`);
      const t0 = Date.now();
      const r = (d.explore || runExplorer)(code, urls, out, { hint, model });
      const got = settle(urls, r.verdicts, `${out}.log`);
      verdicts.push(...got);
      target ||= r.受測系統;
      notes.push(...(r.notes || []).filter((n) => n.card).map((n) => n.text));
      // 都跑完才記時間（中途停掉的不準）；測試注入假的 explore 時不寫真檔
      if (!count(got, '沒跑完') && (!d.explore || d.recordRound)) try {
        const min = (Date.now() - t0) / 60000, record = d.recordRound || recordRound;
        record([`explore:${code}`], min / urls.length);
        if (urls.length === 1) record([`explore:${urls[0]}`], min); // 這一頁自己的時間（11-18 使用者：IP配發申請 照模組平均估 3 分，實際久很多）
      } catch { /* 記不了不影響結果 */ }
    }
    const found = verdicts.filter((v) => v.verdict === '失敗').flatMap((v) => v.fails.map((why) => [`探索即測試 ${v.name}`, why]));
    const dir = rel(fdir(s, d));
    return {
      run: { byAI: true, failed: found.map((x) => x[0]), failedSig: found.map((x) => x[1]), trace: dir, scope: moduleOf(s.extra.urls[0]), passed: 0, report: dir },
      extra: { ...s.extra, target, hint, model, verdicts, notes: [...new Set(notes)] },
    };
  },
  render(s, ai) {
    const { target, hint, model, verdicts = [], notes = [] } = s.extra;
    const missed = verdicts.filter((v) => v.verdict === '沒跑完');
    const untested = verdicts.flatMap((v) => (v.warns || []).map((w) => `・${v.name}：${w}`));
    const out = render(s, ai, {
      counts: '', // 探索沒有「通過幾支」：辦公室會把「通過 N」加總，只在下面那行寫一次
      head: [
        `測了什麼：${verdicts.length} 頁探索即測試（規則「${RULE}」）——通過 ${count(verdicts, '通過')} 頁、有問題 ${count(verdicts, '失敗')} 頁、沒跑完 ${missed.length} 頁`,
        target && `受測系統：${target}`,
        model && `AI：${nameOf(model)}，操作 ${verdicts.reduce((n, v) => n + (v.actions || 0), 0)} 次、${Math.max(1, Math.round(verdicts.reduce((n, v) => n + (v.ms || 0), 0) / 60e3))} 分鐘`, // 比不同模型用
        hint && `你補充給 AI：${hint}`,
        ...missed.map((v) => `- ${v.name}：沒跑完，${v.fails.join('；')}`),
        ...notes.map((n) => `⚠ ${n}`),
      ].filter(Boolean),
      tail: untested.length ? ['沒測到的', ...untested, ''] : [],
    });
    const [first, ...rest] = out.result.split('\n');
    if (missed.length) {
      const why = [...new Set(missed.flatMap((v) => v.fails))].join('；');
      const news = s.run.failed.length ? [first] : [];
      // 全是環境或 AI 的事（沒開起來、連不到）：不是要人決定的事，算失敗，修好重跑（12-17 #7）
      return { status: !news.length && missed.every((v) => v.env) ? '失敗' : '等人決定', result: [`✗ 沒跑完：${missed.length} 頁——${why}`, ...news, ...rest].join('\n') };
    }
    if (untested.length && !s.run.failed.length) return { ...out, result: [`✓ 沒發現問題，但有 ${untested.length} 塊沒測到（列在下面）`, ...rest].join('\n') };
    return out;
  },
  close(s, d) {
    if (s.status && !s.run) return finish(d, s, s.status, [s.result]);
    return done(d, s, this.render(s));
  },
};

/** 每個要測的頁都有一筆；探索沒交代的補「沒跑完」。一頁都沒有＝沒跑起來，原因從 log 抓（不看 AI 講的話，它會提到畫面上的錯誤）；做過幾頁才停＝中途停掉 */
export function settle(urls, verdicts = [], logFile = '') {
  let log = '';
  try { log = fs.readFileSync(logFile, 'utf8'); } catch { /* 沒 log */ }
  const { why, env } = verdicts.length ? { why: '探索程式中途停掉，沒做到這一頁', env: true } : failReason(log.replace(/｜AI：.*/g, ''));
  return urls.map((page) => verdicts.find((v) => v.page === page) || { page, name: page, verdict: '沒跑完', fails: [why], warns: [], changed: [], env });
}

// 探索會改資料 → 拿這個模組的環境鎖再跑（run_locked）
function runExplorer(code, urls, out, { hint, model }) {
  const file = path.join(out, '結果.json');
  fs.rmSync(file, { force: true }); // 重跑用同一個資料夾：這次沒跑起來的話，不能讀到上一次的結果
  runScript(process.execPath, ['scripts/jobs/run_locked.mjs', `--scope=${code}`, `--purpose=${RULE}`, '--',
    process.execPath, 'scripts/explore/ai_explore.mjs', `--module=${code}`, `--only=${urls.map((u) => u.split('#')[1]).join(',')}`, `--out=${out}`, `--model=${model}`, ...(hint ? [`--hint=${hint}`] : [])], `${out}.log`);
  return readJson(file) || {};
}

// ---------- 探索時間紀錄 ----------
// 預估時間（11-17 使用者：照上次跑的時間估）：探索跑完把實際分鐘數記在 state/round_durations.json（檔名沿用，以前跑一輪也記這裡）。
const DUR_FILE = paths.state('round_durations.json')
const durKey = (codes) => (codes.length ? [...codes].sort().join('+') : '全部')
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
