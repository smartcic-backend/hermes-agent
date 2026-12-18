import { flowDir } from './flow_dir.mjs';
import { logExtra } from './flow_log.mjs';
import { failReason } from '../lib/fail_reason.mjs';
// 固定流程：比對文件（11-13 使用者：文件員要能比對文件跟現在畫面的差異；辦公室「交辦工作 › 比對文件」開的單）。
// 11-24 使用者改成全 AI 判斷：不再用 aria 快照逐字比、不再拿舊快照當對照組；AI 直接看「文件文字＋文件截圖」vs「現在畫面截圖」。
// 一張單只比一頁、AI 只問一次（使用者：不要丟一堆給 AI；額度整個辦公室共用）——背景沒有剛好一頁的網址就退回不跑。
// 讀工單 → 找這頁的操作說明 → 拍現在的畫面（頁面＋點開只開視窗的按鈕，唯讀）→ 整理文件圖 → AI 判斷一次 → 寫報告 → 回寫工單。
// AI 判「文件要改」→ 流程裡接著寫草稿（AI 再問一次、只送文字；11-24 使用者：不另開工單等總管）→ 存 文件草稿/、開問題卡等人核對（核對後才發佈），工單等人決定。
// 工單：標題「比對文件：<模組> › <頁>」；背景寫那一頁的 /<代碼>/#/<頁> 網址。
//
//   import { buildDocCompare, DOC_STEPS } from './doc_compare.mjs'
//   const g = buildDocCompare(deps, { checkpointer, interruptAfter, logDir })
//
// deps 可整包換掉（單元測試不碰 Notion、不開瀏覽器、不跑腳本、不叫 AI）。
// 注意：defaultDeps 裡的 docCheck／selection／verifyLive 和 judgePages 是「已更版」流程（update_doc.mjs）在用，比對文件已經不用。
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { writeMeta, writeStatus } from './local_status.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { matchJob } from '../jobs/dispatch_table.mjs';
import { 模組代碼表 } from '../lib/modules.mjs';
import { askAI, askAIImages, QA_PROFILE, isAiDown, aiDownText } from './ask_ai.mjs';
import { fetchPageDoc } from '../doc/fetch_doc_center.mjs';
import { jobFromStdout } from '../jobs/job_schema.mjs';
import { draftHash } from './doc_publish.mjs';
import { stepNames } from './flow_steps.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';

export const DOC_RULES = ['比對文件'];
const rel = (f) => path.relative(ROOT, f).replace(/\\/g, '/');
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

// 跑專案腳本，輸出導到檔案（doc_check --all 的 JSON 很大，不經 pipe）；回 { status, out }
// errFile：stderr 另存（doc_check 會在 stderr 印「找不到文件」警告，跟 JSON 混在一起就解析不了——11-13 第一次實跑踩到）
function runTo(script, args, outFile, timeout, errFile = outFile) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const fd = fs.openSync(outFile, 'w');
  const fe = errFile === outFile ? fd : fs.openSync(errFile, 'w');
  try {
    const r = spawnSync(process.execPath, [script, ...args], { cwd: ROOT, windowsHide: true, stdio: ['ignore', fd, fe], timeout });
    return { status: r.status ?? 1, out: outFile };
  } finally { fs.closeSync(fd); if (fe !== fd) fs.closeSync(fe); }
}
const errOf = (f) => f.replace(/\.json$/, '.err.log');
// 子程式失敗的原因：從 log 抓、翻成人話（共用 lib/fail_reason.mjs，12-17 #7）；以前貼最後 3 行原文
const tail = (f) => { try { const r = failReason(fs.readFileSync(f, 'utf8')); return r.line && r.line !== r.why ? `${r.why}（記錄：${r.line}）` : r.why; } catch { return ''; } };
const node = (script, args) => spawnSync(process.execPath, [script, ...args], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 120000 });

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
  // 拍整頁快照（唯讀：只開頁、等資料載完）；工單指定頁＝只拍那幾頁，沒指定＝整個模組（11-24 使用者：只比 1 頁卻拍 44 頁）
  snapshot(dir, code, log, pages = []) {
    fs.rmSync(dir, { recursive: true, force: true });
    const r = runTo('scripts/explore/page_snapshot.mjs', [dir, `--only=${pages.length ? pages.join(',') : code}`], log, 30 * 60e3);
    const n = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.yaml')).length : 0;
    if (!n) throw new Error(`快照沒拍到（結束碼 ${r.status}）：${tail(log)}`);
    return n;
  },
  // 文件：.89 文件中心今天的（fetch_doc_center.mjs ensureAllDocs，今天抓過就沿用；12-03 起不退回 9 月的本機副本，抓不到就丟錯、那張單失敗）
  // 對照組：state/page-snapshots 裡最新那份整頁快照——只有「跟它比新出現的不一致」才算要改（11-13 第一次實跑 36 頁報 35 頁要改，多半是一直都對不上的舊問題）
  // 已更版流程（update_doc.mjs）用
  async sources() {
    const latest = (dir, re) => { try { return fs.readdirSync(dir).filter((f) => re.test(f)).sort().at(-1); } catch { return undefined; } };
    const docs = await (await import('../doc/fetch_doc_center.mjs')).ensureAllDocs();
    const before = latest(paths.state('page-snapshots'), /^\d{4}-\d{2}-\d{2}$/);
    // 相對專案根（state/page-snapshots/<日期>）：當 doc_check 的參數、也記在工單裡，寫法跟以前一樣
    return { docs, before: before ? paths.rel(paths.state('page-snapshots', before)) : '' };
  },
  docCheck(snap, out, src = {}) {
    const extra = [...(src.docs ? [`--docs=${src.docs}`] : []), ...(src.before ? [`--before-snap=${src.before}`] : [])];
    const r = runTo('scripts/doc/doc_check.mjs', ['--all', '--json', `--snap=${snap}`, ...extra], out, 10 * 60e3, errOf(out));
    if (r.status) throw new Error(`doc_check 失敗：${tail(errOf(out)) || tail(out)}`);
    return JSON.parse(fs.readFileSync(out, 'utf8'));
  },
  selection(inFile, snap, code, out) {
    const r = runTo('scripts/doc/doc_check_selection.mjs', [`--in=${inFile}`, `--snap=${snap}`, `--only=${code}`], out, 10 * 60e3, errOf(out));
    if (r.status) throw new Error(`doc_check_selection 失敗：${tail(errOf(out)) || tail(out)}`);
    return JSON.parse(fs.readFileSync(out, 'utf8'));
  },
  verifyLive(inFile, out, log) {
    const r = runTo('scripts/doc/doc_verify_live.mjs', [`--in=${inFile}`, `--out=${out}`], log, 60 * 60e3);
    if (!fs.existsSync(out)) throw new Error(`doc_verify_live 沒產出結果（結束碼 ${r.status}）：${tail(log)}`);
    return JSON.parse(fs.readFileSync(out, 'utf8'));
  },
  // 確認畫面是新的（契約_更版與文件一條流程 13 節）：動態載入，避免跟 update_doc.mjs 互相 import
  async ensureFresh(module, o) { return (await import('./update_doc.mjs')).ensureFresh(module, o); },
  ask: (profile, prompt) => askAI(profile, prompt, { skill: 'compare-doc' }),
  writeReport(file, text) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, 'utf8'); },
  saveImage(src, dest) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(src, dest); },
  openDraftJob({ title, module, background }) {
    const r = node('scripts/jobs/job.mjs', ['open', `--title=${title}`, '--kind=寫文件', `--module=${module}`, `--background=${background}`, '--by=固定流程（比對文件）', '--source=人工點測試', '--json']);
    if (r.status) throw new Error(`開草稿工單失敗：${(r.stderr || r.stdout || '').trim().slice(0, 200)}`);
    const { id } = jobFromStdout(r.stdout); // 不從網址抓 id：標題段有數字會黏在 id 前面（11-13 踩過）
    // 叫醒 notion_watch 馬上派（不用等 5 分鐘）
    spawnSync(process.execPath, ['scripts/notion/notion_watch.mjs', '--once', '--wake'], { cwd: ROOT, windowsHide: true, timeout: 120000 });
    return id;
  },
  // 這頁對哪份操作說明：比對那一頁時才從 .89 抓（照 .89 文件樹對頁、只抓那一份，存 state/doc-center-live/<今天>/）→ { mod, name, page, rel, src }。
  // 12-03：抓不到就丟錯、讓單子失敗，不退回 9 月的本機副本。docCenter＝開文件中心的函式（單元測試換假的）
  docCenter: undefined, docOut: undefined,
  async findDoc(page) {
    return fetchPageDoc(page, { ...(this.docCenter ? { open: this.docCenter } : {}), ...(this.docOut ? { outDir: this.docOut } : {}) });
  },
  // 現在畫面截圖（scripts/doc/doc_ai_shots.mjs，唯讀）→ [{ file, what }]，file 是絕對路徑
  shots(page, dir, log) {
    const r = runTo('scripts/doc/doc_ai_shots.mjs', [`--page=${page}`, `--out=${dir}`], log, 10 * 60e3);
    let list = []; try { list = JSON.parse(fs.readFileSync(path.join(dir, 'shots.json'), 'utf8')); } catch { /* 沒拍到 */ }
    if (!list.length) throw new Error(`畫面沒拍到（結束碼 ${r.status}）：${tail(log)}`);
    return list.map((x) => ({ ...x, file: path.join(dir, x.file) }));
  },
  // 文件圖＋文字（scripts/doc/doc_ai_images.mjs）→ { text, images: [{ label, file, heading }], dropped }
  docImages(src, dir, log) {
    const r = runTo('scripts/doc/doc_ai_images.mjs', [`--doc=${src}`, `--out=${dir}`], log, 10 * 60e3);
    if (r.status) throw new Error(`文件圖整理失敗：${tail(log)}`);
    const j = JSON.parse(fs.readFileSync(path.join(dir, 'images.json'), 'utf8'));
    return { text: fs.readFileSync(path.join(dir, 'doc.md'), 'utf8'), images: j.images.map((x) => ({ ...x, file: path.join(dir, x.file) })), dropped: j.dropped || [] };
  },
  // 草稿的〔待確認〕：AI 自己上 .89 查一題（scripts/doc/doc_probe.mjs，唯讀）→ { 結果, 答, 圖: [{ file, what }], aiCalls }
  // steps：最多幾步（每步 AI 最多 2 次），由流程依剩下的 AI 額度算（11-27 契約戊）
  probe(page, question, dir, log, { steps = PROBE_STEPS } = {}) {
    runTo('scripts/doc/doc_probe.mjs', [`--page=${page}`, `--question=${question}`, `--out=${dir}`, `--steps=${steps}`], log, 30 * 60e3);
    try { return JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8')); }
    catch { return { 結果: '查不到', 答: `查證腳本沒跑完：${tail(log)}`, 圖: [], aiCalls: 0 }; }
  },
  askImages: (profile, prompt, images) => askAIImages(profile, prompt, images, { skill: 'compare-doc' }),
  askText: (profile, prompt) => askAI(profile, prompt, { timeoutMs: 10 * 60e3, skill: 'compare-doc' }),
  readDoc: (f) => fs.readFileSync(f, 'utf8'),
  saveText(file, text) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, 'utf8'); },
  // 文件中心的圖（唯讀 GET，跟 fetch_manual_images 一樣，使用者 10-08 同意）→ 存本機給預覽用
  async fetchImage(url, dest) {
    loadEnv();
    const B = (process.env.TEST_BASE_URL || '').replace(/\/$/, '');
    const r = await fetch(encodeURI(B + url));
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
  },
  // 問題卡（scripts/jobs/question_card.mjs open --json）→ 卡號
  openCard(args) {
    const r = node('scripts/jobs/question_card.mjs', ['open', ...args, '--json']);
    if (r.status) throw new Error((r.stderr || r.stdout || '').trim().slice(0, 200));
    return JSON.parse(r.stdout).card.id;
  },
  report(step, s, phase) {
    const task = `${s.job?.工單 || s.jobId}（固定流程）`;
    const n = DOC_ORDER.indexOf(step) + 1;
    if (phase === 'done') node('scripts/office/ai_status.mjs', ['done', '--role=文件員', `--note=${task}：${s.status || '完成'}`]);
    else {
      if (step === 'readJob') node('scripts/office/ai_status.mjs', ['start', '--role=文件員', `--task=${task}`, `--total=${DOC_ORDER.length}`]);
      node('scripts/office/ai_status.mjs', ['step', '--role=文件員', `--n=${n}`, `--name=${DOC_STEPS[step]}`, `--total=${DOC_ORDER.length}`]);
    }
  },
};

// 辦公室畫面用：每步中文名（步驟表只有一份：flow_steps.json，plugin_api.py 也讀它）
export const DOC_STEPS = stepNames('比對文件');
const DOC_ORDER = Object.keys(DOC_STEPS);

const keep = (d) => Annotation({ reducer: (_, b) => b, default: () => d });
const State = Annotation.Root({
  jobId: keep(''), job: keep(null), rule: keep(''),
  module: keep(''), code: keep(''), page: keep(''), doc: keep(null),
  shotList: keep([]), docImg: keep(null), verdict: keep(null), aiCalls: keep(0), aiNote: keep(''), aiDown: keep(''),
  probes: keep([]), probeNote: keep(''), capNote: keep(''),
  reportFile: keep(''), imgDir: keep(''), draftFile: keep(''), card: keep(''), draftNote: keep(''),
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
      fs.appendFileSync(path.join(logDir, `${s.jobId}.jsonl`), JSON.stringify({ step: name, ms: Date.now() - t0, at: new Date().toISOString(), flow: '比對文件', ...(out?.status ? { status: out.status } : {}), ...logExtra(name, out) }) + '\n', 'utf8');
    }
    return out;
  };
}

// 圖表右上選單、縮放這類字：選單要點開圖表才有，verify_live 也不點（點了會下載），一律不算要改
export const CHART_WORDS = /圖表|放大到該範圍|縮放|下載\s*(CSV|PNG|PDF|SVG|JPEG)|全螢幕|列印/;
// 一頁要不要改（11-13 第一次實跑：36 頁報 35 頁要改，多半是一直都對不上的舊問題 → 收緊）：
//   新的＝跟對照組（最新一份整頁快照）比新出現的不一致，且上 .89 也找不到 → 要改（自動開草稿）；
//   舊的＝對照組就已經對不上 → 低優先，只列報告；勾選框 ✗（文件寫勾選、畫面沒有勾選框）也算要改（很少誤報）
//   doc_check 舊格式沒有 newMissing → 全部當新的
export function judgePages(rows, verify, sel) {
  const v = new Map((verify || []).map((x) => [x.page, x]));
  const sl = new Map((sel || []).map((x) => [x.page, x]));
  return rows.map((r) => {
    const vr = v.get(r.page);
    const still = (vr ? vr.still : r.missing).filter((t) => !CHART_WORDS.test(t));
    const chart = r.missing.filter((t) => CHART_WORDS.test(t));
    const found = vr ? vr.found : [];
    const fresh = new Set(r.newMissing ?? r.missing);
    const newStill = still.filter((t) => fresh.has(t));
    const oldStill = still.filter((t) => !fresh.has(t));
    const selNote = sl.get(r.page)?.判斷 || '';
    const fix = newStill.length > 0 || /^✗/.test(selNote);
    return { name: r.name, page: r.page, doc: r.doc, still, newStill, oldStill, chart, found, unmentioned: r.unmentioned || [], sel: selNote, verified: !!vr, fix };
  });
}

export const VERDICTS = ['對得上', '文件要改', '要上.89看'];
// AI 只問一次：文件文字（圖換成 [文件圖NN]）＋圖。圖的路徑由 askImages 交給 AI（標籤寫在提示裡）
export function aiPrompt({ module, name, page }, docText, docImages, shots) {
  return ['資料腳本都準備好了：不要查檔、不要下指令，只看下面的文字和附的圖，直接回答。',
    `頁面：${module} › ${name}（${page}）`,
    '任務：比對「操作說明」跟「現在的畫面」，找出文件跟畫面對不上的地方（按鈕、欄位、頁籤、視窗內容、名稱、操作步驟）。',
    '只回一行 JSON：{"結論":"對得上|文件要改|要上.89看","差異":[{"文件":"文件寫的／文件圖NN","畫面":"現在畫面是什麼樣／畫面圖NN","建議":"文件該怎麼改，或要人看哪裡"}],"理由":"一句話"}',
    '', '=== 附的圖 ===',
    ...docImages.map((x) => `- ${x.label}：文件「${x.heading}」那段的截圖`),
    ...shots.map((x, i) => `- 畫面圖${String(i).padStart(2, '0')}：現在的${x.what}`),
    '', '=== 操作說明（文字） ===', docText.slice(0, 12000)].join('\n');
}
export function parseVerdict(text = '') {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const k = String(j.結論 || '').replace(/\s/g, '');
    return VERDICTS.includes(k) ? { 結論: k, 差異: Array.isArray(j.差異) ? j.差異 : [], 理由: j.理由 || '' } : null;
  } catch { return null; }
}
const md = (s) => String(s ?? '').replace(/\|/g, '／').replace(/\n/g, ' ');

// ── 要上.89看 的下一步（11-27 契約戊 C1／C3）──
// 使用者定的原則：一張單只比一頁、判斷只問一次、額度跟別的流程共用 → probe 每題另計、再判一次也算一次，全部加總不超過 AI_MAX
export const PROBE_MAX_Q = 5;   // 要上.89看 一次最多查幾項（其餘寫明沒查、交人）
export const PROBE_STEPS = 5;   // doc_probe 每題最多幾步（每步 AI 最多 2 次）
export const AI_MAX = 24;       // 一張單 AI 總次數上限：判斷＋probe＋再判＋草稿＋草稿〔待確認〕probe＋改草稿
export const NO_ITEMS = 'AI 沒列出要看哪幾項（判要上.89看但差異是空的）';
const REJUDGE_RESERVE = 3; // 要上.89看 的 probe 要留給後面的次數：再判 1＋寫草稿最多 2
// probe 這題能給幾步：留 reserve 次給後面（再判、寫草稿），每步算 2 次；0＝額度不夠、不查
export const probeSteps = (used, reserve = 0, max = AI_MAX) => Math.max(0, Math.min(PROBE_STEPS, Math.floor((max - used - reserve) / 2)));
const itemLine = (x) => `文件：${String(x.文件 ?? '').trim() || '—'}／畫面：${String(x.畫面 ?? '').trim() || '—'}／要看：${String(x.建議 ?? '').trim() || '—'}`;
// 差異 → 要上 .89 查的問題（照 AI 列的順序，最多 max 題）
export function probeQuestions(v, max = PROBE_MAX_Q) {
  return (v?.差異 || []).slice(0, max).map((item) => ({
    item,
    q: `文件寫：${String(item.文件 ?? '').trim()}；現在畫面：${String(item.畫面 ?? '').trim()}；要確認：${String(item.建議 ?? '').trim() || '畫面上是不是跟文件寫的一樣'}`.slice(0, 300),
  }));
}
// 判斷結果怎麼走：retry＝重問（沒照格式、或要上.89看卻沒列項目）；probe＝逐項上 .89 查；draft＝寫草稿；done＝對得上
export function routeVerdict(v) {
  if (!v) return { route: 'retry', why: 'AI 沒照格式回' };
  if (v.結論 === '要上.89看' && !v.差異.length) return { route: 'retry', why: NO_ITEMS };
  if (v.結論 === '要上.89看') return { route: 'probe', questions: probeQuestions(v) };
  return { route: v.結論 === '文件要改' ? 'draft' : 'done' };
}
// 查完再判一次：原提示＋查證結果（查證圖跟在原本的圖後面）
export function rejudgePrompt(base, probes, pics) {
  return [base, '', '=== 上 .89 查證結果（你上一次判「要上.89看」列的項目，已經由查證腳本逐項上 .89 點開看過）===',
    ...probes.map((p, i) => `${i + 1}. ${p.q} → ${p.結果 === '答到' ? `答：${p.答}` : p.結果 === '沒查' ? `沒查（${p.答}）` : `查不到（${p.答}）`}`),
    ...(pics.length ? ['查證圖：', ...pics.map((p) => `- ${p.label}：${p.what}`)] : []),
    '現在請再判一次：查到的項目照查到的內容判「對得上」或「文件要改」；只有查不到、沒查的項目才留在「要上.89看」，而且每一項都要寫進「差異」。格式同上，只回一行 JSON。'].join('\n');
}

// 每處差異附上 AI 指到的圖（11-24 使用者：找到不一樣順便截圖）：文件舊截圖 vs 現在畫面，存在報告旁的 <報告名>_圖/，草稿可以直接拿現在的截圖用
// 回 { lines（報告的 markdown 行）, dir, saved（存了幾張） }
export function diffShots(diffs, docImages, shotList, file, saveImage) {
  const base = path.basename(file, '.md') + '_圖';
  const dir = path.join(path.dirname(file), base);
  const imgOf = new Map([...docImages.map((x) => [x.label, x.file]), ...shotList.map((x, i) => [`畫面圖${String(i).padStart(2, '0')}`, x.file])]);
  const refs = (t) => {
    const ls = [...new Set(String(t || '').match(/文件圖示表|文件圖\d{2}|畫面圖\d{2}/g) || [])];
    // 小圖拼進圖示表的文件圖沒有單獨的檔 → 附圖示表
    return [...new Set(ls.map((l) => (imgOf.has(l) ? l : /^文件圖/.test(l) && imgOf.has('文件圖示表') ? '文件圖示表' : '')).filter(Boolean))];
  };
  const saved = new Set();
  const pic = (l) => {
    const f = `${l}.png`;
    if (!saved.has(l)) { try { saveImage(imgOf.get(l), path.join(dir, f)); saved.add(l); } catch { return `（${l} 存不了）`; } }
    return `![${l}](${encodeURI(`${base}/${f}`)})`;
  };
  const lines = ['## 截圖（每處差異：文件舊截圖 vs 現在畫面）', ''];
  diffs.forEach((x, i) => {
    const docPics = refs(x.文件), nowPics = refs(x.畫面);
    lines.push(`### ${i + 1}. ${md(x.文件).slice(0, 60)}`, '');
    // 左右並排（11-25 使用者：像 diff 那樣左右比）
    lines.push('| 文件（舊） | 現在畫面 |', '|---|---|',
      `| ${docPics.length ? docPics.map(pic).join(' ') : '（AI 沒指到文件圖）'} | ${nowPics.length ? nowPics.map(pic).join(' ') : '（AI 沒指到畫面圖，要上 .89 看）'} |`, '');
  });
  return { lines, dir, saved: saved.size };
}

// 寫草稿的提示（只送文字）：原文件（圖保留原連結）＋判好的差異＋可用的現在畫面圖；AI 回整份改好的 markdown，夾在 <<<草稿 … 草稿>>> 中間
export function draftPrompt({ module, name, page }, docText, verdict, shots, report) {
  return ['資料腳本都準備好了：不要查檔、不要下指令、不要用工具，直接寫。',
    `頁面：${module} › ${name}（${page}）。比對報告：${report}`,
    '任務：照下面「要改的地方」改這份操作說明，輸出改好的整份 markdown（只寫草稿，人核對後才發佈）。',
    '輸出格式：第一行 <<<草稿，最後一行 草稿>>>，中間是整份 markdown，前後不要加別的話。',
    '', '=== 要改的地方 ===',
    ...verdict.差異.map((x, i) => `${i + 1}. 文件：${x.文件}\n   畫面：${x.畫面}\n   建議：${x.建議 || '—'}`),
    '', '=== 可用的現在畫面圖 ===', ...shots.map((x) => `- ${x.label}：${x.what}`),
    '', '=== 原文件 ===', String(docText).slice(0, 20000)].join('\n');
}
// 草稿裡的〔待確認：…〕→ 要查的問題（去重，最多 max 題）
export function pendingItems(text = '', max = 10) {
  return [...new Set([...String(text).matchAll(/〔待確認[：:]\s*([^〕]+)〕/g)].map((m) => m[1].trim()))].slice(0, max);
}
// 查完改草稿：只動查到答案的〔待確認〕；查不到的保留
export function resolvePrompt(draft, found, pics) {
  return ['下面是你寫的操作說明草稿，和上 .89 查〔待確認〕的結果。不要查檔、不要用工具，直接改。',
    '- 只改有查到答案的〔待確認〕：把那個〔待確認：…〕換成正式內容（白話、短句，按鈕名照畫面用「」括起來），上一行加 <!-- 依據：上 .89 查證 -->。',
    '- 查不到的〔待確認〕原樣留著。其他段落一個字都不要動。',
    '- 要放圖就寫 ![說明](查證圖NN)，只能用下面列的查證圖。',
    '輸出格式：第一行 <<<草稿，最後一行 草稿>>>，中間是整份 markdown。',
    '', '=== 查證結果 ===',
    ...found.map((x, i) => `${i + 1}. 〔待確認：${x.q}〕→ ${x.結果 === '答到' ? `答：${x.答}` : `查不到（${x.答}）`}`),
    '', '=== 可用的查證圖 ===', ...(pics.length ? pics.map((p) => `- ${p.label}：${p.what}`) : ['（沒有）']),
    '', '=== 草稿 ===', draft].join('\n');
}
export function extractDraft(text = '') {
  const m = String(text).match(/<<<草稿\s*\n([\s\S]*?)\n\s*草稿>>>/);
  return m && m[1].trim().length > 50 ? m[1].trim() + '\n' : '';
}

export function buildDocCompare(deps = defaultDeps, { checkpointer, interruptAfter, logDir = flowDir() } = {}) {
  const d = deps;
  const fdir = (s) => path.join(logDir, `${s.jobId}_doc`);

  async function readJob(s) {
    const j = d.showJob(s.jobId);
    const m = d.matchJob({ title: j.工單, context: j.背景, page: j.頁面 });
    if (!DOC_RULES.includes(m.rule)) return { job: j, rule: m.rule || '', status: '不收', result: m.rule ? `規則「${m.rule}」不是比對文件` : m.why };
    const MODULE_CODE = 模組代碼表();
    const module = Object.keys(MODULE_CODE).find((n) => (j.工單 || '').includes(n)) || (j.模組 || []).find((n) => MODULE_CODE[n]);
    if (!module) return { job: j, rule: m.rule, status: '失敗', result: '工單標題沒寫模組（例：比對文件：資產管理 › IP配發申請）' };
    const code = MODULE_CODE[module];
    const pages = [...new Set((`${j.背景 || ''}\n${j.頁面 || ''}`).match(new RegExp(`/${code}/#/[A-Za-z0-9_/]+`, 'g')) || [])];
    // 一張單只比一頁（11-24 使用者：不要丟一堆給 AI）
    if (pages.length !== 1) return { job: j, rule: m.rule, module, code, status: '失敗', result: pages.length ? `比對文件一張單只比一頁，這張寫了 ${pages.length} 頁：請一頁開一張` : '比對文件一張單只比一頁：背景要寫那一頁的網址（/模組代碼/#/頁），整個模組不接' };
    d.updateJob(s.jobId, { status: '處理中', owner: '文件員', progress: `派工方式：固定流程（比對文件）；${module} ${pages[0]}` });
    return { job: j, rule: m.rule, module, code, page: pages[0] };
  }

  async function findDoc(s) {
    try {
      const doc = await d.findDoc(s.page);
      if (!doc) return { status: '完成', result: `${s.module} ${s.page} 沒有對應的操作說明（.89 文件中心找不到這頁的文件），沒東西可比` };
      return { doc };
    } catch (e) { return { status: '失敗', result: `找操作說明失敗：${e.message}` }; }
  }

  async function shots(s) {
    try { return { shotList: d.shots(s.page, path.join(fdir(s), 'shots'), path.join(fdir(s), 'shots.log')) }; } catch (e) { return { status: '失敗', result: `拍畫面失敗：${e.message}` }; }
  }

  async function docImages(s) {
    try { return { docImg: d.docImages(s.doc.src, path.join(fdir(s), 'docimg'), path.join(fdir(s), 'docimg.log')) }; } catch (e) { return { status: '失敗', result: `整理文件圖失敗：${e.message}` }; }
  }

  // 一頁 AI 只問一次；沒照格式回、或判要上.89看卻沒列項目，才再問一次（最多 2 次）
  // 判「要上.89看」（11-27 契約戊 C1）：AI 列的每一項當問題，用 doc_probe（唯讀）逐項上 .89 查 → 查證結果併進提示再判一次；
  //   查不完的才等人決定，而且列出每一項。probe／再判都在這一步裡（辦公室步驟表不用改），次數全算進 aiCalls、不超過 AI_MAX。
  async function aiJudge(s) {
    const prompt = aiPrompt({ module: s.module, name: s.doc.name, page: s.page }, s.docImg.text, s.docImg.images, s.shotList);
    const images = [...s.docImg.images.map((x) => x.file), ...s.shotList.map((x) => x.file)];
    let calls = 0, note = '', verdict = null, last = null;
    for (let i = 0; i < 2 && !verdict; i++) {
      calls++;
      const p = last ? `${prompt}\n\n（上一次你判「要上.89看」但差異是空的：每一項要看的都要寫進「差異」，一項一筆。）` : prompt;
      try {
        const v = parseVerdict((await d.askImages(QA_PROFILE, p, images)).text);
        const r = routeVerdict(v);
        if (r.route !== 'retry') verdict = v; else { note = r.why; if (v) last = v; }
      } catch (e) {
        // AI 沒開起來：再試一次也一樣，直接停（12-17 #21：以前照樣試第二次，再歸「等人決定」）
        if (isAiDown(e)) return { aiCalls: calls, aiDown: aiDownText(e) };
        note = e.message.slice(0, 200);
      }
    }
    // 兩次都沒照格式／都沒列項目：要上.89看 的那份留著（理由給人看），close 寫明 AI 沒列出項目
    if (!verdict) return { aiCalls: calls, aiNote: note, ...(last ? { verdict: last } : {}) };
    if (verdict.結論 !== '要上.89看') return { verdict, aiCalls: calls };

    const probes = [], pics = [];
    let capped = 0;
    for (const [i, x] of probeQuestions(verdict).entries()) {
      const steps = probeSteps(calls, REJUDGE_RESERVE);
      if (!steps) { capped++; probes.push({ ...x, 結果: '沒查', 答: `AI 次數到上限（${AI_MAX} 次）`, 圖: [], aiCalls: 0 }); continue; }
      let r;
      try { r = d.probe(s.page, x.q, path.join(fdir(s), 'look', String(i + 1).padStart(2, '0')), path.join(fdir(s), `look_${i + 1}.log`), { steps }); }
      catch (e) { r = { 結果: '查不到', 答: `查證失敗：${e.message.slice(0, 120)}`, 圖: [], aiCalls: 0 }; }
      calls += r.aiCalls || 0;
      if (r.aiDown) return { aiCalls: calls, aiDown: r.aiDown }; // 查證時 AI 沒開起來：後面幾項也一樣，停
      probes.push({ ...x, ...r });
      for (const p of r.圖 || []) pics.push({ label: `查證圖${String(pics.length).padStart(2, '0')}`, what: p.what, file: p.file });
    }
    for (const item of verdict.差異.slice(PROBE_MAX_Q)) probes.push({ item, q: itemLine(item), 結果: '沒查', 答: `超過題數上限（一次最多查 ${PROBE_MAX_Q} 項）`, 圖: [], aiCalls: 0 });
    let v2 = null, again = '';
    if (calls < AI_MAX) {
      calls++;
      try {
        v2 = parseVerdict((await d.askImages(QA_PROFILE, rejudgePrompt(prompt, probes, pics), [...images, ...pics.map((p) => p.file)])).text);
        if (!v2) again = '再判 AI 沒照格式回';
        else if (routeVerdict(v2).route === 'retry') { v2 = null; again = '再判 AI 判要上.89看但沒列項目'; }
      } catch (e) { again = `再判失敗：${e.message.slice(0, 120)}`; }
    } else { capped++; again = `AI 次數到上限（${AI_MAX} 次），沒再判`; }
    // 再判沒成功：剩下要人看的＝沒查到的那幾項（查到的答案在報告裡）
    const final = v2 || { 結論: '要上.89看', 差異: probes.filter((p) => p.結果 !== '答到').map((p) => p.item), 理由: verdict.理由 };
    const cnt = (k) => probes.filter((p) => p.結果 === k).length;
    const probeNote = `上 .89 查了 ${probes.length - cnt('沒查')} 項：查到 ${cnt('答到')} 項、查不到 ${cnt('查不到')} 項${cnt('沒查') ? `、沒查 ${cnt('沒查')} 項` : ''}；再判：${v2 ? v2.結論 : `${again}，剩下的照沒查到的列`}`;
    return { verdict: final, aiCalls: calls, probes: probes.map(({ item, q, 結果, 答, 圖 }) => ({ item, q, 結果, 答, 圖: 圖 || [] })), probeNote,
      ...(capped ? { capNote: `AI 次數到上限（${AI_MAX} 次）：${probes.filter((p) => /到上限/.test(p.答)).length} 項沒查${/到上限/.test(again) ? '、沒再判' : ''}，剩下的交人看` } : {}),
      ...(again ? { aiNote: again } : {}) };
  }

  async function writeReport(s) {
    const v = s.verdict;
    const file = paths.reports(today(), '文件比對', `${s.module}_${s.doc.name}_${s.jobId.slice(-6)}.md`);
    const L = [`# 比對文件：${s.module} › ${s.doc.name}（${today()}）`, '',
      `工單 ${s.jobId}；**AI 結論：${v ? v.結論 : '沒判斷到'}**${v?.理由 ? `——${v.理由}` : ''}`, '',
      `- 頁面：\`${s.page}\``, `- 文件：\`${rel(s.doc.src)}\``,
      `- 給 AI 的圖：文件 ${s.docImg.images.length} 張（${rel(path.dirname(s.docImg.images[0]?.file || fdir(s)))}）${s.docImg.dropped.length ? `，另有 ${s.docImg.dropped.length} 張太多沒送` : ''}；現在畫面 ${s.shotList.length} 張（${s.shotList.map((x) => x.what).join('、')}）`,
      `- AI ${s.aiCalls} 次（上限 ${AI_MAX}）${s.aiNote ? `；${s.aiNote}` : ''}${s.capNote ? `；${s.capNote}` : ''}`, ''];
    // 要上.89看 的查證（11-27 契約戊）：每一項問了什麼、查到什麼
    if (s.probes?.length) {
      L.push(`## 上 .89 查證（${s.probes.length} 項）`, '', s.probeNote || '', '', '| # | 要查的 | 結果 | 答／原因 | 查證圖 |', '|---|---|---|---|---|');
      s.probes.forEach((p, i) => L.push(`| ${i + 1} | ${md(p.q)} | ${p.結果} | ${md(p.答)} | ${(p.圖 || []).map((x) => `\`${rel(x.file)}\``).join(' ') || '—'} |`));
      L.push('');
    }
    if (v?.結論 === '要上.89看') {
      L.push(`## 還要人看（${v.差異.length} 項）`, '');
      if (v.差異.length) v.差異.forEach((x, i) => L.push(`${i + 1}. ${md(itemLine(x))}`));
      else L.push(`${NO_ITEMS}：請人照上面 AI 的理由上 .89 看`);
      L.push('');
    }
    let imgDir = '';
    if (v?.差異?.length) {
      L.push('## 對不上的地方', '', '| 文件寫的 | 現在畫面 | 建議 |', '|---|---|---|');
      for (const x of v.差異) L.push(`| ${md(x.文件)} | ${md(x.畫面)} | ${md(x.建議)} |`);
      L.push('');
      const r = diffShots(v.差異, s.docImg.images, s.shotList, file, d.saveImage);
      L.push(...r.lines);
      if (r.saved) imgDir = rel(r.dir);
    }
    d.writeReport(file, L.join('\n') + '\n');
    return { reportFile: rel(file), imgDir };
  }

  // 寫草稿（11-24 使用者：草稿直接在流程裡寫，不另開工單等總管）：AI 判「文件要改」才寫；只送文字（差異已經判好了），AI 再問一次
  // 存 文件草稿/<文件路徑>/<頁>_比對草稿_<日期>_<工單後 6 碼>.md（不蓋人寫過的舊草稿；11-27 起帶工單，同頁同天兩張單不互蓋，P11）；
  // 要換的圖（比對_<日期>_<工單後 6 碼>_畫面圖NN.png）用這次拍的畫面圖；預覽在 比對預覽_<日期>_<工單後 6 碼>/；開問題卡等人核對，核對後才發佈
  async function writeDraft(s) {
    const v = s.verdict;
    if (v?.結論 !== '文件要改') return {};
    const relDoc = s.doc.rel || '';
    const dir = path.join(ROOT, '文件草稿', !relDoc ? path.join(s.module, s.doc.name) : relDoc.replace(/\.md$/, ''));
    const tag = `${today()}_${s.jobId.slice(-6)}`;
    const file = path.join(dir, `${s.doc.name}_比對草稿_${tag}.md`);
    const shotLabels = s.shotList.map((x, i) => ({ label: `畫面圖${String(i).padStart(2, '0')}`, what: x.what, file: x.file }));
    const prompt = draftPrompt({ module: s.module, name: s.doc.name, page: s.page }, d.readDoc(s.doc.src), v, shotLabels, s.reportFile);
    let text = '', note = '', calls = s.aiCalls;
    for (let i = 0; i < 2 && !text; i++) {
      if (calls >= AI_MAX) { note = `AI 次數到上限（${AI_MAX} 次）`; break; }
      calls++;
      try { text = extractDraft((await d.askText(QA_PROFILE, prompt)).text); if (!text) note = 'AI 沒照格式回草稿'; } catch (e) { note = isAiDown(e) ? aiDownText(e) : e.message.slice(0, 200); }
    }
    if (!text) return { draftNote: `草稿沒寫出來（${note}），請人照報告寫`, aiCalls: calls };
    const used = new Set();
    // 〔待確認〕AI 自己上 .89 查（11-25 使用者：上 .89 看也要 AI 做）→ 查到的再請 AI 改草稿一次
    const qs = pendingItems(text);
    const found = [], pics = [];
    let skipped = 0;
    for (const [i, q] of qs.entries()) {
      // AI 額度（11-27 契約戊）：留 1 次給改草稿；不夠就不查，〔待確認〕留給人
      const steps = probeSteps(calls, 1);
      if (!steps) { skipped++; continue; }
      const r = d.probe(s.page, q, path.join(fdir(s), 'probe', String(i + 1).padStart(2, '0')), path.join(fdir(s), `probe_${i + 1}.log`), { steps });
      calls += r.aiCalls || 0;
      found.push({ q, ...r });
      for (const p of r.圖 || []) pics.push({ label: `查證圖${String(pics.length).padStart(2, '0')}`, what: p.what, file: p.file });
    }
    const answered = found.filter((x) => x.結果 === '答到').length;
    if (answered && calls < AI_MAX) {
      calls++;
      try {
        const t2 = extractDraft((await d.askText(QA_PROFILE, resolvePrompt(text, found, pics))).text);
        if (t2) text = t2.replace(/\]\((查證圖\d{2})\)/g, (m, l) => {
          const p = pics.find((x) => x.label === l);
          if (!p) return m;
          const f = `比對_${tag}_${l}.png`;
          try { d.saveImage(p.file, path.join(dir, f)); used.add(l); } catch { return m; }
          return `](${f})`;
        });
      } catch { /* 改不了就用原草稿，〔待確認〕留給人 */ }
    }
    const probeNote = qs.length ? `〔待確認〕${qs.length} 處：AI 上 .89 查到 ${answered} 處、剩 ${pendingItems(text, 99).length} 處要人看${skipped ? `（AI 次數到上限（${AI_MAX} 次），${skipped} 處沒查）` : ''}` : '';
    // 草稿裡 ](畫面圖NN) → 複製那張到草稿資料夾、換成檔名
    text = text.replace(/\]\((畫面圖\d{2})\)/g, (m, l) => {
      const shot = shotLabels.find((x) => x.label === l);
      if (!shot) return m;
      const f = `比對_${tag}_${l}.png`;
      if (!used.has(l)) { try { d.saveImage(shot.file, path.join(dir, f)); used.add(l); } catch { return m; } }
      // 不能 encodeURI：_publish_doc.mjs 照字面檔名找本機圖上傳（11-24 踩到）
      return `](${f})`;
    });
    d.saveText(file, text);
    // 本機預覽版（11-24 使用者：很多圖打不開）：草稿保留文件中心原連結（/esmanageapi/…，發佈要這樣），本機看不到 →
    // 另存 比對預覽_<日期>_<工單後 6 碼>/<頁>_預覽.md，舊圖下載到同資料夾、新圖一起複製；發佈只發草稿本身，不受影響
    const pv = path.join(dir, `比對預覽_${tag}`);
    let preview = text, got = 0;
    // 原文的舊圖也下載（報告左右對照的左邊要用；11-25 左邊破圖）
    for (const u of [...new Set([...(text + '\n' + d.readDoc(s.doc.src)).matchAll(/\]\((\/esmanageapi\/media\/[^)\s]+)\)/g)].map((m) => m[1]))]) {
      const f = path.basename(u);
      try { await d.fetchImage(u, path.join(pv, f)); preview = preview.split(`](${u})`).join(`](${f})`); got++; } catch { /* 那張預覽看不到，草稿不受影響 */ }
    }
    for (const l of used) { const f = `比對_${tag}_${l}.png`; try { d.saveImage(path.join(dir, f), path.join(pv, f)); } catch { /* 同上 */ } }
    d.saveText(path.join(pv, `${s.doc.name}_預覽.md`), preview);
    // 原文（報告「草稿 vs 文件中心原文」左右對照用，scripts/round/round_report.mjs 讀）
    d.saveText(path.join(pv, `${s.doc.name}_原文.md`), d.readDoc(s.doc.src));
    // 發佈要的資料（問題卡答「可以發佈」→ scripts/flow/doc_publish.mjs 讀這份發佈；11-24）。
    // draft＝這張單自己的草稿（檔名帶工單後 6 碼）；draftHash＝寫出時的內容雜湊，發佈前比對，不符就不發（11-27 P11：同頁同天第二張不能讓第一張發出別人的草稿）
    if (relDoc) d.saveText(path.join(fdir(s), 'publish.json'), JSON.stringify({ jobId: s.jobId, module: s.module, name: s.doc.name, page: relDoc.replace(/\.md$/, '').replace(/\\/g, '/'), draft: file, dir, draftHash: draftHash(text) }, null, 1));
    let card = '';
    try {
      card = d.openCard(['--type=判斷', '--who=使用者', `--module=${s.module}`, `--page=${s.doc.name}`, '--role=文件員',
        `--question=${s.module} › ${s.doc.name} 的文件草稿可以發佈嗎？（比對文件 AI 找到 ${v.差異.length} 處要改，草稿已寫好）`,
        `--why=比對文件工單 ${s.jobId}：草稿 ${rel(file)}；報告 ${s.reportFile}`, `--blocks=比對文件工單 ${s.jobId}`,
        '--options=可以發佈|要改（寫在備註）|不用改', '--fallback=不發佈，草稿留著', `--key=doc-draft-${s.jobId}`]);
    } catch (e) { return { draftFile: rel(file), draftNote: `草稿已寫好：${rel(file)}，但問題開不了：${e.message.slice(0, 120)}`, aiCalls: calls }; }
    return { draftFile: rel(file), card, draftNote: `草稿已寫好：${rel(file)}（換了 ${used.size} 張圖）${probeNote ? `；${probeNote}` : ''}；等你核對：問題 ${card}`, aiCalls: calls };
  }

  async function close(s) {
    if (s.status === '不收') return {};
    if (s.status) {
      d.updateJob(s.jobId, { status: s.status, result: s.result, progress: `固定流程（比對文件）做完：${s.status}` });
      return { status: s.status, result: s.result };
    }
    // AI 沒開起來是環境的事，不是要人決定的：算失敗，修好後重跑（12-17 #21）
    if (s.aiDown) {
      const result = [`比了什麼：${s.module} › ${s.doc.name}（1 頁）`, `✗ 沒比完：${s.aiDown}`, `報告：${s.reportFile}`].join('\n');
      d.updateJob(s.jobId, { status: '失敗', result, progress: '固定流程（比對文件）做完：失敗' });
      return { status: '失敗', result };
    }
    const v = s.verdict;
    // 文件要改＝等人核對草稿；AI 沒判斷到、要上 .89 看（已經上 .89 查過、還查不完）→ 等人決定，列出還要人看的每一項；對得上 → 完成
    const status = !v || v.結論 !== '對得上' ? '等人決定' : '完成';
    const look = v?.結論 === '要上.89看';
    const result = [
      `比了什麼：${s.module} › ${s.doc.name}（1 頁）；規則「比對文件」`,
      `AI 結論：${v ? `${v.結論}${v.差異.length ? `（${v.差異.length} 處）` : ''}——${v.理由}` : `沒判斷到（${s.aiNote}），請人看報告或重跑`}`,
      ...(s.probeNote ? [s.probeNote] : []),
      ...(look ? (v.差異.length ? [`還要人看的 ${v.差異.length} 項：`, ...v.差異.map((x, i) => `  ${i + 1}. ${itemLine(x)}`)] : [`${NO_ITEMS}，請人照理由上 .89 看`]) : []),
      ...(s.capNote ? [s.capNote] : []),
      ...(s.draftNote ? [s.draftNote] : []),
      `報告：${s.reportFile}${s.imgDir ? `；截圖 ${s.imgDir}` : ''}；AI ${s.aiCalls} 次`,
    ].join('\n');
    d.updateJob(s.jobId, { status, result, progress: `固定流程（比對文件）做完：${status}${s.card ? `；等問題 ${s.card}` : ''}` });
    return { status, result };
  }

  const stop = (next) => (s) => (s.status ? 'close' : next);
  const g = new StateGraph(State);
  for (const [k, fn] of Object.entries({ readJob, findDoc, shots, docImages, aiJudge, writeReport, writeDraft, close })) g.addNode(k, logged(k, fn, logDir, d));
  g.addEdge(START, 'readJob')
    .addConditionalEdges('readJob', stop('findDoc'))
    .addConditionalEdges('findDoc', stop('shots'))
    .addConditionalEdges('shots', stop('docImages'))
    .addConditionalEdges('docImages', stop('aiJudge'))
    .addEdge('aiJudge', 'writeReport')
    .addEdge('writeReport', 'writeDraft')
    .addEdge('writeDraft', 'close')
    .addEdge('close', END);
  return g.compile({ checkpointer, ...(interruptAfter ? { interruptAfter } : {}) });
}
