// 固定流程第二批（契約_固定流程搬遷第二批.md，使用者 11-17「都搬」）：
//   缺陷已修重測 → retest.mjs 的 variant（bugRetest）；探索幾頁 12-24 搬到 explore_flow.mjs，兩個在 variants.mjs 登記
//   已更版 → 11-24 搬到 update_doc.mjs（這裡只留 promotePom、testsTouching 給它用）
//   跑一輪、測試整個模組 12-17 拆掉（使用者：探索即測試＋各自的業務流程／篩選／比對文件工單已經涵蓋，跑一輪沒意義）
// 也放 variant 共用的小工具（begin、finish、done、runScript…）。
import { flowDir } from './flow_dir.mjs';
import { hms, today } from '../lib/clock.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { render } from './fail_items.mjs';
import { ROOT } from '../lib/paths.mjs';
import { 讀頁面, 寫頁面區塊 } from '../lib/page_store.mjs';

export const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
export const jobText = (j) => [j.工單, j.背景, j.頁面].filter(Boolean).join('\n');
// 跑專案腳本：輸出導到檔案（explore 輸出很大，不經 pipe）；回 { status, text }
export function runScript(cmd, args, logFile, { env, timeout } = {}) {
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const fd = fs.openSync(logFile, 'w');
  try {
    const r = spawnSync(cmd, args, { cwd: ROOT, windowsHide: true, stdio: ['ignore', fd, fd], env: { ...process.env, ...env }, timeout });
    return { status: r.status ?? 1, text: fs.readFileSync(logFile, 'utf8') };
  } finally { fs.closeSync(fd); }
}
const summaryOf = (text) => (text.split('===== 卡片 summary（照抄）=====')[1] || '').trim().split('\n')[0] || text.trim().split('\n').at(-1) || '';

// retest_run 的交接檔：失敗特徵一行一個「<line>｜<sig>」
export function handoffFailures(h) {
  if (h.failed) return { failed: h.failed, failedSig: h.failedSig || [], failedBasis: h.failedBasis || [] };
  const pairs = [...String(h.body || '').matchAll(/^失敗特徵：(.+)｜(.*)$/gm)];
  return { failed: pairs.map((p) => p[1]), failedSig: pairs.map((p) => p[2]) };
}
export const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// 工作資料夾跟著流程的 logDir（單元測試給暫存資料夾，不寫進專案的 state/）
export const fdir = (s, d) => path.join(d.logDir || flowDir(), `${s.jobId}_work`);

export function begin(d, s, rule, owner, progress) {
  const j = d.showJob(s.jobId);
  const m = d.matchJob({ title: j.工單, context: j.背景, page: j.頁面 });
  if (m.rule !== rule) return { j, bad: { job: j, rule: m.rule || '', status: '不收', result: m.rule ? `規則「${m.rule}」不是${rule}` : m.why } };
  return { j, m, start: (p = progress, more = {}) => d.updateJob(s.jobId, { status: '處理中', owner, progress: `派工方式：固定流程（${rule}）；${p}`, ...more }) };
}
export const finish = (d, s, status, lines) => {
  const result = lines.filter(Boolean).join('\n');
  d.updateJob(s.jobId, { status, result, progress: `固定流程（${s.rule}）做完：${status}` });
  return { status, result };
};
// 共用收尾（11-26 使用者：主線不叫 AI）：每條失敗一行、第一行是結論（fail_items.render）；render(s, ai) 是純函式，AI 分析做完一條也用它重寫
export const done = (d, s, r, more = {}) => {
  d.updateJob(s.jobId, { status: r.status, result: r.result, progress: `固定流程（${s.rule}）做完：${r.status}` });
  return { ...r, ...more };
};

// ---------- 缺陷已修重測 ----------
export const bugRetest = {
  label: '缺陷已修重測',
  async readJob(s, d) {
    const { j, bad, start } = begin(d, s, '缺陷已修重測', '固定流程');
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
  const bakBase = path.join(root, 'pom', '舊版', day, name, hms(o.at).replace(/:/g, ''));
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
  if (!讀頁面(url, { root })) return { done: false, name, why: 'metadata 沒有這頁，沒地方存頁面物件（要先跑材料更新）' };
  const moved = [];
  for (const [sub, f] of files) {
    const to = path.join(root, 'pom', sub, f);
    if (fs.existsSync(to)) { fs.mkdirSync(path.join(bak, sub), { recursive: true }); fs.writeFileSync(path.join(bak, sub, f), fs.readFileSync(to)); }
  }
  // 經 page_store：寫 metadata、commit 知識庫、build_pom 全部重產（以前只重產這頁的 pom/，畫面版篩選 spec 不會跟著；12-16）
  const w = 寫頁面區塊([{ url, 區塊: { 頁面物件: model } }], { 原因: `換上頁面物件：${name}（${url}）`, root });
  for (const p of Object.values(w.built?.find((b) => b.name === model.name)?.files || {})) moved.push(path.relative(root, p).split(path.sep).join('/'));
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
