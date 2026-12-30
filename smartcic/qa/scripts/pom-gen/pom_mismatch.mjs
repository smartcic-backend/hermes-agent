#!/usr/bin/env node
// 測試中頁面物件跟畫面對不上（12-15 使用者：走到哪頁對到哪頁，對不上就中斷、問要不要修頁面物件；
// 已經點到那個視窗了，就只改那個地方）。
//
//   pom/lib/對不上.ts 在測試裡判定、把現場寫到 state/pom-mismatch/<id>.json，錯誤訊息帶「【頁面物件不符】<id>」
//   → 工單（retest.mjs checkKnown）看到就 askMismatch：開問題卡「改版還是缺陷」（同一個地方只開一張）
//   → 辦公室回答（todo_actions answer）→ onAnswer：
//       改版：fixPom 修（視窗＝用現場直接改那個視窗；頁面上方＝這一頁重新實測、只換頁面上方那些；
//             篩選面板／列表（12-16 篩選測試也邊跑邊修）＝這一頁重跑篩選實測 gen_filter_specs --實測）
//             → 寫進 metadata → commit 知識庫 → build_pom。
//             測試要的東西修完後有了 → 重跑那張單；畫面上已經沒有（改名、拿掉）→ 開改測試單
//       缺陷：開待核對缺陷，頁面物件不動
//
//   node scripts/pom-gen/pom_mismatch.mjs fix --id=<現場 id>    手動修（不開卡、不重跑）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../lib/paths.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { commitKnowledge } from '../lib/knowledge_store.mjs';
import { buildPom } from './build_pom.mjs';
import { 讀頁面, 寫頁面區塊 } from '../lib/page_store.mjs';

export const MISMATCH_RE = /【頁面物件不符】([a-z]{12})/; // 同 pom/lib/對不上.ts 的 id
/** 對不上的地方怎麼講（同 pom/lib/對不上.ts 地方） */
export const 地方 = (where) => (where === '頁面' ? '頁面上方' : where === '篩選' ? '篩選面板／列表' : `「${where}」視窗`);
const dirOf = (root) => path.join(root, 'state', 'pom-mismatch');
const cardsFile = (root) => path.join(dirOf(root), '_cards.json');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bare = (s) => String(s || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();

export function readCapture(id, root = ROOT) {
  const c = readJson(path.join(dirOf(root), `${id}.json`), null);
  if (!c) throw new Error(`找不到現場紀錄 state/pom-mismatch/${id}.json`);
  return { id, ...c };
}
export const cardKey = (c) => `頁面物件不符:${c.page}|${c.where}|${c.item}`;
const metaOf = (url, root) => metaPages({ root }).find((p) => p.url.toLowerCase() === String(url).toLowerCase());

// 視窗標題 → 頁面物件的鍵（同 gen_pom normTitle：單號、IP 換成 <單號>、<IP>，拿掉「 - 後綴」）
const normTitle = (t) => String(t).trim()
  .replace(/\s+-\s+.+$/, '')
  .replace(/[：:]\s*\S*[\d_]\S*$/, '')
  .replace(/\d{1,3}(\.\d{1,3}){3}(\/\d+)?|[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,}(\/\d+)?/gi, '<IP>')
  .replace(/[A-Z]\d{8}-\d{5}/g, '<單號>');
/** 頁面物件的視窗鍵（「提醒｜回收」「編輯… - <單號>」）對不對得到畫面上的標題；同 ListPage.視窗() 的比法 */
export function sameTitle(key, title) {
  const shown = String(key).replace(/｜.*$/, '');
  if (shown === '（無標題）') return true;
  return new RegExp(shown.split(/<單號>|<IP>/).map(esc).join('.+')).test(String(title || ''));
}

/** 現場量不到的欄位（頁籤裡、沒 label、只有 role 的）不能憑現場拿掉 */
const unseen = (f) => f.tab || f.unlabeled || !f.kind;

/** 視窗對不上：用現場改這一個視窗（欄位、按鈕）；標題換了就換鍵。回 { model, key } */
export function fixDialog(model, cap) {
  const m = structuredClone(model);
  m.dialogs ||= {};
  const live = cap.live || {};
  const old = m.dialogs[cap.where];
  // 鍵：舊標題還對得到畫面就沿用（「提醒｜回收」這種帶開啟方式的鍵要留著）；對不到用畫面上的標題
  const key = old && (!live.title || sameTitle(cap.where, live.title)) ? cap.where : normTitle(live.title || cap.where) || cap.where;
  const liveFields = live.fields || [];
  const names = new Set(liveFields.map((f) => f.name));
  const fields = [
    ...liveFields.map((f) => { const o = old?.fields?.find((x) => x.name === f.name); return o ? { ...o, kind: f.kind, required: f.required || undefined, inputs: f.inputs || o.inputs } : f; }),
    ...(old?.fields || []).filter((f) => !names.has(f.name) && unseen(f)),
  ].map((f) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)));
  if (key !== cap.where) delete m.dialogs[cap.where];
  m.dialogs[key] = { ...(old || { kind: '', openedBy: [] }), fields, buttons: live.buttons?.length ? live.buttons : old?.buttons || [] };
  return { model: m, key };
}

/** 頁面上方對不上：這一頁重新實測的模型，只換頁面上方那些（分頁、列操作、按鈕、篩選…）；視窗留舊的（重新實測不一定走得到） */
const TOP = ['listApi', 'listMethod', 'listBody', 'statusParam', 'filterOpener', 'tabs', 'textFields', 'selectFields', 'skippedFields', 'rowActions', 'pageButtons', 'pageRadios', 'pageSelects', 'keywordPlaceholder', 'frontendFilter'];
export function fixTop(oldModel, newModel) {
  const m = structuredClone(oldModel);
  for (const k of TOP) { if (newModel[k] === undefined) delete m[k]; else m[k] = structuredClone(newModel[k]); }
  // 新的沒量到參數、舊的有 → 沿用舊的（同換上頁面物件，11-24 使用者）
  for (const k of ['textFields', 'selectFields']) {
    for (const [field, v] of Object.entries(m[k] || {})) {
      const o = oldModel?.[k]?.[field];
      if (v && v.param == null && o?.param != null) m[k][field] = { ...v, param: o.param };
    }
  }
  return m;
}

/** 修完之後，測試要的那個東西頁面物件裡有沒有（有＝重跑就好；沒有＝畫面上真的沒了，要改測試） */
export function stillThere(model, cap) {
  if (cap.where !== '頁面') {
    const key = Object.keys(model.dialogs || {}).find((k) => k === cap.where);
    const d = key && model.dialogs[key];
    if (cap.what === '視窗') return !!d;
    if (cap.what === '欄位') return !!d?.fields?.some((f) => f.name === cap.item);
    return !!d?.buttons?.some((b) => bare(b) === bare(cap.item));
  }
  if (cap.what === '分頁') return !!model.tabs && cap.item in model.tabs;
  if (cap.what === '列操作') return Object.values(model.rowActions || {}).some((t) => cap.item in t);
  return (model.pageButtons || []).some((b) => bare(b) === bare(cap.item));
}

// gen_pom 的參數（同 regen_pom：原本有列表 API 的照帶，POST 帶查詢內容）
export function genPomArgs(m, outRoot) {
  const a = ['scripts/pom-gen/gen_pom.mjs', `--page=${m.page}`, `--name=${m.name}`, `--out-root=${outRoot}`];
  if (m.listApi) a.push(`--list-api=${m.listApi}`);
  if (m.listApi && m.listMethod === 'POST') { a.push('--list-method=POST'); if (m.listBody) a.push(`--list-body=${JSON.stringify(m.listBody)}`); }
  return a;
}
/** 這一頁重新實測（gen_pom 開頁、唯讀），回新模型 */
export function measurePage(m, root = ROOT) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pom_fix_'));
  try {
    const r = spawnSync(process.execPath, genPomArgs(m, tmp), { cwd: root, windowsHide: true, encoding: 'utf8', timeout: 15 * 60e3, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
    const f = path.join(tmp, 'models', `${m.name.replace(/[\\/:*?"<>|]/g, '_')}.json`);
    if (r.status || !fs.existsSync(f)) throw new Error(`重新實測 ${m.name} 失敗：${(r.stderr || r.stdout || '').trim().split('\n').slice(-2).join(' ')}`);
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** 修頁面物件：寫進 metadata、commit、build_pom。回 { name, url, still, where } */
/** 這一頁重跑篩選實測、寫進 metadata（畫面篩選、每頁筆數、補參數）、重產測試 */
export function probeFilters(name, root = ROOT) {
  const r = spawnSync(process.execPath, ['scripts/pom-gen/gen_filter_specs.mjs', '--實測', `--pages=${name}`], { cwd: root, windowsHide: true, encoding: 'utf8', timeout: 30 * 60e3, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  if (r.status) throw new Error(`重跑 ${name} 篩選實測失敗：${(r.stderr || r.stdout || '').trim().split('\n').slice(-2).join(' ')}`);
}

export function fixPom(id, { root = ROOT, measure = measurePage, build = buildPom, commit = commitKnowledge, probe = probeFilters } = {}) {
  const cap = readCapture(id, root);
  const hit = metaOf(cap.page, root);
  if (!hit) throw new Error(`系統知識/頁面 沒有 ${cap.page} 的 metadata，沒地方存頁面物件`);
  const { meta } = 讀頁面(hit.url, { root });
  if (!meta.頁面物件) throw new Error(`${hit.name} 的 metadata 沒有頁面物件（手寫的頁面物件要人改）`);
  // 篩選測試是從 metadata 產的，不用改測試：先重新實測頁面上方（篩選欄位改名、拿掉要從頁面物件換，
  // 不然篩選實測照舊名字篩、一直對不上），再重跑這頁篩選實測、重產測試
  if (cap.where === '篩選') {
    const fixed = fixTop(meta.頁面物件, measure(meta.頁面物件, root));
    fixed.generatedAt = new Date().toISOString();
    寫頁面區塊([{ url: hit.url, 區塊: { 頁面物件: fixed } }], { 原因: `修頁面物件（篩選對不上）：${hit.name} ${cap.what}「${cap.item}」`, root, commit, build });
    probe(hit.name, root);
    return { name: hit.name, url: hit.url, where: 地方(cap.where), still: true };
  }
  const fixed = cap.where === '頁面' ? fixTop(meta.頁面物件, measure(meta.頁面物件, root)) : fixDialog(meta.頁面物件, cap).model;
  fixed.generatedAt = new Date().toISOString();
  const where = 地方(cap.where);
  寫頁面區塊([{ url: hit.url, 區塊: { 頁面物件: fixed } }], { 原因: `修頁面物件（測試對不上）：${hit.name} ${where}${cap.what}「${cap.item}」`, root, commit, build });
  return { name: hit.name, url: hit.url, where, still: stillThere(fixed, cap) };
}

// ---------- 問題卡 ----------
// 「這次失敗的那支測試」：失敗行（…（specs/_flow/x.spec.ts:12））→ tests/specs/_flow/x.spec.ts
export const testOf = (line) => { const f = String(line || '').match(/（([^（）]+\.spec\.ts):\d+）\s*$/)?.[1]; return f ? `tests/${f.replace(/\\/g, '/').replace(/^tests\//, '')}` : ''; };

function defaultOpen(args, root) {
  const r = spawnSync(process.execPath, ['scripts/jobs/question_card.mjs', 'open', ...args, '--json'], { cwd: root, windowsHide: true, encoding: 'utf8', timeout: 120000 });
  if (r.status) throw new Error((r.stderr || r.stdout || '').trim().split('\n')[0]);
  const j = JSON.parse((r.stdout || '').trim().split('\n').pop());
  return j.card?.id || j.id || '';
}

/** 開「改版還是缺陷」問題卡（同一個地方只開一張）；記下哪張單、哪支測試在等它。回卡號 */
export function askMismatch({ id, jobId, line }, { root = ROOT, open = defaultOpen } = {}) {
  const cap = readCapture(id, root);
  const hit = metaOf(cap.page, root);
  const name = hit?.name || cap.page;
  const key = cardKey(cap);
  const where = 地方(cap.where);
  const now = cap.where === '篩選' ? `畫面上的篩選欄位：${(cap.live?.fields || []).map((f) => f.name).join('、') || '（無）'}；表頭：${(cap.live?.heads || []).join('、') || '（沒讀）'}`
    : cap.where === '頁面' ? `畫面上的分頁：${(cap.live?.tabs || []).join('、') || '（無）'}；按鈕：${(cap.live?.pageButtons || []).join('、') || '（無）'}`
    : `畫面上的${cap.live?.title ? `「${cap.live.title}」` : ''}視窗欄位：${(cap.live?.fields || []).map((f) => f.name).join('、') || '（無）'}；按鈕：${(cap.live?.buttons || []).join('、') || '（無）'}`;
  const card = open([`--type=判斷`, '--who=使用者', `--module=${hit?.module || '全部'}`, `--page=${name}`, `--key=${key}`,
    `--question=${name} ${where}找不到${cap.what}「${cap.item}」，跟頁面物件不一樣。這是改版（修頁面物件），還是缺陷？`,
    `--why=測試走到這裡對不上頁面物件、中斷了。${now}`,
    `--blocks=工單 ${jobId}${line ? `（${line}）` : ''}`,
    '--options=改版（照現在的畫面修頁面物件，修完重跑）|缺陷（畫面不該變，開缺陷單）', '--fallback=頁面物件不動，這支測試先停在這裡'], root);
  const all = readJson(cardsFile(root), {});
  const rec = all[key] || { jobs: [], tests: [] };
  all[key] = { ...rec, capture: id, card, jobs: [...new Set([...rec.jobs, jobId].filter(Boolean))], tests: [...new Set([...rec.tests, testOf(line)].filter(Boolean))] };
  fs.mkdirSync(dirOf(root), { recursive: true });
  fs.writeFileSync(cardsFile(root), JSON.stringify(all, null, 1));
  return card;
}

/**
 * 問題卡答了（todo_actions answer 呼叫）。不是這種卡回 null。
 * 回 { rerun: [工單…], note }：rerun 由呼叫端照它自己的規則重跑（等人決定的固定流程單才重跑）
 */
export function onAnswer(key, choice, { root = ROOT, fix = fixPom, editTest = defaultEditTest, createBug = defaultBug } = {}) {
  if (!String(key || '').startsWith('頁面物件不符:')) return null;
  const all = readJson(cardsFile(root), {});
  const rec = all[key];
  if (!rec) return { rerun: [], note: '找不到這張卡等的現場紀錄，沒動作' };
  let out;
  if (/^\s*改版/.test(choice)) {
    const r = fix(rec.capture, { root });
    if (r.still) out = { rerun: rec.jobs, note: `已修 ${r.name} ${r.where}的頁面物件，重跑 ${rec.jobs.join('、')}` };
    else {
      const cap = readCapture(rec.capture, root);
      const ids = rec.tests.map((t) => { try { return editTest({ module: metaOf(cap.page, root)?.module || '', test: t, need: `${r.name} ${r.where}的${cap.what}「${cap.item}」畫面上已經沒有了（改版，頁面物件已照現在的畫面修好）。照現在的畫面改這支測試。` }); } catch (e) { return `開單失敗：${e.message}`; } });
      out = { rerun: [], note: `已修 ${r.name} ${r.where}的頁面物件；「${cap.item}」畫面上已經沒有，開了改測試單 ${ids.join('、') || '（沒有對到測試）'}` };
    }
  } else if (/^\s*缺陷/.test(choice)) {
    const cap = readCapture(rec.capture, root);
    const hit = metaOf(cap.page, root);
    const bug = createBug({ module: hit?.module || '', name: hit?.name || cap.page, text: `${地方(cap.where)}找不到${cap.what}「${cap.item}」`, tests: rec.tests });
    out = { rerun: [], note: `開了缺陷（${bug}），頁面物件不動` };
  } else return { rerun: [], note: '答案不是改版也不是缺陷，沒動作' };
  delete all[key];
  fs.writeFileSync(cardsFile(root), JSON.stringify(all, null, 1));
  return out;
}

function defaultEditTest({ module, test, need }) {
  const r = spawnSync(process.execPath, ['scripts/flow/open_job.mjs', '--type=write', `--module=${module}`, `--edit=${test}`, `--need=${need}`], { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 180000 });
  const line = (r.stdout || '').trim().split('\n').pop();
  const j = JSON.parse(line || '{}');
  if (!j.ok) throw new Error(j.error || r.stderr?.trim() || line);
  return j.id;
}
function defaultBug({ module, name, text, tests }) {
  // 人已經答「缺陷」＝已確認，直接寫已核對、不再進待核對問一次；對不上的那支測試就是重現（12-30 使用者：缺陷流程一條線）
  const r = spawnSync(process.execPath, ['scripts/notion/bug_tracker.mjs', 'create', '--status=已核對', '--side=前端', ...(tests?.[0] ? [`--retest=${tests[0]}`] : []), `--title=${module}_${name}_${text}`, `--module=${module}`, `--page=${name}`, '--type=功能邏輯',
    `--detail=測試走到這裡對不上頁面物件：${text}。使用者回答這是缺陷：畫面不該變。${tests.length ? `測試：${tests.join('、')}` : ''}`], { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 120000 });
  if (r.status && r.status !== 3) throw new Error((r.stderr || r.stdout || '').trim().split('\n')[0]);
  return (r.stdout || '').trim().split('\n')[0];
}

const nodeRun = (args) => spawnSync(process.execPath, args, { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 180000 });
/** 回答後在背景做（todo_actions 叫，頁面上方要重新實測、會超過辦公室回答的逾時）：照答案處理、重跑工單；失敗寫進工單進度 */
export function answerAndRerun(key, choice, { root = ROOT, run = nodeRun } = {}) {
  const jobs = readJson(cardsFile(root), {})[key]?.jobs || [];
  const say = (msg) => { for (const id of jobs) run(['scripts/jobs/job.mjs', 'update', `--id=${id}`, `--progress=${msg}`]); };
  let r;
  try { r = onAnswer(key, choice, { root }); } catch (e) { say(`頁面物件對不上，回答「${choice.split('（')[0]}」後處理失敗：${e.message}（log 在 state/pom-mismatch/）`); throw e; }
  if (!r) return null;
  const rerun = [];
  for (const id of r.rerun) {
    let j = null;
    try { j = JSON.parse(run(['scripts/jobs/job.mjs', 'show', `--id=${id}`, '--json']).stdout || 'null'); } catch { /* 讀不到就不重跑 */ }
    // 只重跑還停在等人決定的固定流程單（同 todo_actions 寫測試卡的重跑規則）
    if (j?.狀態 === '等人決定' && /固定流程/.test(j.進度 || '')) { run(['scripts/flow/start.mjs', `--job=${id}`, '--fresh']); rerun.push(id); }
  }
  if (!rerun.length) say(r.note);
  return { ...r, rerun };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const cmd = process.argv[2];
  try {
    if (cmd === 'fix' && arg('id')) { const r = fixPom(arg('id')); console.log(`已修 ${r.name} ${r.where}的頁面物件${r.still ? '' : '（測試要的東西畫面上已經沒有，要改測試）'}`); }
    else if (cmd === 'answer' && arg('key') && arg('choice')) console.log(JSON.stringify(answerAndRerun(arg('key'), arg('choice'))));
    else { console.error('用法：node scripts/pom-gen/pom_mismatch.mjs fix --id=<state/pom-mismatch 的現場 id>｜answer --key=<問題卡查重鍵> --choice=<答案>'); process.exit(2); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
