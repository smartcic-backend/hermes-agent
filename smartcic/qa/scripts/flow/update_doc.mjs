import { flowDir, flowPath } from './flow_dir.mjs';
import { logExtra } from './flow_log.mjs';
// 固定流程：已更版（契約_更版與文件一條流程.md，A 段；11-24 使用者同意）。
// 取代「已更版一頁」（batch2 updatePage）＋「比對文件」兩顆按鈕：辦公室只剩「已更版」，選頁＝那幾頁、不選＝整個模組。
// 讀工單 → 重拍＋跟更版前比（update_page_check）→ 換上頁面物件（舊版備份）→ 比文件（doc_compare 那一套：doc_check → 勾選框 → 上 .89 確認）
// → 列可能受影響的業務流程測試（只列不跑）→ 寫報告 → 回寫工單。A 段不用 AI；寫草稿（B）、問發佈（D）之後接在報告後面。
// 比文件統一用 doc_compare 的腳本（舊的另一套 12-03 刪了：同一頁兩套結論可能不同）。
//
//   import { buildUpdateDoc, UPDATE_RULES } from './update_doc.mjs'
//   const g = buildUpdateDoc(deps, { checkpointer, interruptAfter, logDir })
//
// deps 可整包換掉（單元測試不碰 Notion、不開瀏覽器、不跑腳本）。
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { defaultDeps as docDeps, judgePages } from './doc_compare.mjs';
import { promotePom, runScript, testsTouching } from './batch2.mjs';
import { catalog } from './catalog.mjs';
import { MODULE_CODE as MC } from '../round/module_pages.mjs';
import { runTag, uniqueRun, updatePaths } from '../lib/update_paths.mjs';
import { stepNames } from './flow_steps.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { affectedTests, describeDiff, metaDiff } from '../lib/meta_diff.mjs';
import crypto from 'node:crypto';
import { commitKnowledge } from '../lib/knowledge_store.mjs';
import { buildPom } from '../pom-gen/build_pom.mjs';
// 系統設定沒有頁面物件、不在 MODULE_CODE（catalog 的 NO_POM），頁面從知識索引來
const MODULE_CODE = { ...MC, 系統設定: 'basicsetting' };

// 「已更版一頁」＝舊工單（11-24 前開的）：對照表已改名成「已更版」，同一條比對規則，舊單一樣導到這裡
export const UPDATE_RULES = ['已更版', '已更版一頁'];
const rel = (f) => path.relative(ROOT, f).replace(/\\/g, '/');
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const URL_RE = /\/[A-Za-z]+\/#\/[A-Za-z0-9_/]+/g;
// 快照檔名（同 update_page_check 的 fileOf）：這頁這次有沒有拍到
export const snapName = (p) => { const [pathname, hash = ''] = p.split('#'); return `${pathname.split('/').filter(Boolean)[0] || 'root'}__${hash.replace(/^\/?/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'index'}.yaml`; };
const hasSnap = (dir, u) => fs.existsSync(path.join(dir, snapName(u)));
// update_page_check 每頁各跑一次 page_snapshot --only，index.json 每次被蓋成只剩最後一頁；
// doc_check_selection 靠它找快照檔，不補的話勾選框全變「? 沒有快照」（11-24 整個模組實跑踩到，跟 11-20 結論對不上）
export function fixIndex(dir, urls) {
  const f = path.join(dir, 'index.json');
  let j = { pages: [] };
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* 沒有就新建 */ }
  const pages = [...(j.pages || [])];
  for (const u of urls) if (hasSnap(dir, u) && !pages.some((p) => p.page === u)) pages.push({ page: u, file: snapName(u).replace(/\.yaml$/, '') });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ ...j, pages }, null, 2), 'utf8');
}

// update_page_check 每頁一段：「<頁名>：<變化或沒有變化>（<報告檔>）」用「｜」隔開
export function parsePageSummary(line = '') {
  const body = line.replace(/^SUMMARY:\s*/, '').replace(/^已更版比對 \d+ 頁（唯讀）。/, '').split(/。快照 /)[0];
  return body.split('｜').map((x) => x.match(/^(.+?)：(.*)（([^（）]+\.md)）$/)).filter(Boolean).map(([, name, change, file]) => ({ name, change, file }));
}

export const defaultDeps = {
  // 這頁的 metadata（知識正本）；沒有回 null
  metaOf(url) { const p = metaPages().find((x) => x.url.toLowerCase() === String(url).toLowerCase()); try { return p ? JSON.parse(fs.readFileSync(p.file, 'utf8')) : null; } catch { return null; } },
  readSnap(snap, url) { try { return fs.readFileSync(path.join(snap, snapName(url)), 'utf8'); } catch { return null; } },
  // 畫面跟 metadata 不一樣 → 問人「改版還是缺陷」（問題卡，同一個差異不重開）
  askDiff({ module, url, name, text, tests, key }) {
    const r = spawnSync(process.execPath, ['scripts/jobs/question_card.mjs', 'open', '--type=判斷', '--who=使用者', `--module=${module}`, `--page=${name || url}`, `--key=${key}`,
      `--question=${name || url}（${url}）畫面跟頁面知識不一樣：${text}。這是改版，還是缺陷？`,
      `--why=確認畫面時比對頁面 metadata 發現差異${tests.length ? `；影響 ${tests.join('、')}` : ''}`,
      `--blocks=${tests.length ? `這幾支測試先不跑：${tests.join('、')}` : '頁面知識不更新'}`,
      '--options=改版（照新的畫面更新知識、改測試）|缺陷（畫面不該變，開缺陷單）', '--fallback=知識不改，受影響的測試先不跑', '--json'],
      { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 120000 });
    if (r.status) throw new Error((r.stderr || r.stdout || '').trim().split('\n')[0]);
    const j = JSON.parse((r.stdout || '').trim().split('\n').pop());
    return j.card?.id || j.id || '';
  },
  // 問題卡的答案：'改版'｜'缺陷'｜null（還沒回答）
  answerOf(card) {
    if (!card) return null;
    const r = spawnSync(process.execPath, ['scripts/jobs/question_card.mjs', 'list', '--status=已回答', '--json'], { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 120000 });
    if (r.status) return null;
    let cards = [];
    try { cards = JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch { return null; }
    const c = cards.find((x) => x.id === card);
    const a = String(c?.answer || '');
    return /^\s*改版/.test(a) ? '改版' : /^\s*缺陷/.test(a) ? '缺陷' : null;
  },
  // 改版：知識照新的畫面改（只動比過的那幾項），寫回 metadata 檔
  writeMeta(url, meta, why = '') {
    const p = metaPages().find((x) => x.url.toLowerCase() === String(url).toLowerCase());
    if (!p) return;
    fs.writeFileSync(p.file, JSON.stringify(meta, null, 2) + '\n');
    commitKnowledge(`確認畫面：${meta.頁名 || url} ${why}`.trim());
    buildPom(); // 頁面物件照新的知識重產
  },
  // 改版：受影響的測試開「改測試」單
  editTest({ module, test, need }) {
    const r = spawnSync(process.execPath, ['scripts/flow/open_job.mjs', '--type=write', `--module=${module}`, `--edit=${test}`, `--need=${need}`], { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 180000 });
    const line = (r.stdout || '').trim().split('\n').pop();
    try { const j = JSON.parse(line); if (j.ok) return j.id; throw new Error(j.error || line); } catch (e) { throw new Error(r.stderr?.trim() || e.message); }
  },
  // 缺陷：開「待核對」缺陷（同標題已有就不建）
  createBug({ module, name, url, text }) {
    const r = spawnSync(process.execPath, ['scripts/notion/bug_tracker.mjs', 'create', `--title=${module}_${name}_畫面跟頁面知識不一樣`, `--module=${module}`, `--page=${name}`, '--type=功能邏輯',
      `--detail=確認畫面時比對頁面 metadata：${text}（${url}）。使用者回答這是缺陷：畫面不該變。`], { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 120000 });
    if (r.status && r.status !== 3) throw new Error((r.stderr || r.stdout || '').trim().split('\n')[0]);
    return (r.stdout || '').trim().split('\n')[0];
  },
  ...docDeps,
  // 這次要做的頁：模組的頁（catalog：頁面物件＋知識索引），探索排除的頁不做（需要外部連線那類）
  modulePages(module) { return (catalog().find((m) => m.module === module)?.pages || []).filter((p) => !p.skip); },
  // 重拍、重產頁面物件、跟更版前比（唯讀）。11-27 起每次一份（scripts/lib/update_paths.mjs）：
  // 快照 state/page-snapshots/_update/<今天>/<run>/、候選 pom/候選/<今天>/<run>/、報告 更版比對/<頁>_<run>.md
  // 回 { status, summary, pages: [{ url, name, change, file, ok, hasModel }], snap, cand }
  pageCheck(urls, jobId, dir, { code } = {}) {
    const day = new Date().toLocaleDateString('sv-SE'); // update_page_check 用本機日期
    const run = uniqueRun(ROOT, day, runTag({ code: code || urls[0]?.split('/')[1], job: jobId }));
    const p = updatePaths(day, run);
    const r = runScript(process.execPath, ['scripts/explore/update_page_check.mjs', `--page=${urls.join(',')}`, `--job=${jobId}`, `--run=${run}`], path.join(dir, 'update_page_check.log'), { timeout: Math.max(30, urls.length * 3) * 60e3 });
    const line = (r.text.match(/^SUMMARY: (.*)$/m) || [])[1] || '';
    const snap = path.join(ROOT, p.snap);
    fixIndex(snap, urls);
    let pages = null;
    try { pages = JSON.parse(fs.readFileSync(path.join(snap, '結果.json'), 'utf8')).pages; } catch { /* 中途被砍：退回 SUMMARY（照頁序對網址） */ }
    if (!pages) { const parsed = parsePageSummary(line); pages = parsed.length === urls.length ? parsed.map((x, i) => ({ url: urls[i], ...x })) : parsed; }
    return { status: r.status, summary: line, pages, snap, cand: path.join(ROOT, p.cand), run };
  },
  promotePom,
  testsTouching,
  // 拿模組鎖（同生同死：持有者＝這支流程程序），回放鎖的函式；拿不到丟錯（11-27 P20）
  lock(code, purpose) {
    const r = spawnSync(process.execPath, ['scripts/jobs/env_lock.mjs', 'acquire', `--scope=${code}`, `--purpose=${purpose}`, `--pid=${process.pid}`], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    const token = (r.stdout || '').trim().split(/\r?\n/).pop();
    if (r.status || !token) throw new Error(`沒拿到 ${code} 的模組鎖（結束碼 ${r.status}）：${(r.stderr || '').trim().split('\n').pop()}`);
    return () => spawnSync(process.execPath, ['scripts/jobs/env_lock.mjs', 'release', `--token=${token}`], { cwd: ROOT, windowsHide: true, stdio: 'ignore' });
  },
  report(step, s, phase) {
    const task = `${s.job?.工單 || s.jobId}（固定流程）`;
    const n = ORDER.indexOf(step) + 1;
    const node = (args) => runScript(process.execPath, ['scripts/office/ai_status.mjs', ...args], flowPath('_ai_status.log'), { timeout: 60e3 });
    if (phase === 'done') node(['done', '--role=探索員', `--note=${task}：${s.status || '完成'}`]);
    else {
      if (step === 'readJob') node(['start', '--role=探索員', `--task=${task}`, `--total=${ORDER.length}`]);
      node(['step', '--role=探索員', `--n=${n}`, `--name=${UPDATE_STEPS[step]}`, `--total=${ORDER.length}`]);
    }
  },
};

// 辦公室畫面用：每步中文名（步驟表只有一份：flow_steps.json，plugin_api.py 也讀它）
export const UPDATE_STEPS = stepNames('已更版');
const ORDER = Object.keys(UPDATE_STEPS);

const keep = (d) => Annotation({ reducer: (_, b) => b, default: () => d });
const State = Annotation.Root({
  jobId: keep(''), job: keep(null), rule: keep(''),
  module: keep(''), code: keep(''), urls: keep([]), names: keep({}), whole: keep(false),
  page: keep(null), pom: keep([]), snap: keep(''), src: keep({}),
  checkFile: keep(''), rows: keep([]), noDoc: keep([]), sel: keep([]), verify: keep(null), verifyNote: keep(''),
  docs: keep([]), tests: keep({}), reportFile: keep(''),
  status: keep(''), result: keep(''),
});

function logged(name, fn, logDir, d) {
  return async (s) => {
    const t0 = Date.now();
    if (name !== 'readJob') { try { d?.report?.(name, s, 'start'); } catch { /* 畫面回報失敗不影響流程 */ } }
    const out = await fn(s);
    if (name === 'readJob' && out?.status !== '不收') { try { d?.report?.(name, { ...s, ...out }, 'start'); } catch { /* 同上 */ } }
    if (name === 'close' && out?.status) { try { d?.report?.(name, { ...s, ...out }, 'done'); } catch { /* 同上 */ } }
    if (logDir && s.jobId) {
      fs.mkdirSync(logDir, { recursive: true });
      fs.appendFileSync(path.join(logDir, `${s.jobId}.jsonl`), JSON.stringify({ step: name, ms: Date.now() - t0, at: new Date().toISOString(), flow: '已更版', ...(out?.status ? { status: out.status } : {}), ...logExtra(name, out) }) + '\n', 'utf8');
    }
    return out;
  };
}

export function buildUpdateDoc(deps = defaultDeps, { checkpointer, interruptAfter, logDir = flowDir() } = {}) {
  const d = { ...defaultDeps, ...deps };
  const fdir = (s) => path.join(logDir, `${s.jobId}_update`);

  async function readJob(s) {
    const j = d.showJob(s.jobId);
    const m = d.matchJob({ title: j.工單, context: j.背景, page: j.頁面 });
    if (!UPDATE_RULES.includes(m.rule)) return { job: j, rule: m.rule || '', status: '不收', result: m.rule ? `規則「${m.rule}」不是已更版` : m.why };
    const text = [j.工單, j.背景, j.頁面].filter(Boolean).join('\n');
    const module = Object.keys(MODULE_CODE).find((n) => (j.工單 || '').includes(n)) || (j.模組 || []).find((n) => MODULE_CODE[n])
      || Object.keys(MODULE_CODE).find((n) => text.includes(`/${MODULE_CODE[n]}/#/`));
    if (!module) return { job: j, rule: m.rule, status: '失敗', result: '工單沒寫模組（例：已更版：資產管理）' };
    const code = MODULE_CODE[module];
    const all = d.modulePages(module);
    let urls = [...new Set(text.match(URL_RE) || [])].filter((u) => u.startsWith(`/${code}/#/`));
    const whole = !urls.length;
    if (whole) urls = all.map((p) => p.url);
    if (!urls.length) return { job: j, rule: m.rule, module, code, status: '失敗', result: `${module} 沒有可以比的頁（頁面物件、知識索引都沒有）` };
    const names = Object.fromEntries(urls.map((u) => [u, all.find((p) => p.url === u)?.name || u]));
    d.updateJob(s.jobId, { status: '處理中', owner: '固定流程', progress: `派工方式：固定流程（已更版）；${module}${whole ? ` 整個模組 ${urls.length} 頁` : ` ${urls.length} 頁`}` });
    return { job: j, rule: m.rule, module, code, urls, names, whole };
  }

  // ②③ 重拍＋換上頁面物件都在模組鎖裡（11-27 P20）：別張單正在跑這模組的測試時，不在它跑到一半換掉 pom/。
  // pageCheck 拿鎖、promote 放鎖；pageCheck 失敗就自己放。鎖綁這支流程程序（env_lock --pid），程序死了鎖會被接手；
  // 被中斷後在新程序續跑到 promote 時，舊鎖已經沒了 → promote 自己再拿一次。close 也會補放（保險）。
  let held = null;
  const releaseHeld = () => { const f = held; held = null; if (f) { try { f(); } catch { /* 放鎖失敗：程序結束時鎖也會被接手 */ } } };
  async function pageCheck(s) {
    try { held = d.lock(s.code, `已更版（${s.module}）重拍＋換頁面物件`); } catch (e) { return { status: '失敗', result: `${e.message}，沒重拍` }; }
    try {
      const r = d.pageCheck(s.urls, s.jobId, fdir(s), { code: s.code });
      if (!r.pages.length) { releaseHeld(); return { status: '失敗', result: `重拍＋跟更版前比沒做完（結束碼 ${r.status}）：${r.summary || '看 log'}` }; }
      return { page: r, snap: r.snap }; // 鎖留給 promote 放
    } catch (e) { releaseHeld(); return { status: '失敗', result: `重拍＋跟更版前比失敗：${e.message}` }; }
  }

  // 每頁各自換：拿這張單產的那份候選（P1）；重產失敗的頁 promotePom 自己會回「候選裡沒有這頁」。
  // 換好的頁記進 state/fresh/<代碼>.json（同一天重測就不用再拍，P21）
  async function promote(s) {
    if (!held) {
      try { held = d.lock(s.code, `已更版（${s.module}）換頁面物件`); } catch (e) { return { pom: s.urls.map((u) => ({ url: u, done: false, why: `沒拿到模組鎖，沒換：${e.message}` })) }; }
    }
    try {
      const pom = s.urls.map((u) => { try { return { url: u, ...d.promotePom(u, { cand: s.page?.cand }) }; } catch (e) { return { url: u, done: false, why: e.message }; } });
      try { markFresh(path.join(d.freshDir || FRESH_DIR, `${s.code}.json`), pageOutcome(s.page, s.urls, (u) => pom.find((p) => p.url === u)).filter((x) => x.ok), today(), d.modulePages(s.module).map((p) => p.url)); } catch { /* 記不了只是下次重拍 */ }
      return { pom };
    } finally { releaseHeld(); }
  }

  async function docCheck(s) {
    try {
      const src = d.sources ? await d.sources() : {};
      const all = d.docCheck(s.snap, path.join(fdir(s), 'doc_check_all.json'), src);
      const rows = all.filter((r) => s.urls.includes(r.page));
      // 有拍到、doc_check 卻沒有這頁＝文件中心沒有這頁的操作說明＝要補文件（11-20 使用者：沒寫到就是問題）
      const shot = (u) => (d.hasSnap || hasSnap)(s.snap, u);
      const noDoc = s.urls.filter((u) => !rows.some((r) => r.page === u) && shot(u));
      const checkFile = path.join(fdir(s), 'doc_check.json');
      fs.mkdirSync(path.dirname(checkFile), { recursive: true });
      fs.writeFileSync(checkFile, JSON.stringify(rows, null, 1));
      return { rows, noDoc, checkFile, src };
    } catch (e) { return { status: '失敗', result: `文件 vs 畫面失敗：${e.message}` }; }
  }

  async function selection(s) {
    if (!s.rows.length) return { sel: [] };
    try { return { sel: d.selection(s.checkFile, s.snap, s.code, path.join(fdir(s), 'selection.json')) }; } catch (e) { return { sel: [], verifyNote: `勾選框沒比到：${e.message}` }; }
  }

  async function verifyLive(s) {
    if (!s.rows.some((r) => r.missing.length)) return { verify: [] };
    try { return { verify: d.verifyLive(s.checkFile, path.join(fdir(s), 'verify.json'), path.join(fdir(s), 'verify.log')) }; } catch (e) {
      return { verify: null, verifyNote: [s.verifyNote, `沒上 .89 確認（${e.message}），✗ 是快照的結果`].filter(Boolean).join('；') };
    }
  }

  async function impact(s) {
    const docs = judgePages(s.rows, s.verify, s.sel);
    const tests = Object.fromEntries(s.urls.map((u) => [u, d.testsTouching(u.split('#')[1], s.names[u])]));
    return { docs, tests };
  }

  async function writeReport(s) {
    const M = s.module;
    const fix = s.docs.filter((p) => p.fix);
    const old = s.docs.filter((p) => !p.fix && p.oldStill.length);
    const ok = s.docs.filter((p) => !p.fix && !p.oldStill.length);
    const changed = s.page.pages.filter((p) => p.change !== '沒有變化');
    const pomDone = s.pom.filter((p) => p.done);
    const src = s.src || {};
    const L = [`# 已更版：${M}（${today()}）`, '', `工單 ${s.jobId}；${s.whole ? '整個模組' : '指定'} ${s.urls.length} 頁。`, '',
      '| 項目 | 結果 |', '|---|---|',
      `| 畫面變了 | ${changed.length} 頁 |`, `| 頁面物件換上新版 | ${pomDone.length} 頁 |`,
      `| 文件要改 | ${fix.length} 頁 |`, `| 要補文件（文件中心沒有這頁） | ${s.noDoc.length} 頁 |`, `| 文件一直對不上（低優先） | ${old.length} 頁 |`, '',
      `- 更版後畫面：\`${rel(s.snap)}\`；對照組：\`${src.before || '（沒有）'}\`；文件：\`${src.docs || '9 月本地副本'}\``, ''];
    if (s.verifyNote) L.push(`> ${s.verifyNote}`, '');
    L.push('## 畫面', '');
    for (const p of s.page.pages) L.push(`- ${M} › ${p.name}：${p.change}（\`${p.file}\`）`);
    L.push('', '## 頁面物件', '');
    for (const p of s.pom) L.push(`- ${M} › ${s.names[p.url]}：${p.done ? `已換上（舊版備份 \`${p.backup}\`）` : `沒換：${p.why}`}`);
    L.push('');
    if (fix.length) {
      L.push('## 文件要改', '', '| 頁面 | ✗ 新出現、找不到 | 勾選框 | 文件 |', '|---|---|---|---|');
      for (const p of fix) L.push(`| ${M} › ${p.name} | ${p.newStill.join('、') || '—'} | ${/^✗/.test(p.sel) ? p.sel : '—'} | ${p.doc || ''} |`);
      L.push('');
    }
    if (s.noDoc.length) { L.push('## 要補文件（文件中心沒有這頁）', ''); for (const u of s.noDoc) L.push(`- ${M} › ${s.names[u]}（${u}）`); L.push(''); }
    if (old.length) {
      L.push('## 文件一直對不上（對照組就這樣；低優先）', '', '| 頁面 | ✗ 找不到 |', '|---|---|');
      for (const p of old) L.push(`| ${M} › ${p.name} | ${p.oldStill.join('、')} |`);
      L.push('');
    }
    if (ok.length) { L.push('## 文件對得上', ''); for (const p of ok) L.push(`- ${M} › ${p.name}`); L.push(''); }
    L.push('## 可能受影響的業務流程測試（只列、沒跑）', '');
    const t = Object.entries(s.tests).filter(([, v]) => v.length);
    if (!t.length) L.push('- 沒有測試寫到這些頁');
    for (const [u, v] of t) L.push(`- ${M} › ${s.names[u]}：${v.join('、')}`);
    const file = paths.reports(today(), '已更版', `${M}_${s.jobId.slice(-6)}.md`);
    d.writeReport(file, L.join('\n') + '\n');
    return { reportFile: rel(file) };
  }

  async function close(s) {
    releaseHeld();
    if (s.status === '不收') return {};
    if (s.status === '失敗' && !s.reportFile) {
      d.updateJob(s.jobId, { status: '失敗', result: s.result, progress: '固定流程（已更版）做完：失敗' });
      return { status: '失敗', result: s.result };
    }
    const M = s.module;
    const fix = s.docs.filter((p) => p.fix);
    const old = s.docs.filter((p) => !p.fix && p.oldStill.length);
    const changed = s.page.pages.filter((p) => p.change !== '沒有變化');
    const names = (us) => us.map((u) => s.names[u]).join('、');
    const affected = Object.entries(s.tests).filter(([, v]) => v.length);
    // 要改／要補文件＝有事要做，算失敗（11-20 使用者：沒寫到就是問題）；B 段做好後改成接著寫草稿
    const status = fix.length || s.noDoc.length ? '失敗' : '完成';
    const result = [
      `比了什麼：${M} ${s.urls.length} 頁${s.whole ? '（整個模組）' : `（${names(s.urls)}）`}；規則「已更版」`,
      `畫面：${changed.length ? `變了 ${changed.length} 頁：${changed.map((p) => `${p.name}（${p.change}）`).join('；')}` : '沒有變化'}`,
      `頁面物件：換上 ${s.pom.filter((p) => p.done).length} 頁${s.pom.some((p) => !p.done) ? `；沒換 ${s.pom.filter((p) => !p.done).length} 頁` : ''}`,
      `文件：要改 ${fix.length} 頁${fix.length ? `：${fix.map((p) => p.name).join('、')}` : ''}；要補文件 ${s.noDoc.length} 頁${s.noDoc.length ? `：${names(s.noDoc)}` : ''}；一直對不上 ${old.length} 頁（低優先）`,
      `可能受影響的業務流程測試（只列、沒跑）：${affected.length ? affected.map(([, v]) => v.join('、')).join('、') : '沒有測試寫到這些頁'}`,
      ...(s.verifyNote ? [s.verifyNote] : []),
      `報告：${s.reportFile}；AI 0 次`,
    ].join('\n');
    d.updateJob(s.jobId, { status, result, progress: `固定流程（已更版）做完：${status}` });
    return { status, result };
  }

  const stop = (next) => (s) => (s.status ? 'close' : next);
  const g = new StateGraph(State);
  for (const [k, fn] of Object.entries({ readJob, pageCheck, promote, docCheck, selection, verifyLive, impact, writeReport, close })) g.addNode(k, logged(k, fn, logDir, d));
  g.addEdge(START, 'readJob')
    .addConditionalEdges('readJob', stop('pageCheck'))
    .addConditionalEdges('pageCheck', stop('promote'))
    .addEdge('promote', 'docCheck')
    .addConditionalEdges('docCheck', stop('selection'))
    .addEdge('selection', 'verifyLive')
    .addEdge('verifyLive', 'impact')
    .addEdge('impact', 'writeReport')
    .addEdge('writeReport', 'close')
    .addEdge('close', END);
  return g.compile({ checkpointer, ...(interruptAfter ? { interruptAfter } : {}) });
}

// ---------- 共用前置：確認畫面是新的（契約 13 節改 1，11-24 使用者；11-27 改成頁層級，P21／P17）----------
// 業務流程（畫面版）、篩選、跑一輪開跑前叫：重拍、跟更版前比、換上頁面物件（舊版備份、沿用實測過的參數）。
// 紀錄 state/fresh/<代碼>.json＝{ pages: { "<完整頁網址>": { day, at, change, pom } } }：每頁今天拍過、換好了沒。
//   舊格式 { day, at, brief }（11-27 前，整模組一筆）照讀：當成那天整個模組都拍過。
//   pages 沒給（跑一輪、推不出這張單用到哪些頁）＝整個模組；有給＝只拍這幾頁裡今天還沒拍過的，都拍過就跳過。
//   force（背景「強制重拍」）＝照給的範圍全部重拍。
//   只有拍到、重產成功、換上（或確認不用換：沒有頁面物件）的頁才記今天做過；失敗的不記，下一張單會補拍（P17）。
// 已更版工單（上面 promote）換好的頁也記進同一份。失敗不擋後面的測試，只回一行說明。
const FRESH_DIR = paths.state('fresh');
const nowAt = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 19);

// 讀紀錄 → { pages }；舊格式展開成 allUrls 每頁一筆
export function readFresh(mark, allUrls = []) {
  let j = null;
  try { j = JSON.parse(fs.readFileSync(mark, 'utf8')); } catch { return { pages: {} }; }
  if (j?.pages && typeof j.pages === 'object') return { pages: j.pages };
  if (j?.day) return { pages: Object.fromEntries(allUrls.map((u) => [u, { day: j.day, at: j.at, change: '', pom: `舊紀錄：${j.brief || '整模組'}` }])) };
  return { pages: {} };
}
// 讀 → 合併這幾頁 → 寫回（呼叫端要拿著模組鎖，不然兩張單同時寫會掉一筆）
export function markFresh(mark, entries, day, allUrls = []) {
  if (!entries.length) return;
  const rec = readFresh(mark, allUrls);
  const at = nowAt();
  for (const e of entries) rec.pages[e.url] = { day, at, change: e.change || '', pom: e.pom || '', ...(e.pending ? { pending: e.pending } : {}) };
  fs.mkdirSync(path.dirname(mark), { recursive: true });
  fs.writeFileSync(mark, JSON.stringify(rec, null, 1));
}
// pageCheck 的結果＋每頁換上的結果 → [{ url, name, ok, change, pom }]
export function pageOutcome(r, urls, pomOf) {
  const byUrl = (r?.pages || []).some((p) => p.url);
  return urls.map((u, i) => {
    const p = byUrl ? r.pages.find((x) => x.url === u) : r?.pages?.[i];
    const pm = pomOf(u) || { done: false, why: '沒換' };
    if (!p) return { url: u, ok: false, change: '這次沒拍到', pom: '' };
    const shot = p.ok !== false && !/❌/.test(p.change || '');
    // 不用換＝這頁沒有頁面物件，或候選跟現有一樣（promotePom 回 same，不換也不備份）
    const pom = pm.done ? '已換上' : p.hasModel === false ? '不用換（沒有頁面物件）' : pm.same ? '不用換（頁面物件沒有變化）' : pm.diff ? '有差異、沒換上（只讀）' : `沒換：${pm.why || ''}`;
    return { url: u, name: p.name, ok: shot && (!!pm.done || !!pm.same || !!pm.diff || p.hasModel === false), change: p.change, pom, diff: !!pm.diff };
  });
}

// 還在等人回答「改版還是缺陷」的頁 → 受影響的測試（retest 先不跑）
export function blockedOf(rec, urls) {
  return urls.flatMap((u) => (rec.pages[u]?.pending?.tests || []).map((test) => ({ test, url: u, why: rec.pages[u].pending.text, card: rec.pages[u].pending.card })));
}

// 處理已回答的「改版還是缺陷」：改版 → metadata 照新畫面改、受影響的測試開改測試單；缺陷 → 開缺陷單、知識不改。
// 兩種都清掉 pending（測試不再擋）。回一段給工單結果看的字。
export function resolveAnswers(module, mark, urls, allUrls, d) {
  const rec = readFresh(mark, allUrls);
  const notes = [];
  let touched = false;
  for (const u of urls) {
    const p = rec.pages[u]?.pending;
    if (!p) continue;
    let ans = null;
    try { ans = d.answerOf(p.card); } catch { ans = null; }
    if (!ans) continue;
    const meta = d.metaOf(u);
    const name = meta?.頁名 || u;
    try {
      if (ans === '改版') {
        if (meta) {
          for (const g of p.gone || []) meta.畫面[g.kind] = (meta.畫面[g.kind] || []).filter((n) => n !== g.name);
          for (const a of p.added || []) meta.畫面[a.kind] = [...(meta.畫面[a.kind] || []), a.name];
          d.writeMeta(u, meta, `改版（${p.card}）：${p.text}`);
        }
        const ids = (p.tests || []).map((test) => { try { return d.editTest({ module, test, need: `畫面改版（${p.card} 回答改版）：${p.text}。照現在的畫面改這支測試（頁面物件會照新的知識重產）。` }); } catch (e) { return `開單失敗：${e.message}`; } });
        notes.push(`${name}：你回答改版，知識已更新${ids.length ? `、開了改測試單 ${ids.join('、')}` : ''}`);
      } else if (ans === '缺陷') {
        const bug = d.createBug({ module, name, url: u, text: p.text });
        notes.push(`${name}：你回答缺陷，已開缺陷（${bug}），知識不改`);
      } else continue;
      delete rec.pages[u].pending;
      touched = true;
    } catch (e) { notes.push(`${name}：處理回答失敗（${e.message}），下次再試`); }
  }
  if (touched) fs.writeFileSync(mark, JSON.stringify(rec, null, 1));
  return notes.length ? `；${notes.join('；')}` : '';
}

export function ensureFresh(module, { pages, force = false, deps = {}, dir, freshDir = FRESH_DIR, day = today() } = {}) {
  const d = { ...defaultDeps, ...deps };
  const code = MODULE_CODE[module];
  if (!code) return { module, note: `${module}：不認得的模組，沒確認畫面` };
  const mark = path.join(freshDir, `${code}.json`);
  const all = d.modulePages(module).map((p) => p.url);
  const scope = pages?.length ? [...new Set(pages)] : all;
  if (!scope.length) return { module, note: `${module}：沒有可以拍的頁` };
  const what = pages?.length ? `這張單用到的 ${scope.length} 頁` : `整個模組 ${scope.length} 頁`;
  const resolved = resolveAnswers(module, mark, scope, all, d);
  const todoOf = () => { const rec = readFresh(mark, all); return force ? scope : scope.filter((u) => rec.pages[u]?.day !== day); };
  const skip = () => {
    const rec = readFresh(mark, all);
    const last = scope.map((u) => String(rec.pages[u]?.at || '')).sort().at(-1) || '';
    return { module, skipped: true, blocked: blockedOf(rec, scope), shot: 0, skippedPages: scope.length, failed: 0, note: `${module}：${what}今天都確認過畫面（最後 ${last.slice(11, 16)}），跳過 ${scope.length} 頁、沒重拍${resolved}` };
  };
  if (!todoOf().length) return skip();
  // 拿模組鎖再拍、換頁面物件（11-27 P20）：別張單正在跑這個模組的測試時，換掉 pom/ 會讓它跑到一半換版；
  // 兩張單同時進來也只拍一次——等到鎖後重新讀紀錄，只拍仍沒拍過的頁
  let release = () => {};
  try { release = d.lock(code, `確認畫面（${module}）`); } catch (e) { return { module, note: `${module}：${e.message}，沒確認畫面，測試照舊用現有頁面物件` }; }
  try {
    const todo = todoOf();
    if (!todo.length) return skip();
    const skipped = scope.length - todo.length;
    // 沒指定 dir 時每次一個時間資料夾（11-27 使用者：結果不要被蓋掉）
    const stamp = nowAt().replace(/[-:]/g, '').replace('T', '_');
    const r = d.pageCheck(todo, 'fresh', dir || flowPath(`_fresh_${code}`, stamp), { code });
    if (!r.pages.length) return { module, shot: 0, skippedPages: skipped, failed: todo.length, note: `${module}：重拍沒做完（結束碼 ${r.status}），${todo.length} 頁沒記、下一張單補拍；測試照舊用現有頁面物件` };
    // 12-11 止血（架構檢討 階段 0）：只比、不換上。12-10 原料少的機器重產出骨架、換上就把好的頁面物件蓋掉（.112 4 頁、本機 3 頁）。
    //   有差異 → 測試照舊用現有頁面物件；要換上由人開「已更版」單（update_doc 那條才換）
    const pom = Object.fromEntries(todo.map((u) => { try { return [u, d.promotePom(u, { cand: r.cand, dry: true })]; } catch (e) { return [u, { done: false, why: e.message }]; } }));
    const out = pageOutcome(r, todo, (u) => pom[u]);
    // 12-11 第一件：這次的畫面跟 metadata（知識正本）比；不一樣就問人改版還是缺陷，回答前知識不改、受影響的測試先不跑
    for (const x of out) {
      if (!x.ok) continue;
      const meta = d.metaOf(x.url), yaml = r.snap && d.readSnap(r.snap, x.url);
      if (!meta || !yaml) continue;
      const diff = metaDiff(meta, yaml);
      if (diff.same) continue;
      const text = describeDiff(diff);
      const tests = affectedTests(meta, diff.gone);
      const key = `畫面差異:${x.url}:${crypto.createHash('sha1').update(text).digest('hex').slice(0, 10)}`;
      let card = '';
      try { card = d.askDiff({ module, url: x.url, name: x.name || meta.頁名, text, tests, key }); } catch (e) { card = `開問題失敗：${e.message}`; }
      x.pending = { text, tests, key, card, gone: diff.gone, added: diff.added };
    }
    const good = out.filter((x) => x.ok), bad = out.filter((x) => !x.ok);
    markFresh(mark, good, day, all);
    const changed = out.filter((x) => x.change && x.change !== '沒有變化' && x.change !== '這次沒拍到' && !/❌/.test(x.change));
    const nameOf = (x) => x.name || x.url;
    const brief = [`${what}：拍 ${todo.length} 頁`, `跳過 ${skipped} 頁（今天拍過）`, `失敗 ${bad.length} 頁${bad.length ? `（${bad.map(nameOf).join('、')}，沒記、下一張單補拍）` : ''}`,
      `畫面有變 ${changed.length} 頁`].join('；');
    const pend = out.filter((x) => x.pending);
    const pendNote = pend.length ? `；畫面跟頁面知識不一樣 ${pend.length} 頁（${pend.map((x) => `${nameOf(x)}：${x.pending.text}`).join('｜')}），已問你改版還是缺陷${pend.some((x) => x.pending.tests.length) ? `，回答前先不跑：${[...new Set(pend.flatMap((x) => x.pending.tests))].join('、')}` : ''}` : '';
    const diffs = out.filter((x) => x.diff);
    const diffNote = diffs.length ? `；頁面物件跟重產的不一樣 ${diffs.length} 頁（${diffs.map(nameOf).join('、')}），沒換上、測試照舊；要換上開「已更版」單` : '';
    const blocked = blockedOf(readFresh(mark, all), scope);
    return { module, changed, diffs: diffs.map((x) => x.url), blocked, shot: todo.length, skippedPages: skipped, failed: bad.length, note: `${module}：${brief}${changed.length ? `（${changed.map(nameOf).join('、')}）` : ''}${diffNote}${pendNote}${resolved}` };
  } catch (e) { return { module, note: `${module}：確認畫面失敗（${e.message}），測試照舊用現有頁面物件` }; } finally { release(); }
}
