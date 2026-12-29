// AI 先看新失敗、給建議（12-29 使用者：有新失敗就自動叫 AI 先看，但由人決定）。只產生建議：不建單、不回寫、不算處理過。
//   suggestAll  主線（retest.mjs aiLook 那步）：跑完測試有新失敗時自動看，一張單最多 MAX 組、同時看（12-29 實測一條要 3 分多鐘，排隊看太久）
//   suggestOne  看一條：主線和辦公室「AI 分析」按鈕（analyze_fail.mjs）共用
// 人按「照建議做」走 decide_fail.mjs --do=ai，跟自己按「是缺陷／不是缺陷」同一條路。
// 建議存 state/flows/<工單>_suggest.json：{ 失敗的 key: { 動作, 標題, 類型, 前後端, 說明, 缺陷id, 組, at } }；同「組」＝一樣原因，一次決定。
import { parseAnswer, prepare } from '../jobs/defect_card.mjs';
import { aiKey, loadSuggest, saveSuggest } from './fail_items.mjs';
import { askAI, QA_PROFILE } from './ask_ai.mjs';
import { parseLine } from '../lib/trace_digest.mjs';

export const MAX = 5;
const ONE_MS = 5 * 60e3; // 同時看，所以這也是整步最多等多久（格式不對重問一次時算剩下的時間）

// 12-11 使用者：判斷失敗可以自己查（讀測試檔、trace、上 .89 打 API 查證），但只能查、不能改
const PROMPT_HEAD = '下面的資料腳本已經先查好；不夠判斷時可以自己查（讀測試檔、trace、上 .89 唯讀查證），但不要改任何檔、不要建單、不要改 Notion 或看板。最後只回問題要的那一行 JSON。\n';

export const suggestDeps = {
  prepare: (h) => prepare(h),
  ask: (prompt, o) => askAI(QA_PROFILE, prompt, { skill: 'analyze-failure', ...o }),
  loadSuggest: (id) => loadSuggest(id),
  saveSuggest: (id, add) => saveSuggest(id, add),
};

/** 看一條。s＝流程 state，x＝classify 的一條（kind new）。回 { ok, answer, calls } 或 { ok:false, error, aiDown, calls } */
export async function suggestOne(s, jobId, x, d = suggestDeps, { timeoutMs = ONE_MS } = {}) {
  const nth = s.run.failed.slice(0, x.n - 1).filter((l) => l === x.line).length;
  const p = d.prepare({ failed: [x.line], failedSig: [x.sig], nths: [nth], trace: s.run.trace, card: `flow:${jobId}`, body: `模組代碼：${s.run.scope || ''}` });
  // 斷言的依據（tests/basis.ts）：可信度決定偏向缺陷還是測試寫錯（skills/analyze-failure「先看依據」）
  const basis = `\n這條斷言的依據：${x.basis || '（測試沒寫依據，當成「推測」）'}\n`;
  const near = x.near ? `\n疑似已知（測試名對上、失敗特徵不同）——先比這兩行：\n- ${x.line}\n  Notion：「${x.near.title}」id ${x.near.id}\n  舊特徵：${x.near.sig || '（沒記）'}\n  這次特徵：${x.sig || '（沒抓到）'}\n  同一原因 → "動作":"還在"、"缺陷id":"${x.near.id}"\n不同原因（例：這次是 500／逾時）→ 照下面查重結果判斷。` : '';
  const text0 = (s.extra?.hint || '') + near + basis + p.text.replace(/（kanban_complete 的 summary 整段就是這一行，不要加別的字）/, '（直接回覆這一行，不要加別的字）');
  const plain = (v) => String(v || '').replace(/-/g, '');
  let why = '';
  const t0 = Date.now();
  for (let calls = 1; calls <= 2; calls++) {
    const retry = why ? `\n\n⚠ 上一次回的格式不對：${why}。這次只回 JSON，不要加別的字。` : '';
    let text = '';
    try { ({ text } = await d.ask(PROMPT_HEAD + text0 + retry, { timeoutMs: Math.max(timeoutMs - (Date.now() - t0), 30e3) })); } catch (e) { return { ok: false, error: e.message, aiDown: !!e.aiDown, calls }; }
    const r = parseAnswer(text, p.meta, p.meta.types?.length ? { 類型: p.meta.types } : null);
    const a = r.ok && r.answers[0];
    // 併到哪一筆只能從我們給的裡面挑：編出來的 id 會寫到不相干的缺陷
    if (a && a.動作 === '還在' && !plain(text0).includes(plain(a.缺陷id))) why = '"缺陷id" 要是上面列出來的那幾筆之一';
    else if (a) {
      // 測試名帶【系統自測…】的，標題補上同一個前綴（11-13 M1g）
      const tag = x.line.match(/^【系統自測[^】]*】/)?.[0];
      const { 動作, 標題, 類型, 前後端, 說明, 缺陷id } = a;
      return { ok: true, calls, answer: { 動作, 說明, ...(動作 === '建單' ? { 標題: tag && !String(標題).startsWith(tag) ? tag + 標題 : 標題, 類型, 前後端 } : 動作 === '還在' ? { 缺陷id: plain(缺陷id) } : {}) } };
    } else why = r.why;
  }
  return { ok: false, error: `AI 兩次都沒照格式回（${why}），這條先不處理，可以再按一次`, calls: 2 };
}

/** 一樣原因的併一組：同一支測試檔、失敗訊息完全一樣。逾時和沒抓到訊息的不併：訊息一樣也可能是不同原因 */
export function groupFails(items) {
  const by = new Map();
  for (const x of items) {
    const k = !x.sig || /timeout|逾時/i.test(x.sig) ? `#${x.n}` : `${parseLine(x.line)?.file || x.line}｜${x.sig}`;
    by.set(k, [...(by.get(k) || []), x]);
  }
  return [...by.values()];
}

/** 主線用。任何錯都不讓流程失敗：看不成就講原因，人照樣可以自己決定。回 { suggest, suggestNote, aiCalls, aiMs } */
export async function suggestAll(s, jobId, d = suggestDeps, { max = MAX, onStart = () => {} } = {}) {
  const t0 = Date.now();
  const old = d.loadSuggest(jobId);
  const groups = groupFails(s.items.filter((x) => x.kind === 'new' && !old[aiKey(x.line, x.sig)]));
  const todo = groups.slice(0, max);
  if (todo.length) onStart(todo.length);
  const rs = await Promise.all(todo.map(async (g) => {
    try {
      const r = await suggestOne(s, jobId, g[0], d);
      if (r.ok) { const rec = { ...r.answer, 組: aiKey(g[0].line, g[0].sig) }; d.saveSuggest(jobId, Object.fromEntries(g.map((x) => [aiKey(x.line, x.sig), rec]))); }
      return r;
    } catch (e) { return { ok: false, error: String(e.message).split('\n')[0], calls: 0 }; }
  }));
  const bad = rs.filter((r) => !r.ok);
  const rest = groups.length - rs.length + bad.length;
  const why = bad.length ? `${bad.some((r) => r.aiDown) ? 'AI 沒開起來：' : ''}${bad[0].error}` : `一次最多看 ${max} 項`;
  return { suggest: d.loadSuggest(jobId), aiCalls: rs.reduce((n, r) => n + r.calls, 0), aiMs: Date.now() - t0,
    suggestNote: rest ? `AI 先看了 ${rs.length - bad.length} 項，還有 ${rest} 項沒有建議（${why}），可以自己決定或按「AI 分析」` : '' };
}
