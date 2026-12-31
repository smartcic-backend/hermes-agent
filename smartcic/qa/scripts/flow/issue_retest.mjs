// 固定流程：Issue 重測（11-24 使用者，辦公室「Issue 追蹤」的「更版重新比對」／每列「再測一次」）。
// 看板（前端專案進度管理）放到 Done(Testing) 的缺陷，逐筆跑重現測試，結果存本機 state/issue_retest.json 顯示在辦公室，真的測到的也寫回 Notion「最後驗證」。
// 12-30 起驗證修好只走這條（使用者）：issue_watch 看到 Done(Testing) 就開這張單；測完改看板：還在 → 問題修正、已修好 → QC完成
// （同一張 issue 對到幾筆缺陷：有一筆還在就問題修正）。Notion 用 bug_verify --no-close 寫最後驗證；看板改成 QC完成的，Notion 狀態一起改「結案」（--done）、issue 關掉（12-30 使用者：也要 close）。
//
//   讀工單 → 讀看板（issue_watch，只讀自己開的 issue）→ 挑清單 → 逐筆跑重現測試 → 新失敗 AI 判一次（還在／環境問題）→ 存結果＋回寫 Notion 最後驗證＋改看板 → 回寫工單
//
// 工單：標題「Issue 重測：…」（派工對照表規則「Issue 重測」）；背景「只測缺陷：<32 碼>」＝再測一次那一筆（不管看板、測過沒），沒寫＝看板 Done(Testing) 且還沒重測過的全部。再測一次的那筆不在 Done(Testing) 就不動看板。
// 沒有重現測試（「重測方式」不是存在的 tests/… 檔）→ 結果「要手動看」，不假裝測過。
// 跑測試用 retest_run.mjs --no-notion（寫入測試它會自己拿模組鎖）。已知失敗（known_failures 對到這筆、特徵一樣）＝還在，不叫 AI。
//
//   import { buildIssueRetest, ISSUE_RULES, ISSUE_STEPS } from './issue_retest.mjs'
import { flowDir } from './flow_dir.mjs';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { defaultDeps as base, ROOT } from './retest.mjs';
import { isAiDown, aiDownText } from './ask_ai.mjs';
import { askFor } from './ai_models.mjs';
import { runScript } from './batch2.mjs';
import { BOARD, DONE, boardFor, closeIssue, pending, readJson, retestFile, setBoard, testOf, watch, watchFile } from '../github/issue_watch.mjs';
import { stepNames } from './flow_steps.mjs';
import { readAgain, saveAgain } from './start.mjs';
export { testOf };

export const ISSUE_RULES = ['Issue 重測'];
export const ISSUE_STEPS = stepNames('Issue 重測');  // 步驟表只有一份：flow_steps.json
export const VERDICTS = ['已修好', '還在', '環境問題', '這輪沒測到', '對不到頁名', '要手動看', '看不出來'];
// 結果給人看的說法（12-31 使用者：「還在 1」看不出是沒修好）
const SAY = { 已修好: '已修好', 還在: '還沒修好（缺陷還在）', 環境問題: '沒測成（環境問題）', 看不出來: '看不出修好沒' };

const keep = (d) => Annotation({ reducer: (_, b) => b, default: () => d });
const State = Annotation.Root({
  jobId: keep(''), job: keep(null), rule: keep(''), only: keep(''),
  items: keep([]), // [{ number, url, board, bug: { id, 標題, 頁面, 重測方式 } }]
  results: keep({}), // bugId → { verdict, detail, test, report, failed }
  aiCalls: keep(0), tries: keep(0), why: keep(''), note: keep(''),
  status: keep(''), result: keep(''), aiDown: keep(''),
  notion: keep([]), // 回寫 Notion 沒成功的那幾筆（寫在工單結果）
  moved: keep([]), // 看板改了哪些／沒改成的原因（寫在工單結果）
});

// AI 回一個 JSON 陣列：[{ 序號, 判斷: 還在|環境問題, 原因 }]；每筆都要有、判斷只能兩種
export function parseJudge(text, n) {
  const t = String(text || '');
  const end = t.lastIndexOf(']');
  for (let i = t.lastIndexOf('[', end); i >= 0 && end > 0; i = i ? t.lastIndexOf('[', i - 1) : -1) {
    try {
      const a = JSON.parse(t.slice(i, end + 1));
      if (!Array.isArray(a)) continue;
      const by = {};
      for (const x of a) if (['還在', '環境問題'].includes(x?.判斷) && Number(x.序號) >= 1 && Number(x.序號) <= n) by[Number(x.序號)] = { 判斷: x.判斷, 原因: String(x.原因 || '') };
      if (Object.keys(by).length === n) return { ok: true, by };
      return { ok: false, why: `只判了 ${Object.keys(by).length}／${n} 筆，或判斷不是「還在／環境問題」` };
    } catch { /* 試前一個 [ */ }
  }
  return { ok: false, why: '沒有 JSON 陣列' };
}

export function promptFor(list) {
  return ['下面的資料腳本都查好了，不要查檔、不要下指令、不要用任何工具，直接回答。',
    '每一筆都是：開發在 GitHub 看板把 issue 拉到 Done(Testing) 之後，我們跑那筆缺陷的重現測試，結果還是失敗。請判斷每筆是「還在」還是「環境問題」：',
    '', ...list.map((x, i) => [`${i + 1}. 缺陷：${x.bug.標題}（issue #${x.number}）`, `   測試：${x.test}`,
      ...x.failed.slice(0, 3).map((f) => `   失敗：${f.line}｜特徵：${f.sig || '（沒抓到）'}`)].join('\n')),
    '', '只回一行 JSON 陣列，每筆一個，不要加別的字：[{"序號":1,"判斷":"還在","原因":"一句話"}]'].join('\n');
}

export const defaultDeps = {
  showJob: base.showJob,
  updateJob: base.updateJob,
  matchJob: base.matchJob,
  watch: () => watch(),
  readWatch: () => readJson(watchFile(), { items: [] }),
  readRetest: () => readJson(retestFile(), {}),
  writeRetest(data) { const f = retestFile(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(data, null, 1), 'utf8'); },
  // 一筆跑一次 retest_run --no-notion；回 RESULT_JSON 那行的物件（沒有＝沒跑起來）
  retestOne(body, log) {
    const r = runScript(process.execPath, ['scripts/round/retest_run.mjs', `--body=${body}`, '--no-notion'], log);
    const line = r.text.split('\n').find((l) => l.startsWith('RESULT_JSON:'));
    const summary = (r.text.split('===== 卡片 summary（照抄）=====')[1] || r.text).trim().split('\n')[0] || '';
    return line ? JSON.parse(line.slice('RESULT_JSON:'.length)) : { verdict: '這輪沒測到', failed: [], report: '', error: summary.slice(0, 200) };
  },
  // 已修好／還在回寫 Notion 最後驗證（12-30）；--no-close：不關 issue；done＝看板已改 QC完成 → Notion 狀態也改結案。回 '' 成功，失敗回原因（不擋其他筆）
  verify(bugId, result, trace, done) {
    const r = spawnSync(process.execPath, ['scripts/notion/bug_verify.mjs', `--id=${bugId}`, `--result=${result}`, '--no-close', ...(done ? ['--done'] : []), ...(trace ? [`--trace=${trace}`] : [])], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 180_000 });
    return r.status ? (r.stderr || r.stdout || r.error?.message || '').trim().split('\n')[0] || `結束碼 ${r.status}` : '';
  },
  // 改看板 Status；回 '' 成功，失敗回原因（不擋其他筆）
  setBoard: (number, name) => setBoard(number, name),
  closeIssue: (number, comment) => closeIssue(number, comment),
  ask: (prompt) => askFor('retest', prompt, { skill: 'retest-issue' }),
  again: (jobId) => readAgain(jobId),
  // 開補重現測試重寫那筆的測試（帶補充、寫完叫回這張）。回 open_job 的結果
  rewrite({ bug, hint, then }) {
    const [mod, page, ...rest] = String(bug.標題 || '').split('_');
    const need = `補重現測試:${bug.id}|${bug.頁面 || page || ''}|${rest.join('_') || bug.標題}`;
    const r = spawnSync(process.execPath, ['scripts/flow/open_job.mjs', '--type=write', ...(mod ? [`--module=${mod}`] : []), `--need=${need}`, `--hint=${hint}`, `--then=${then}`], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 150_000 });
    if (r.status) throw new Error((r.stderr || r.stdout || '').trim().split('\n').pop()?.slice(0, 200) || `結束碼 ${r.status}`);
    return JSON.parse(r.stdout.trim().split('\n').pop());
  },
  clearHint: (jobId) => saveAgain(jobId, { hint: '' }),
  now: () => new Date().toISOString(),
};

function logged(name, fn, logDir) {
  return async (s) => {
    const t0 = Date.now();
    const out = await fn(s);
    if (logDir && s.jobId) {
      fs.mkdirSync(logDir, { recursive: true });
      const x = { step: name, ms: Date.now() - t0, at: new Date().toISOString(), flow: 'Issue 重測', ...(out?.status ? { status: out.status } : {}) };
      if (name === 'readJob' && out?.job?.工單) x.title = out.job.工單;
      if (name === 'judge') x.ai = out?.why ? `格式不對：${out.why}` : '判完';
      if (out?.aiCalls) x.aiCalls = out.aiCalls;
      fs.appendFileSync(path.join(logDir, `${s.jobId}.jsonl`), JSON.stringify(x) + '\n', 'utf8');
    }
    return out;
  };
}

export function buildIssueRetest(deps = defaultDeps, { checkpointer, interruptAfter, logDir = flowDir(), root = ROOT } = {}) {
  const d = { ...defaultDeps, ...deps };

  async function readJob(s) {
    const j = d.showJob(s.jobId);
    const m = d.matchJob({ title: j.工單, context: j.背景, page: j.頁面 });
    if (!ISSUE_RULES.includes(m.rule)) return { job: j, rule: m.rule || '', status: '不收', result: m.rule ? `規則「${m.rule}」不是 Issue 重測` : m.why };
    const only = String(j.背景 || '').match(/只測缺陷[：:]\s*([0-9a-f]{32})/)?.[1] || '';
    d.updateJob(s.jobId, { status: '處理中', owner: '固定流程', progress: `派工方式：固定流程（Issue 重測）；${only ? '再測一次這一筆' : `讀看板、挑 ${DONE} 還沒重測的`}` });
    return { job: j, rule: m.rule, only };
  }

  // 先重查一次看板（按鈕按下去時要最新的）；查不到就用上次存的，並記一句
  async function refresh(s) {
    let w;
    let note = '';
    try { w = await d.watch(); if (w?.skipped) { note = w.skipped; w = d.readWatch(); } } catch (e) { note = `看板這次讀不到，用上次的（${e.message}）`; w = d.readWatch(); }
    const items = s.only ? (w.items || []).filter((x) => x.bug?.id === s.only) : pending(w, d.readRetest());
    if (!items.length) return { note, status: s.only ? '失敗' : '完成', result: s.only ? `看板追蹤裡沒有這筆缺陷（${s.only}）：Notion「下一步」要有自己開的 issue 連結` : `沒有要重測的：看板 ${DONE} 的都重測過了${note ? `（${note}）` : ''}` };
    // 12-31 使用者：重跑時補充（例：我手動測過已修好，測試是自己操作失敗）→ 照補充重寫那筆的重現測試，寫好自動叫回這張再測一次
    const hint = s.only ? (d.again(s.jobId) || {}).hint || '' : '';
    if (hint) {
      const x = items[0];
      d.clearHint(s.jobId); // 叫回來那次要照常跑測試，不能又開一張
      try {
        const r = d.rewrite({ bug: x.bug, hint, then: s.jobId });
        return { items, note, status: '完成', result: r.existed ? `#${x.number} ${x.bug.標題}：${r.started}` : `照你的補充重寫重現測試中：#${x.number} ${x.bug.標題}\n已開「${r.title}」，寫好會自動回來再測一次這張` };
      } catch (e) { return { items, note, status: '失敗', result: `照你的補充重寫重現測試，開單失敗：${e.message}` }; }
    }
    return { items, note };
  }

  async function runTests(s) {
    const results = {};
    const work = path.join(logDir, `${s.jobId}_work`);
    const runnable = s.items.filter((x) => testOf(x.bug, root)).length;
    let n = 0;
    for (const x of s.items) {
      const test = testOf(x.bug, root);
      if (!test) { results[x.bug.id] = { verdict: '要手動看', detail: x.bug.重測方式 ? `重測方式：${x.bug.重測方式}` : '沒有重現測試', test: '', report: '', failed: [] }; continue; }
      n += 1;
      d.updateJob(s.jobId, { progress: `派工方式：固定流程（Issue 重測）；跑重現測試 ${n}／${runnable}（#${x.number}）` });
      const body = [`工單：${s.jobId}`, `重測方式：${test}`, `缺陷頁：bug_verify.mjs --id=${x.bug.id}`, x.bug.頁面 ? `頁面名稱：${x.bug.頁面.split(/[、,，]/)[0].trim()}` : ''].filter(Boolean).join('\n');
      const r = d.retestOne(body, path.join(work, `issue_${x.bug.id}.log`));
      results[x.bug.id] = { verdict: r.verdict, detail: r.error || (r.failed?.length ? `失敗 ${r.failed.length} 項：${r.failed[0].title || r.failed[0].line}` : r.verdict === '已修好' ? `通過 ${r.ran} 項` : ''), test, report: r.report || '', trace: r.trace || '', failed: r.failed || [] };
    }
    return { results };
  }
  const toJudge = (s) => s.items.filter((x) => s.results[x.bug.id]?.verdict === '待判斷');

  async function judge(s) {
    const list = toJudge(s).map((x) => ({ ...x, test: s.results[x.bug.id].test, failed: s.results[x.bug.id].failed }));
    const retry = s.tries ? `\n\n⚠ 上一次回的格式不對：${s.why}。這次只回 JSON 陣列。` : '';
    let p;
    try { const { text } = await d.ask(promptFor(list) + retry); p = parseJudge(text, list.length); } catch (e) {
      // AI 沒開起來：不再試（tries 直接到上限），測試結果照存、工單算失敗（共用判斷在 ask_ai.mjs）
      if (isAiDown(e)) return { aiCalls: s.aiCalls + 1, tries: 2, why: aiDownText(e), aiDown: aiDownText(e) };
      p = { ok: false, why: e.message.slice(0, 200) };
    }
    if (!p.ok) return { aiCalls: s.aiCalls + 1, tries: s.tries + 1, why: p.why };
    const results = { ...s.results };
    list.forEach((x, i) => { const a = p.by[i + 1]; results[x.bug.id] = { ...results[x.bug.id], verdict: a.判斷, detail: `${a.原因}（AI 判斷）` }; });
    return { aiCalls: s.aiCalls + 1, tries: s.tries + 1, why: '', results };
  }

  // AI 兩次都沒照格式：那幾筆標「看不出來」，不開問題卡（結果只顯示在辦公室，人看了自己判斷）
  async function save(s) {
    const results = { ...s.results };
    for (const x of toJudge({ ...s, results })) results[x.bug.id] = { ...results[x.bug.id], verdict: '看不出來', detail: `${s.aiDown ? s.aiDown : `AI 沒照格式回（${s.why}）`}；${results[x.bug.id].detail}` };
    const at = d.now();
    const all = d.readRetest();
    for (const x of s.items) {
      const r = results[x.bug.id];
      all[x.bug.id] = { at, number: x.number, board: x.board, verdict: r.verdict, detail: r.detail, test: r.test, report: r.report, job: s.jobId };
    }
    d.writeRetest(all);
    // 先改看板：只動現在在 Done(Testing) 的，一張 issue 改一次
    const moved = [];
    const qc = new Set(); // 看板真的改成 QC完成的 issue → Notion 也結案
    const byIssue = new Map();
    for (const x of s.items) if (x.board === DONE) byIssue.set(x.number, [...(byIssue.get(x.number) || []), results[x.bug.id].verdict]);
    for (const [number, vs] of byIssue) {
      const to = boardFor(vs);
      if (!to) continue;
      const why = d.setBoard(number, to);
      if (why || to !== BOARD.fixed) { moved.push(why ? `#${number} 看板沒改成「${to}」：${why}` : `#${number} 看板 → ${to}`); continue; }
      qc.add(number);
      const shut = d.closeIssue(number, `重現測試通過，看板改 QC完成、關閉（${s.jobId}）`);
      moved.push(`#${number} 看板 → ${to}，Notion 結案，${shut ? `issue 沒關成：${shut}` : 'issue 已關'}`);
    }
    // 真的測到的（已修好／還在）回寫 Notion 最後驗證；沒測到的不寫，免得蓋掉上次的結果
    const notion = [];
    for (const x of s.items) {
      const r = results[x.bug.id];
      if (!['已修好', '還在'].includes(r.verdict)) continue;
      const why = d.verify(x.bug.id, r.verdict, r.verdict === '還在' ? r.trace : '', qc.has(x.number)); // 修好了不換 trace（那筆要結案）
      notion.push(why ? `#${x.number} 沒寫進 Notion：${why}` : `#${x.number} Notion 最後驗證寫「${r.verdict}」${qc.has(x.number) ? '、狀態改結案' : ''}`);
    }
    return { results, notion, moved };
  }

  async function close(s) {
    if (s.status === '不收') return {};
    let status = s.status;
    let result = s.result;
    if (!status) {
      const by = {};
      for (const x of s.items) (by[s.results[x.bug.id].verdict] ||= []).push(x);
      // 只有跑出已修好／還在才算真的測到；一筆都沒有＝不是完成（12-30 使用者：補重現測試被停掉，4 筆都要手動看卻打綠勾）
      const tested = (by.已修好?.length || 0) + (by.還在?.length || 0);
      status = tested ? '完成' : '等人決定';
      const none = (by.要手動看?.length || 0) === s.items.length ? `${s.items.length} 筆都沒有重現測試，一筆都沒測：先補重現測試再重測` : `${s.items.length} 筆都沒真的測到：看下面各筆原因`;
      // 12-31 使用者：看不懂到底修好沒、只寫 #740 不直觀 → 第一行直接講結論＋缺陷名稱；下面只寫真的做了什麼（不放每次都一樣的說明）
      const one = s.items.length === 1 ? s.items[0] : null;
      const head = one ? `${SAY[s.results[one.bug.id].verdict] || s.results[one.bug.id].verdict}：#${one.number} ${one.bug.標題}`
        : `重測 ${s.items.length} 筆：${VERDICTS.filter((v) => by[v]).map((v) => `${SAY[v] || v} ${by[v].length}`).join('、')}`;
      result = [...(tested ? [] : [none]), head,
        ...(one ? [s.results[one.bug.id].detail && `測試：${s.results[one.bug.id].detail}`]
          : VERDICTS.filter((v) => by[v]).map((v) => `${SAY[v] || v}：${by[v].map((x) => `#${x.number} ${x.bug.標題}`).join('；')}`)),
        ...(s.moved || []), ...(s.notion || []), s.note ? `看板：${s.note}` : '', s.aiCalls ? `AI 判斷 ${s.aiCalls} 次` : ''].filter(Boolean).join('\n');
    }
    if (s.aiDown && !s.status) { status = '失敗'; result = `✗ 測試跑完了，但判斷沒做：${s.aiDown}\n${result}`; }
    d.updateJob(s.jobId, { status, result, progress: `固定流程（Issue 重測）做完：${status}` });
    return { status, result };
  }

  return new StateGraph(State)
    .addNode('readJob', logged('readJob', readJob, logDir))
    .addNode('refresh', logged('refresh', refresh, logDir))
    .addNode('runTests', logged('runTests', runTests, logDir))
    .addNode('judge', logged('judge', judge, logDir))
    .addNode('save', logged('save', save, logDir))
    .addNode('close', logged('close', close, logDir))
    .addEdge(START, 'readJob')
    .addConditionalEdges('readJob', (s) => (s.status ? 'close' : 'refresh'))
    .addConditionalEdges('refresh', (s) => (s.status ? 'close' : 'runTests'))
    .addConditionalEdges('runTests', (s) => (toJudge(s).length ? 'judge' : 'save'))
    .addConditionalEdges('judge', (s) => (!s.why || s.tries >= 2 ? 'save' : 'judge'))
    .addEdge('save', 'close')
    .addEdge('close', END)
    .compile({ checkpointer, ...(interruptAfter ? { interruptAfter } : {}) });
}
