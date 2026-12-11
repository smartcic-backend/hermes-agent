#!/usr/bin/env node
// 寫測試開單前的需求對話（11-25 使用者：開單那格要能跟 AI 一來一回，需求確認完才送出）。
// 一次呼叫＝一輪：讀對話紀錄 → AI（QA profile）看這個模組已有的流程測試 → 回一句話＋需求是否已清楚。
//   node scripts/flow/write_chat.mjs --module=弱點管理 [--pages=弱點描述管理|弱點查詢] --file=<對話 JSON 路徑>
//   對話 JSON：[{ "who": "人" | "AI", "text": "…" }, …]（最後一句是人說的）
// 輸出一行 JSON：{ reply, ready, 需求: { 頁面: [], 要測什麼, 預期結果 } }；出錯 { error }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { askAI, askAIImages, QA_PROFILE } from './ask_ai.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { flowsOf } from './flows.mjs';

const SPEC_MAX = 45000;

// 12-11 起不讀 系統知識/業務流程/<模組>.md（人寫的文件，還沒寫成測試的流程已轉成寫測試單）：
// 給 AI 看這個模組已經有哪些流程測試（測試檔頭 // 流程：…），要細節 AI 可以自己打開那支測試讀
export function specOf(module, root = ROOT) {
  const fl = flowsOf(module, root);
  if (!fl.length) return '（這個模組還沒有流程測試）';
  return ['已經寫好的流程測試（代號 名稱｜頁面｜檔案）：',
    ...fl.map((x) => `- ${x.code ? x.code + ' ' : ''}${x.name}｜${x.pages.join('、') || '—'}｜${[...x.api, ...x.flow].join('、')}`)].join('\n').slice(0, SPEC_MAX);
}

// 改既有測試（11-25）：附舊測試全文，需求要講清楚「哪裡錯、應該怎樣」
// edit：一條流程的測試，「a|b」（API 版、畫面版；11-25 使用者：改哪支 AI 判斷）
export function editPart(edit, root = ROOT) {
  const eds = String(edit || '').split('|').filter(Boolean);
  if (!eds.length) return [];
  const read = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8').slice(0, 15000); } catch { return '（讀不到這支測試）'; } };
  return ['', `這次是「改既有測試」：${eds.join('、')}（同一條流程）。需求要具體到：哪一步／哪個斷言錯了、應該怎樣（預期結果填改完後正確的樣子）；不用問他要改 API 版還是畫面版，開單後寫測試的 AI 會自己判斷。看完舊測試如果覺得是規格寫錯，告訴他「要一起改規格」。下面「已經有測試就不要 ready」那條這次不適用。`,
    ...eds.flatMap((p) => ['', `=== 要改的測試：${p} ===`, read(p)])];
}

// 寫到一半要問人（11-27 使用者：開完工單中間才冒出的問題，用彈窗跟 AI 談出結論再送）：
// ask＝流程紀錄裡 AI 卡住時回的 { 問題, 選項, 建議 }＋那張工單的 { 工單, 背景 }。AI 只聊天、不寫測試；結論夠具體才 ready
export function askPrompt({ module, history = [], spec, ask }) {
  return [
    '你剛才在固定流程裡寫這張「寫測試」工單，寫到一半卡在一個問題（預期結果找不到來源），流程停下來等人。',
    '現在使用者打開對話框要回答你。跟他把這個問題談清楚；這一步只聊天，不寫測試、不用工具。談好的結論會寫進問題，流程拿它從頭重寫。',
    '',
    `工單：${ask.工單 || ''}`,
    `模組：${module}`,
    `工單背景：\n${String(ask.背景 || '').slice(0, 3000)}`,
    '',
    `你當時的問題：${ask.問題}`,
    ...(ask.選項?.length ? [`你當時想到的選項：${ask.選項.join('／')}`] : []),
    ...(ask.建議 ? [`你當時的建議：${ask.建議}`] : []),
    '',
    '結論夠具體了 → ready=true，reply 用一兩句話複述結論，結尾說「沒問題就按「送出結論」或回「好」」。',
    '',
    `=== ${module} 已有的流程測試 ===`,
    spec,
    '',
    '=== 對話 ===',
    ...history.map((m) => `${m.who === 'AI' ? 'AI' : '使用者'}：${m.text}`),
    '',
    '只回一行 JSON，不要其他字：{"reply":"給使用者的話","ready":false,"結論":"談好的答案（還沒談好給空字串）"}',
  ].join('\n');
}
export function parseAskReply(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  let o = null;
  try { o = m && JSON.parse(m[0]); } catch { /* 下面當原文 */ }
  if (!o) return { reply: String(text).trim().slice(0, 600), ready: false, 結論: '' };
  const 結論 = String(o.結論 || '').trim();
  return { reply: String(o.reply || '').trim(), ready: !!o.ready && 結論.length >= 4, 結論 };
}

export function buildPrompt({ module, pages = [], history = [], spec, edit = '', images = 0, root = ROOT }) {
  return [
    '使用者要開一張「寫測試」工單，你先跟他對話把需求問清楚；這一步只聊天，不寫測試、不用工具。',
    ...(images ? [`他附了 ${images} 張圖（最下面的圖檔），先看圖再回；圖裡看到的事直接當需求的一部分。`] : []),
    ...editPart(edit, root),
    `模組：${module}${pages.length ? `；他選的頁面：${pages.join('、')}` : '；他沒選頁面'}`,
    '',
    '三樣都具體了 → ready=true，reply 用一兩句話複述需求，結尾說「沒問題就按「開單」或回「好」」；兩版都已經有測試的不要 ready。',
    '',
    `=== ${module} 已有的流程測試 ===`,
    spec,
    '',
    '=== 對話 ===',
    ...history.map((m) => `${m.who === 'AI' ? 'AI' : '使用者'}：${m.text}`),
    '',
    '只回一行 JSON，不要其他字：{"reply":"給使用者的話","ready":false,"需求":{"頁面":["…"],"要測什麼":"…","預期結果":"…"}}（還不知道的欄位給空字串／空陣列）',
  ].join('\n');
}

export function parseReply(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return { reply: String(text).trim().slice(0, 600), ready: false, 需求: { 頁面: [], 要測什麼: '', 預期結果: '' } };
  let o;
  try { o = JSON.parse(m[0]); } catch { return { reply: String(text).trim().slice(0, 600), ready: false, 需求: { 頁面: [], 要測什麼: '', 預期結果: '' } }; }
  const n = o.需求 || {};
  const need = { 頁面: Array.isArray(n.頁面) ? n.頁面.filter(Boolean).map(String) : [], 要測什麼: String(n.要測什麼 || '').trim(), 預期結果: String(n.預期結果 || '').trim() };
  // AI 說 ready 但欄位空的，不算
  const ready = !!o.ready && need.要測什麼.length >= 6 && need.預期結果.length >= 4;
  return { reply: String(o.reply || '').trim(), ready, 需求: need };
}

// 那張工單在等人回答的問題（流程紀錄：write_test.mjs 的 askHuman 停下來時的 state）
export async function pendingAsk(jobId, load) {
  const s = await (load || (async (id) => (await import('./fail_items.mjs')).loadFlowState(id)))(jobId);
  if (!s?.answer?.問題 || s.status !== '等人決定') return null;
  return { 問題: s.answer.問題, 選項: s.answer.選項 || [], 建議: s.answer.建議 || '', 工單: s.job?.工單 || '', 背景: s.job?.背景 || '', module: s.module || '', card: s.card || '' };
}

export async function chat({ module, pages, history, edit = '', images = [], job = '' }, { ask = (p, imgs) => (imgs.length ? askAIImages(QA_PROFILE, p, imgs, { timeoutMs: 240000, skill: 'write-chat' }) : askAI(QA_PROFILE, p, { maxTurns: 2, timeoutMs: 150000, skill: 'write-chat' })), root = ROOT, imgDir = paths.state('write_images'), load } = {}) {
  if (!history.length || history[history.length - 1].who === 'AI') throw new Error('最後一句要是使用者說的');
  if (job) {
    const q = await pendingAsk(job, load);
    if (!q) throw new Error('這張工單現在沒有在等你回答的問題（可能已經回答過、或重跑了）');
    const mod = q.module || module;
    const { text } = await ask(askPrompt({ module: mod, history, spec: specOf(mod, root), ask: q }), []);
    return { ...parseAskReply(text), card: q.card };
  }
  const imgs = images.filter((x) => /^[\w-]+\.(png|jpe?g)$/.test(x)).map((x) => path.join(imgDir, x)).filter((p) => fs.existsSync(p));
  const { text } = await ask(buildPrompt({ module, pages, history, spec: specOf(module, root), edit, images: imgs.length, root }), imgs);
  return parseReply(text);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
  (async () => {
    const module = arg('module');
    const job = (arg('job').replace(/-/g, '').match(/^[0-9a-f]{32}$/) || [])[0] || '';
    if (arg('job') && !job) throw new Error('--job 要是工單的 32 碼 id');
    if (!module && !job) throw new Error('要帶 --module');
    const history = JSON.parse(fs.readFileSync(arg('file'), 'utf8'));
    if (!Array.isArray(history)) throw new Error('對話要是陣列');
    const edit = arg('edit');
    if (edit && edit.split('|').some((p) => !/^tests\/.+\.spec\.ts$/.test(p) || p.includes('..'))) throw new Error('要改的測試路徑不對');
    const r = await chat({ module, job, edit, images: arg('imgs').split('|').filter(Boolean), pages: arg('pages').split('|').filter(Boolean), history: history.slice(-20).map((m) => ({ who: m.who === 'AI' ? 'AI' : '人', text: String(m.text || '').slice(0, 1500) })) });
    console.log(JSON.stringify(r));
  })().catch((e) => { console.log(JSON.stringify({ error: e.message })); process.exitCode = 1; });
}
