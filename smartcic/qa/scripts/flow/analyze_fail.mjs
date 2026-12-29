// AI 分析一條失敗（11-26 使用者：主線不叫 AI，人在辦公室那條按了才做；一次只看那一條、只讀它自己的 trace）。
//
//   node scripts/flow/analyze_fail.mjs --job=<工單 id> --n=<第幾條失敗（照報告順序，從 1 起）>
//
// 吃流程自己的紀錄（fail_items.loadFlowState：跑測試的結果、trace 位置），不重跑測試。
// 當下再比一次已知缺陷：主線跑完到按下去之間已經有人建單／標已知的，就不叫 AI。
// 做法跟以前主線的「整理失敗資料 → AI 判斷 → 建單／回寫」一樣（defect_card.prepare／parseAnswer／applyAnswer），格式錯再問一次；
// 做完記到 state/flows/<工單>_ai.json，重寫工單結果；新失敗都處理過 → 工單完成。
// 結束碼：0 做完；1 失敗（AI 兩次格式不對、叫不到 AI、讀不到紀錄）；2 參數不對。最後一行印 JSON（辦公室讀）。
import { flowDir } from './flow_dir.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyAnswer, parseAnswer, prepare } from '../jobs/defect_card.mjs';
import { loadKnown } from '../lib/known_failures.mjs';
import { askAI, QA_PROFILE } from './ask_ai.mjs';
import { aiKey, classify, loadAI, loadFlowState, saveAI, stripLabel, ROOT } from './fail_items.mjs';
import { defaultDeps as retestDeps, renderMain } from './retest.mjs';
import { VARIANTS } from './variants.mjs';

// 12-11 使用者：判斷失敗可以自己查（讀測試檔、trace、上 .89 打 API 查證），但只能查、不能改；建單／回寫由腳本代做
const PROMPT_HEAD = '下面的資料腳本已經先查好；不夠判斷時可以自己查（讀測試檔、trace、上 .89 唯讀查證），但不要改任何檔、不要建單、不要改 Notion 或看板。最後只回問題要的那一行 JSON。\n';

export const defaultDeps = {
  loadState: (id) => loadFlowState(id),
  loadKnown: () => loadKnown(),
  loadAI: (id) => loadAI(id),
  saveAI: (id, k, rec) => saveAI(id, k, rec),
  prepare: (h) => prepare(h),
  ask: (prompt) => askAI(QA_PROFILE, prompt, { skill: 'analyze-failure' }),
  apply: (answers, meta) => applyAnswer(answers, meta),
  bugVerify: (args) => retestDeps.bugVerify(args),
  updateJob: (id, f) => retestDeps.updateJob(id, f),
  // 辦公室「AI 判斷」那頁讀 state/flows/<工單>.jsonl 的 judge 行：AI 分析也記一行（不影響流程接續，checkpoint 才是接續依據）
  log: (id, rec) => {
    const dir = flowDir();
    fs.appendFileSync(path.join(dir, `${id}.jsonl`), JSON.stringify({ step: 'judge', at: new Date().toISOString(), ...rec }) + '\n', 'utf8');
  },
};

/** 回 { ok, note?, status?, error? } */
export async function analyze(jobId, n, d = defaultDeps) {
  const s = await d.loadState(jobId);
  if (!s?.run || !s.items) return { ok: false, error: '這張工單沒有可分析的失敗（還沒跑完，或是舊版流程跑的，請重跑工單）' };
  const items = classify(s.run, d.loadKnown());
  const x = items[n - 1];
  if (!x) return { ok: false, error: `沒有第 ${n} 條失敗` };
  const key = aiKey(x.line, x.sig);
  let ai = d.loadAI(jobId);
  let note;
  if (ai[key]) note = ai[key].note;
  else if (x.kind !== 'new') note = x.kind === 'notbug' ? `已決定不是缺陷「${x.bug.title}」，不用 AI` : x.kind === 'known' ? `已經是已知缺陷「${x.bug.title}」，不用 AI` : '不是受測系統缺陷（環境、知識過時或腳本，程式已分好），不用 AI';
  else {
    const nth = s.run.failed.slice(0, n - 1).filter((l) => l === x.line).length;
    const p = d.prepare({ failed: [x.line], failedSig: [x.sig], nths: [nth], trace: s.run.trace, card: `flow:${jobId}`, body: `模組代碼：${s.run.scope || ''}` });
    // 斷言的依據（tests/basis.ts）：可信度決定偏向缺陷還是測試寫錯（skills/analyze-failure「先看依據」）
    const basis = `\n這條斷言的依據：${x.basis || '（測試沒寫依據，當成「推測」）'}\n`;
    const text0 = basis + p.text.replace(/（kanban_complete 的 summary 整段就是這一行，不要加別的字）/, '（直接回覆這一行，不要加別的字）');
    const near = x.near ? `\n疑似已知（測試名對上、失敗特徵不同）——先比這兩行：\n- ${x.line}\n  Notion：「${x.near.title}」id ${x.near.id}\n  舊特徵：${x.near.sig || '（沒記）'}\n  這次特徵：${x.sig || '（沒抓到）'}\n  同一原因 → "動作":"還在"、"缺陷id":"${x.near.id}"\n不同原因（例：這次是 500／逾時）→ 照下面查重結果判斷。` : '';
    let answers = null;
    let why = '';
    let calls = 0;
    const t0 = Date.now();
    for (let tries = 0; tries < 2 && !answers; tries++) {
      calls++;
      const retry = tries ? `\n\n⚠ 上一次回的格式不對：${why}。這次只回 JSON，不要加別的字。` : '';
      let text = '';
      try { ({ text } = await d.ask(PROMPT_HEAD + (s.extra?.hint || '') + near + text0 + retry)); } catch (e) { return { ok: false, error: e.message }; }
      const r = parseAnswer(text, p.meta, p.meta.types?.length ? { 類型: p.meta.types } : null);
      if (r.ok) answers = r.answers; else why = r.why;
    }
    if (!answers) return { ok: false, error: `AI 兩次都沒照格式回（${why}），這條先不處理，可以再按一次` };
    // 測試名帶【系統自測…】的，標題由腳本補上同一個前綴（11-13 M1g）
    const tag = x.line.match(/^【系統自測[^】]*】/)?.[0];
    answers = answers.map((a) => (a.動作 === '建單' && tag && !String(a.標題).startsWith(tag) ? { ...a, 標題: tag + a.標題 } : a));
    note = stripLabel(d.apply(answers, { ...p.meta, defectCard: `固定流程 工單 ${jobId}（AI 分析第 ${n} 條）` }));
    // 缺陷已修重測：AI 判成環境／腳本問題 → 那筆缺陷的最後驗證寫「這輪沒測到」（以前在主線收尾做）
    if (s.rule === '缺陷已修重測' && s.extra?.bugId && !answers.some((a) => a.動作 === '還在' || a.動作 === '建單')) {
      const r = d.bugVerify([`--id=${s.extra.bugId}`, '--result=這輪沒測到', `--trace=${s.run.trace}`]);
      note += r.status ? `；回寫「這輪沒測到」失敗：${r.line}` : '；已回寫最後驗證「這輪沒測到」';
    }
    ai = d.saveAI(jobId, key, { note, n });
    try { d.log?.(jobId, { ms: Date.now() - t0, aiCalls: calls, ai: `第 ${n} 條 ${x.line.slice(0, 40)}：${note.slice(0, 120)}` }); } catch { /* 記不了不影響結果 */ }
  }
  return { ok: true, note, status: rewrite(jobId, s, items, ai, `AI 分析第 ${n} 條`, d) };
}

/** 重寫工單結果（AI 分析、人按按鈕決定 decide_fail.mjs 共用）：用同一支 render（主線或 variant），狀態照「新失敗是不是都處理過」重算；回新狀態 */
export function rewrite(jobId, s, items, ai, what, d = defaultDeps) {
  const rend = VARIANTS[s.rule]?.render ? (st, a) => VARIANTS[s.rule].render(st, a) : renderMain;
  const out = rend({ ...s, items, status: '' }, ai);
  d.updateJob(jobId, { status: out.status, result: out.result, progress: `固定流程（${s.rule}）做完：${out.status}（${what}）` });
  return out.status;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const jobId = (arg('job') || '').replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
  const n = Number(arg('n'));
  if (!jobId || !(n >= 1)) { console.log(JSON.stringify({ ok: false, error: '要帶 --job=<工單 id> --n=<第幾條>' })); process.exit(2); }
  try {
    const r = await analyze(jobId, n);
    console.log(JSON.stringify(r));
    process.exitCode = r.ok ? 0 : 1;
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: String(e.message).split('\n')[0] }));
    process.exitCode = 1;
  }
}
