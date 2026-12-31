// 工單失敗清單（每條失敗一行、看得懂；12-29 起新失敗 AI 會先看、給建議，人決定）。
// 主線收尾（retest.mjs、batch2.mjs 的 close）、AI 分析（analyze_fail.mjs）、辦公室每條失敗的按鈕（plugin_api /flow-items）都用這一份：
//   classify(run, known)       → 每條失敗分成 new／known／notbug（人決定過不是缺陷）／later（待優化）／seed／login／notrun（純函式，不回寫 Notion）
//   shortName(line)、reasonOf(sig) → 「F06 IP回收」「等 API 回應逾時」
//   render(s, ai)              → { status, result }：工單結果文字（第一行就是結論）＋狀態
//   loadFlowState(jobId)       → 流程自己的紀錄（LangGraph checkpoint：run、job、extra…），AI 分析、決定都吃這份，不另存檔
//   node scripts/flow/fail_items.mjs --job=<id>   → 一行 JSON：每條失敗＋AI 分析結果＋有沒有 trace（辦公室用）
// 處理過的記在 state/flows/<工單>_ai.json，AI 的建議記在 <工單>_suggest.json（key＝測試｜特徵）。
import { flowDir } from './flow_dir.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { failureKey, findKnown, loadKnown, sameKnown } from '../lib/known_failures.mjs';
import { findTrace, parseLine } from '../lib/trace_digest.mjs';
import { ROOT } from '../lib/paths.mjs';
export { ROOT };

const flowsDir = () => flowDir();

export const NOT_RUN = /^整支沒跑起來|auth\.setup\.ts/; // run-flow-card 的「整支沒跑起來：…」、登入步驟「登入並保存登入狀態（_agents_trial/auth.setup.ts:16）」
// 程式先分有把握的（12-11 失敗分層）：剩下的 new 才交 AI（skills/analyze-failure）
// 環境：.89 連不到外部系統（Splunk、Rapid7、防火牆…）、缺資料表、受測系統本身連不上
export const ENV_FAIL = /No route to host|EHOSTUNREACH|ENOTFOUND|ECONNREFUSED|ECONNRESET|net::ERR_|relation "[^"]+" does not exist|Table '[^']+' doesn't exist|資料表\S* ?不存在/i;
// 頁面物件跟畫面對不上（12-15，pom/lib/對不上.ts）：測試當場記了現場，工單開問題卡問改版還是缺陷（scripts/pom-gen/pom_mismatch.mjs）
export const POM_MISMATCH = /【頁面物件不符】([a-z]{12})/; // id 只有字母（errorSig 會吃掉數字）
// 知識過時：頁面物件要的視窗／列操作／分類畫面上沒有（pom/lib 的訊息）→ 頁面改版或頁面物件被換成骨架，走材料更新
export const STALE_POM =/沒有「[^」]+」這個(視窗|列操作|分類|欄位|按鈕|頁籤)/;
// 腳本：測試程式自己出錯（呼叫不存在的方法、讀 undefined）→ 修測試
export const SCRIPT_BUG = /TypeError: .*(is not a function|Cannot read propert)|ReferenceError: /;
export const NO_SEED = /找不到種子(資料)?，也沒寫在|種子網段 \S+ 的可用 IP 不夠/; // 篩選.api「找不到種子資料，也沒寫在…」／篩選.ui「後端找不到種子，也沒寫在…」／資產管理 _lib.ts freeIps（12-15：.89 重置後種子網段不見，被當新失敗叫 AI）

export const aiKey = (line, sig) => `${failureKey(line)}｜${sig || ''}`;

// 報告.html 裡每支測試的錨點（round_report.mjs buildFlow 寫 id、辦公室「看報告」跳到那條）：檔名＋行號
export function anchorOf(file, line) {
  let h = 5381;
  for (const c of `${path.basename(String(file || '').replace(/\\/g, '/'))}:${line}`) h = ((h << 5) + h + c.codePointAt(0)) >>> 0;
  return `t${h.toString(36)}`;
}

/**
 * run.failed／failedSig → [{ n, line, sig, kind, bug?, near? }]。n 從 1 起算、對 run.failed 的位置；
 * run.knownStill（test.fail 如預期失敗＝已知缺陷還在，run-flow-card 寫的）接在後面：n 從 failed.length+1 起，
 *   對到缺陷 id → kind known（expected:true，checkKnown 照樣回寫還在）；對不到 → kind still（只列出來、不回寫）
 * 已知比對（known_failures.mjs findKnown／sameKnown）：key 去掉流程代碼也配；特徵空時測試名對上＋斷言不符就算（11-27 F23）
 */
export function classify(run, known = {}) {
  const fails = (run?.failed || []).map((line, i) => {
    const sig = run.failedSig?.[i] || '';
    const n = i + 1;
    // AI 探索的發現（run.byAI）是人話，不是程式錯誤訊息：不套下面那些比對（講到「沒有「匯出」按鈕」會被當成知識過時），原文整句給人看
    if (run.byAI) return { n, line, sig, kind: 'new', text: sig };
    const basis = run.failedBasis?.[i] || '';
    if (NO_SEED.test(`${line} ${sig}`)) return { n, line, sig, kind: 'seed' };
    if (NOT_RUN.test(line)) return { n, line, sig, kind: /auth\.setup/.test(line) ? 'login' : 'notrun' };
    const k = findKnown(known, line)?.entry;
    if (sameKnown(k, sig)) return { n, line, sig, kind: k.notBug ? 'notbug' : k.later ? 'later' : 'known', bug: { id: k.id, title: k.title } };
    if (run.failedLimit?.[i]) return { n, line, sig, kind: 'limit', why: run.failedLimit[i] };
    if (ENV_FAIL.test(sig)) return { n, line, sig, kind: 'env' };
    const pm = sig.match(POM_MISMATCH);
    if (pm) return { n, line, sig, kind: 'pom', mismatch: pm[1] };
    if (STALE_POM.test(sig)) return { n, line, sig, kind: 'stale' };
    if (SCRIPT_BUG.test(sig)) return { n, line, sig, kind: 'script' };
    return { n, line, sig, kind: 'new', ...(basis ? { basis } : {}), ...(k ? { near: { id: k.id, title: k.title, sig: k.sig || '' } } : {}) };
  });
  const base = fails.length;
  const titles = Object.values(known || {});
  const still = (run?.knownStill || []).map((x, j) => {
    const n = base + j + 1;
    const k = x.bug?.id ? x.bug : findKnown(known, x.line)?.entry || (x.note ? titles.find((e) => e.title === x.note) : null);
    return k?.id ? { n, line: x.line, sig: x.sig || '', kind: 'known', expected: true, bug: { id: k.id, title: k.title || x.note } }
      : { n, line: x.line, sig: x.sig || '', kind: 'still', note: x.note || '' };
  });
  return [...fails, ...still];
}

// 「F06 IP回收：畫面申請 → …（_agents_trial/…spec.ts:11）」→「F06 IP回收」
export function shortName(line) {
  const s = String(line).replace(/（[^（）]*:\d+）\s*$/, '').replace(/^【[^】]*】\s*/, '').trim();
  const head = s.split(/[：:]/)[0].trim();
  return (head || s).slice(0, 60);
}

/** 這條是哪一版測試：'API'｜'畫面'；不是測試檔（探索）回 ''。看檔案路徑，不看測試名 */
export function versionOf(line) {
  const file = parseLine(line)?.file || '';
  return !file ? '' : /(^|\/)_api\/|\.api\.spec\.ts$/.test(file) ? 'API' : '畫面';
}
const withVersion = (line) => { const v = versionOf(line); return `${shortName(line)}${v && `（${v}版）`}`; };

// 失敗特徵 → 一句白話；測試自己寫的說明（Error: 刪除後要有成功訊息 expect(…)）優先
export function reasonOf(sig) {
  const s = String(sig || '').replace(/<數>/g, '…').trim(); // 特徵把流水號換成 <數>，給人看用「…」
  if (!s) return '（沒抓到失敗訊息）';
  if (POM_MISMATCH.test(s)) return pomWhat(s);
  const own = s.match(/^(?:Error|AssertionError):\s*(.+?)\s+expect\(/)?.[1];
  if (own && !/^expect/.test(own)) return own.slice(0, 80);
  if (/waitForResponse/.test(s) && /Timeout/.test(s)) return '等 API 回應逾時';
  if (/Test timeout of/.test(s)) return '整支測試超過時間上限';
  if (/net::ERR|ECONNREFUSED|ECONNRESET/.test(s)) return '連不到受測系統';
  const act = s.match(/TimeoutError: (?:locator|page)\.(\w+): Timeout/)?.[1];
  if (act) return `等畫面元素逾時（${act}）`;
  if (/toBeVisible\(\) failed/.test(s)) return '畫面上找不到該出現的東西';
  return s.replace(/^Error:\s*/, '').slice(0, 80);
}

// 頁面物件對不上的那句：「「新增network」視窗找不到欄位「Gateway」」（拿掉標記、id、括號說明）
export const pomWhat = (sig) => String(sig).replace(/^.*?【頁面物件不符】\S+\s*/, '').replace(/（頁面物件跟畫面不一樣）.*$/s, '').trim();

// applyAnswer 的一句話開頭帶「失敗 1：」：每條各自列時拿掉（也避免辦公室把「失敗 1」算進失敗數）
export const stripLabel = (note) => String(note || '').replace(/^失敗 \d+(（[^）]*）)?：\s*/, '');

// AI 的建議（suggest_fail.mjs）→ 一句白話。「失敗 3」這種字會被辦公室算進失敗數，拿掉中間的空白
const SAY = { 建單: (g) => `是缺陷「${g.標題}」`, 還在: () => '跟已有的缺陷同一個原因，併到那筆', 修測試: () => '不是缺陷，是測試的操作壞了，讓 AI 改測試', 測試預期不合理: () => '不是缺陷，是測試寫錯', 環境問題: () => '不是缺陷，是環境問題' };
export const sayOf = (g) => `${SAY[g.動作](g)}${g.說明 ? `（${g.說明}）` : ''}`.replace(/失敗 (?=\d)/g, '失敗');

// 這條是誰處理的：人按按鈕決定的，還是 AI 分析的（12-29 以前 AI 會直接開單，舊紀錄還有）
const whoOf = (a) => (a.by === 'user' ? '你決定' : 'AI');

const KIND_NOTE = { limit: '環境限制（確認過）：受測環境做不到', seed: '環境：種子沒建好', login: '環境：登入步驟失敗', notrun: '腳本／執行：整支沒跑起來',
  env: '環境：.89 連不到外部系統或缺資料', pom: '頁面物件跟畫面對不上：測試中斷，問你改版還是缺陷', stale:'知識過時：頁面物件跟畫面對不上（開材料更新）', script: '腳本：測試程式本身出錯（修測試）' };

/**
 * 工單結果文字＋狀態（純函式）。s：流程 state（run、tests、rule、knownNotes 以外另看 verified、freshNote、seedNote、status、extra）。
 * opts.head：variant 自己的「跑了什麼」幾行；opts.tail：variant 的其他行；opts.counts：沒有 passed 時用 summary 的字
 */
export function render(s, done = {}, { head = [], tail = [], counts } = {}) {
  const ai = { ...s.handled, ...done }; // handled：主線自己處理掉的（交給 AI 改測試的）
  const r = s.run || { failed: [] };
  const items = s.items || classify(r, {});
  const news = items.filter((x) => x.kind === 'new');
  const known = items.filter((x) => x.kind === 'known' && !x.expected);
  const stills = items.filter((x) => x.expected || x.kind === 'still'); // test.fail 如預期失敗＝已知缺陷還在（不算在失敗數裡）
  const notBug = items.filter((x) => x.kind === 'notbug'); // 人決定過不是缺陷：列出來、不再問
  const later = items.filter((x) => x.kind === 'later'); // 人決定待優化：列出來、不再問
  const fixing = items.filter((x) => x.kind === 'script' && ai[aiKey(x.line, x.sig)]); // 測試程式出錯、已經交給 AI 改
  const env = items.filter((x) => KIND_NOTE[x.kind] && !fixing.includes(x));
  const open = news.filter((x) => !ai[aiKey(x.line, x.sig)]);
  const total = r.failed.length;
  const cnt = counts ?? (r.passed || total || stills.length ? `通過 ${r.passed || 0}、失敗 ${total}${stills.length ? `、已知缺陷還在 ${stills.length}` : ''}${r.skipped ? `、略過 ${r.skipped}` : ''}` : '');
  const allSkipped = !r.passed && !total && !stills.length && r.skipped > 0;
  const extra = [known.length ? `已知缺陷 ${known.length}` : '', notBug.length ? `不是缺陷 ${notBug.length}` : '', later.length ? `待優化 ${later.length}` : '', env.length ? `環境／知識過時／腳本 ${env.length}` : ''].filter(Boolean).join('、');
  const paren = cnt ? `（${cnt}${extra ? `，其中${extra}` : ''}）` : '';
  let first;
  if (allSkipped) first = `⚠ 全部略過，這次沒有真的測到東西${paren}`;
  else if (env.length && env.every((x) => x.kind === 'pom') && !news.length && !known.length) first = `⚠ 畫面跟頁面物件對不上，等你決定改版還是缺陷${paren}`;
  else if (env.length && !news.length && !known.length) first = `✗ 沒跑完：${env.map((x) => KIND_NOTE[x.kind].replace(/^.*：/, '')).filter((v, i, a) => a.indexOf(v) === i).join('、')}${paren}`;
  else if (open.length) first = `⚠ ${open.length} 條新失敗要看${paren}`;
  else if (news.length) first = `✓ 新失敗都處理過了${paren}`;
  else if (known.length || stills.length || ((notBug.length || later.length) && !env.length)) first = `✓ 沒有新失敗${paren}`;
  else if (env.length) first = `✗ 沒跑完${paren}`;
  // 有略過就不是「全部通過」（12-18 #29：篩選 6 項略過 5 項，卡片寫 ✓ 全部通過）；原因在下面「略過原因」
  else if (r.skipped > 0) first = `⚠ 只測到一部分：${r.skipped} 項略過沒測${paren}`;
  else first = `✓ 全部通過${paren}`;

  const lines = [first, ...head];
  if (news.length) {
    lines.push('', '新失敗');
    news.forEach((x, i) => {
      lines.push(`${i + 1}. ${withVersion(x.line)}：${x.text || reasonOf(x.sig)}`);
      const a = ai[aiKey(x.line, x.sig)];
      const g = s.suggest?.[aiKey(x.line, x.sig)];
      if (a) lines.push(`   → ${whoOf(a)}：${stripLabel(a.note)}`);
      else if (g) lines.push(`   → AI 建議：${sayOf(g)}`);
      if (x.near) lines.push(`   （同一支測試有已知缺陷「${x.near.title}」，但這次失敗原因不同）`);
    });
  }
  if (known.length) {
    lines.push('', '已知缺陷（這次也失敗）');
    for (const x of known) lines.push(`・${withVersion(x.line)}：${s.verified?.[x.bug.id] || `「${x.bug.title}」`}`);
  }
  if (notBug.length) {
    lines.push('', '決定過不是缺陷（不再問）');
    for (const x of notBug) lines.push(`・${withVersion(x.line)}：「${x.bug.title}」`);
  }
  if (later.length) {
    lines.push('', '待優化（記下了，不再問）');
    for (const x of later) lines.push(`・${withVersion(x.line)}：「${x.bug.title}」`);
  }
  if (stills.length) {
    lines.push('', '已知缺陷還在（test.fail 標記，如預期失敗）');
    for (const x of stills) lines.push(`・${withVersion(x.line)}：${x.bug ? s.verified?.[x.bug.id] || `「${x.bug.title}」` : x.note ? `「${x.note}」（沒對到 Notion 那筆，沒回寫）` : '（test.fail 沒寫 Notion 標題，沒回寫）'}`);
  }
  if (r.observations?.length) {
    lines.push('', '待人判斷（測試記下、沒寫成斷言）');
    for (const o of r.observations.slice(0, 10)) lines.push(`・${shortName(o.line)}：${String(o.note).slice(0, 160)}`);
    if (r.observations.length > 10) lines.push(`・還有 ${r.observations.length - 10} 條，看報告`);
  }
  if (fixing.length) {
    lines.push('', '測試自己壞了（已交給 AI 改）');
    for (const x of fixing) lines.push(`・${withVersion(x.line)}：${reasonOf(x.sig)}\n   → ${whoOf(ai[aiKey(x.line, x.sig)])}：${ai[aiKey(x.line, x.sig)].note}`);
  }
  if (env.length) {
    lines.push('', '不是受測系統缺陷（環境、知識過時、腳本，要人看）');
    for (const x of env) {
      if (x.kind !== 'pom') { lines.push(`・${KIND_NOTE[x.kind]}：${shortName(x.line)}${x.why ? `，${x.why}` : ''}`); continue; }
      // 頁面物件對不上：哪裡找不到什麼＋問題卡（回答改版會修好、重跑這張單）
      const what = pomWhat(x.sig);
      const card = s.pomCards?.[x.mismatch];
      lines.push(`・頁面物件跟畫面對不上：${shortName(x.line)}，${what}${card?.startsWith('!') ? `；開「改版還是缺陷」的卡失敗（${card.slice(1)}），要人看` : card ? `；已問你改版還是缺陷（${card}），回答改版會修好頁面物件、重跑這張單` : ''}`);
    }
  }
  const other = [
    ...(r.skipReasons?.length ? [`略過原因：${r.skipReasons.slice(0, 3).map((x) => `${x.reason}（${x.n} 項）`).join('；')}${r.skipReasons.length > 3 ? `；還有 ${r.skipReasons.length - 3} 種` : ''}`] : []),
    ...(s.freshNote ? [`畫面：${s.freshNote}`] : []),
    ...(s.seedNote ? [`種子：${s.seedNote}`] : []),
    ...(s.suggestNote ? [s.suggestNote] : []),
    ...tail.filter(Boolean),
  ];
  if (other.length) lines.push('', ...other);
  if (r.report) lines.push(`報告：${r.report}`);

  // 狀態：流程已經定了（人工停止、No tests found、沒跑起來）照舊；有新失敗還沒分析＝等人決定（11-26 使用者選 B）
  // 全部略過（通過 0、失敗 0、略過>0）＝這次沒真的測到，不能是綠色完成（11-27 篩選 19 條全略過）→ 等人決定
  // 12-15：缺種子也等人決定（開跑前已經自動補過種子，還缺＝補種子本身出問題；以前算完成，測試沒過卻是綠色）
  const status = s.status || (allSkipped || env.length || open.length ? '等人決定' : '完成');
  return { status, result: lines.join('\n') };
}

// ---- 流程紀錄（LangGraph checkpoint）＋ AI 分析紀錄 ----
export async function loadFlowState(jobId, dir = flowsDir()) {
  const tf = path.join(dir, `${jobId}.thread`);
  const thread = fs.existsSync(tf) ? fs.readFileSync(tf, 'utf8').trim() : jobId;
  const { SqliteSaver } = await import('@langchain/langgraph-checkpoint-sqlite');
  const cp = SqliteSaver.fromConnString(path.join(dir, 'checkpoints.sqlite'));
  const t = await cp.getTuple({ configurable: { thread_id: thread } });
  return t?.checkpoint?.channel_values || null;
}
const readRec = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
function addRec(f, add) {
  const all = { ...readRec(f), ...add };
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(all, null, 1), 'utf8');
  return all;
}
// 處理過的（人決定的；舊紀錄有 AI 直接開單的）
export const loadAI = (jobId, dir = flowsDir()) => readRec(path.join(dir, `${jobId}_ai.json`));
export const saveAI = (jobId, key, rec, dir = flowsDir()) => addRec(path.join(dir, `${jobId}_ai.json`), { [key]: { ...rec, at: new Date().toISOString() } });
// AI 的建議：跟處理過的分開存，有建議不等於處理過
export const loadSuggest = (jobId, dir = flowsDir()) => readRec(path.join(dir, `${jobId}_suggest.json`));
export const saveSuggest = (jobId, add, dir = flowsDir()) => addRec(path.join(dir, `${jobId}_suggest.json`), Object.fromEntries(Object.entries(add).map(([k, g]) => [k, { ...g, at: new Date().toISOString() }])));

// 這一條失敗自己的 trace.zip（同名測試照出現順序配）；沒有回 ''
export function traceOf(run, n) {
  // n 超過 failed 的是 knownStill（test.fail 已知缺陷還在，classify 接在後面）
  const all = [...(run.failed || []), ...(run.knownStill || []).map((x) => x.line)];
  const line = all[n - 1];
  if (!line) return '';
  const nth = all.slice(0, n - 1).filter((x) => x === line).length;
  const dir = path.resolve(ROOT, run.trace || '');
  try { return findTrace(dir, line, undefined, undefined, nth) || ''; } catch { return ''; }
}

/** 探索的第 n 條發現 AI 截的圖（絕對路徑），沒有回 ''（12-31）。順序跟 explore_flow 的 run.failed 一樣：失敗的頁、每頁的 fails */
export function exploreShotOf(s, n) {
  if (!s?.run?.byAI) return '';
  const pairs = (s.extra?.verdicts || []).filter((v) => v.verdict === '失敗').flatMap((v) => v.fails.map((_, i) => [v, v.failShots?.[i] || '']));
  const [v, name] = pairs[n - 1] || [];
  const hit = name && (v.shots || []).find((p) => path.basename(p) === name);
  const f = hit ? path.resolve(ROOT, hit) : '';
  return f && fs.existsSync(f) ? f : '';
}

/** 辦公室用：每條失敗＋分類＋AI 結果＋trace */
export function itemsFor(s, ai, known, suggest = {}) {
  const all = classify(s.run, known);
  const gOf = (x) => (x.kind === 'new' && !ai[aiKey(x.line, x.sig)] ? suggest[aiKey(x.line, x.sig)] : null);
  return all.map((x) => {
    const g = gOf(x);
    const tr = s.run.trace ? traceOf(s.run, x.n) : '';
    const pl = parseLine(x.line);
    return { ...x, ...(x.kind === 'pom' ? { card: s.pomCards?.[x.mismatch] || '' } : {}), ...(g ? { suggest: sayOf(g), same: all.filter((y) => y !== x && gOf(y)?.組 === g.組).length } : {}), name: shortName(x.line), version: versionOf(x.line), reason: x.text || reasonOf(x.sig), anchor: pl ? anchorOf(pl.file, pl.line) : '', ...(ai[aiKey(x.line, x.sig)]?.note ? { ai: stripLabel(ai[aiKey(x.line, x.sig)].note), who: whoOf(ai[aiKey(x.line, x.sig)]) } : { ai: '', who: '' }), trace: tr && fs.existsSync(tr) ? tr : '', shot: !!exploreShotOf(s, x.n) };
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const jobId = (process.argv.find((a) => a.startsWith('--job=')) || '').slice(6).replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
  if (!jobId) { console.log(JSON.stringify({ error: '要帶 --job=<工單 id>' })); process.exit(2); }
  try {
    const s = await loadFlowState(jobId);
    if (!s?.run) { console.log(JSON.stringify({ items: [], why: '這張工單沒有測試結果' })); process.exit(0); }
    // analyzable：11-26 以後的主線（有 items）才能按 AI 分析；以前的單主線已經叫過 AI，再分析會重複建單
    console.log(JSON.stringify({ rule: s.rule, analyzable: !!s.items, items: itemsFor(s, loadAI(jobId), loadKnown(), loadSuggest(jobId)) }));
  } catch (e) {
    console.log(JSON.stringify({ error: String(e.message).split('\n')[0] }));
    process.exit(1);
  }
}
