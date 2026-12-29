// 辦公室「AI 分析」按鈕：叫 AI 看一條失敗、給建議（主線沒看到的那幾條才需要按；12-29 起主線會自己先看，見 suggest_fail.mjs）。
//
//   node scripts/flow/analyze_fail.mjs --job=<工單 id> --n=<第幾條失敗（照報告順序，從 1 起）>
//
// 吃流程自己的紀錄（fail_items.loadFlowState：跑測試的結果、trace 位置），不重跑測試。只給建議，不建單、不回寫；人決定走 decide_fail.mjs。
// 當下再比一次已知缺陷：主線跑完到按下去之間已經有人建單／標已知的，就不叫 AI。
// 結束碼：0 做完；1 失敗（AI 兩次格式不對、叫不到 AI、讀不到紀錄）；2 參數不對。最後一行印 JSON（辦公室讀）。
import { flowDir } from './flow_dir.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKnown } from '../lib/known_failures.mjs';
import { aiKey, classify, loadAI, loadFlowState, sayOf } from './fail_items.mjs';
import { suggestDeps, suggestOne } from './suggest_fail.mjs';
import { defaultDeps as retestDeps, renderMain } from './retest.mjs';
import { VARIANTS } from './variants.mjs';

export const defaultDeps = {
  ...suggestDeps,
  loadState: (id) => loadFlowState(id),
  loadKnown: () => loadKnown(),
  loadAI: (id) => loadAI(id),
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
  const ai = d.loadAI(jobId);
  let note;
  if (ai[key]) note = ai[key].note;
  else if (x.kind !== 'new') note = x.kind === 'notbug' || x.kind === 'later' ? `已決定${x.kind === 'later' ? '待優化' : '不是缺陷'}「${x.bug.title}」，不用 AI` : x.kind === 'known' ? `已經是已知缺陷「${x.bug.title}」，不用 AI` : '不是受測系統缺陷（環境、知識過時或腳本，程式已分好），不用 AI';
  else {
    let g = d.loadSuggest(jobId)[key];
    if (!g) {
      const t0 = Date.now();
      const r = await suggestOne(s, jobId, x, d);
      if (!r.ok) return { ok: false, error: r.error };
      g = { ...r.answer, 組: key };
      d.saveSuggest(jobId, { [key]: g });
      try { d.log?.(jobId, { ms: Date.now() - t0, aiCalls: r.calls, ai: `第 ${n} 條 ${x.line.slice(0, 40)}：建議 ${sayOf(g).slice(0, 120)}` }); } catch { /* 記不了不影響結果 */ }
    }
    note = `建議：${sayOf(g)}`;
  }
  return { ok: true, note, status: rewrite(jobId, s, items, ai, `AI 看了第 ${n} 條`, d) };
}

/** 重寫工單結果（AI 給建議、人按按鈕決定 decide_fail.mjs 共用）：用同一支 render（主線或 variant），狀態照「新失敗是不是都處理過」重算；回新狀態 */
export function rewrite(jobId, s, items, ai, what, d = defaultDeps) {
  const rend = VARIANTS[s.rule]?.render ? (st, a) => VARIANTS[s.rule].render(st, a) : renderMain;
  const out = rend({ ...s, items, status: '', suggest: d.loadSuggest(jobId), suggestNote: '' }, ai);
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
