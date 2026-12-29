// 人直接決定一條失敗（12-29 使用者：待決策要有按鈕，按了跟自己在 Notion 上改一樣）。不叫 AI。
//
//   node scripts/flow/decide_fail.mjs --job=<工單 id> --n=<第幾條> --options                         開單要填的：預設標題、類型、可以併的缺陷
//   node scripts/flow/decide_fail.mjs --job=… --n=… --do=bug --title="模組_頁面_問題" --type=<類型>   是缺陷 → Notion 建一筆「已核對」
//   node scripts/flow/decide_fail.mjs --job=… --n=… --do=same --bug=<缺陷 id>                        跟那筆同一個原因 → 記到那筆、最後驗證「還在」
//   node scripts/flow/decide_fail.mjs --job=… --n=… --do=ai                                         照 AI 的建議做（suggest_fail.mjs）；一樣原因的一起決定
//   node scripts/flow/decide_fail.mjs --job=… --n=… --do=no --note="<為什麼>"                        不是缺陷 → Notion 建一筆「不是缺陷」
//
// 照建議做時，建議是「測試寫錯／環境問題」的只記在工單、不寫 Notion：那要修測試或環境，下次再發生要再看到。
// 其他都把「對應測試＋失敗特徵」寫進 Notion 那筆，下次同一個失敗程式自己認得（fail_items.classify），不再問人；原因變了才再問。
// 做完重寫工單結果；新失敗都處理過 → 工單完成（跟 analyze_fail.mjs 共用 rewrite）。最後一行印 JSON（辦公室讀）。
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKnown, NOT_BUG } from '../lib/known_failures.mjs';
import { findTest } from '../lib/test_path.mjs';
import { parseLine } from '../lib/trace_digest.mjs';
import { 模組名稱of } from '../lib/modules.mjs';
import { aiKey, classify, loadAI, loadFlowState, loadSuggest, reasonOf, ROOT, saveAI, shortName } from './fail_items.mjs';
import { rewrite } from './analyze_fail.mjs';
import { headers } from './flows.mjs';
import { defaultDeps as retestDeps } from './retest.mjs';

const TITLE = /^([^_]+)_([^_]+)_.+/;

export const defaultDeps = {
  loadState: loadFlowState,
  loadKnown,
  loadAI: (id) => loadAI(id),
  loadSuggest: (id) => loadSuggest(id),
  saveAI: (id, k, rec) => saveAI(id, k, rec),
  tracker: (args) => {
    const r = spawnSync(process.execPath, ['scripts/notion/bug_tracker.mjs', ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 180_000 });
    return { status: r.status ?? 1, out: (r.stdout || '').trim(), err: (r.stderr || r.error?.message || '').trim() };
  },
  bugVerify: (args) => retestDeps.bugVerify(args),
  updateJob: (id, f) => retestDeps.updateJob(id, f),
};

/** 這條失敗的測試檔、模組、頁面：讀測試檔頭「// 流程：…｜代號｜頁面｜模組」（flows.mjs），沒寫的用工單的模組代碼 */
export function whereOf(line, scope = '', heads = headers()) {
  const ex = String(line).match(/^探索即測試\s*(.+?)\s*›\s*(.+)$/); // AI 探索的發現：沒有測試檔，名字就是「模組 › 頁面」
  if (ex) return { file: '', module: ex[1], page: ex[2] };
  const p = parseLine(line);
  const file = p ? findTest(`tests/${p.file.replace(/^tests\//, '')}`) || '' : '';
  const mine = heads.filter((h) => file && h.ref.replace(/:\d+$/, '') === file);
  const h = mine.find((x) => x.ref === `${file}:${p.line}`) || mine.find((x) => x.code && p.title.startsWith(x.code)) || (mine.length === 1 ? mine[0] : null);
  return { file, module: h?.mods[0] || 模組名稱of(scope) || '', page: h?.pages[0] || '' };
}

async function pick(jobId, n, d) {
  const s = await d.loadState(jobId);
  if (!s?.run || !s.items) return { error: '這張工單沒有可決定的失敗（還沒跑完，或是舊版流程跑的，請重跑工單）' };
  const items = classify(s.run, d.loadKnown());
  const x = items[n - 1];
  if (!x) return { error: `沒有第 ${n} 條失敗` };
  return { s, items, x, key: aiKey(x.line, x.sig), where: whereOf(x.line, s.run.scope) };
}

export async function options(jobId, n, d = defaultDeps) {
  const p = await pick(jobId, n, d);
  if (p.error) return p;
  const r = d.tracker(['options', '--bugs']);
  if (r.status) return { error: `讀不到 Notion 缺陷表：${r.err.split('\n')[0]}` };
  const o = JSON.parse(r.out);
  const { module, page } = p.where;
  // 同模組的排前面
  const bugs = [...o.缺陷].sort((a, b) => (b.module === module) - (a.module === module));
  return { title: `${module || '模組'}_${page || '頁面'}_${reasonOf(p.x.sig).replace(/[_：:]+$/, '')}`, types: o.類型, bugs };
}

// AI 的建議 → 人按按鈕那種寫法
const fromAI = (g) => (g.動作 === '建單' ? { do: 'bug', title: g.標題, type: g.類型, detail: `${g.說明 || ''}\n前後端：${g.前後端 || '不確定'}` }
  : g.動作 === '還在' ? { do: 'same', bug: g.缺陷id } : { do: 'skip', note: `${g.動作}，不建單（${g.說明 || ''}）` });

/** 照決定做一條（寫 Notion）。回 { note, bugId? } 或 { error } */
function carryOut({ s, x, where }, ans, jobId, d) {
  const save = [`--test=${x.line}`, ...(x.sig ? [`--sig=${x.sig}`] : [])];
  if (ans.do === 'skip') {
    // 缺陷已修重測：不是那筆缺陷的問題 → 那筆的最後驗證寫「這輪沒測到」
    if (s.rule !== '缺陷已修重測' || !s.extra?.bugId) return { note: ans.note };
    const r = d.bugVerify([`--id=${s.extra.bugId}`, '--result=這輪沒測到', `--trace=${s.run.trace}`]);
    return r.status ? { error: `Notion 沒寫成：${r.line}` } : { note: `${ans.note}；已回寫最後驗證「這輪沒測到」` };
  }
  if (ans.do === 'same') {
    const r = d.bugVerify([`--id=${ans.bug}`, '--result=還在', '--if-open', ...(s.run.trace ? [`--trace=${s.run.trace}`] : []), ...save]);
    if (r.status && r.status !== 4) return { error: `Notion 沒寫成：${r.line}` }; // 4＝那筆已修又壞，已重開
    return { note: `跟已有的缺陷同一個原因，${r.status === 4 ? '那筆已修過、已重開' : '已記到那筆'}（${String(r.line).match(/「[^」]+」/)?.[0] || ans.bug}）` };
  }
  const no = ans.do === 'no';
  const title = no ? `${where.module}_${where.page || '—'}_${shortName(x.line)}：${ans.note}`.replace(/\s+/g, ' ') : ans.title;
  const m = String(title).match(TITLE);
  if (!m) return { error: '標題要是「模組_頁面_問題」' };
  const r = d.tracker(['create', `--status=${no ? NOT_BUG : '已核對'}`, `--title=${title}`, `--module=${m[1]}`, `--page=${m[2]}`,
    ...(no ? [] : [`--type=${ans.type}`]), `--detail=${no ? `人決定不是缺陷：${ans.note}` : ans.detail || reasonOf(x.sig)}\n失敗訊息：${x.sig}`,
    ...(where.file ? [`--retest=${where.file}`] : []), ...(!no && s.run.trace ? [`--trace=${s.run.trace}`] : []), ...save, `--source=工單 ${jobId}（人在辦公室決定）`]);
  if (r.status === 3) return { error: `Notion 已有同標題的缺陷「${title}」：同一件事請按「是缺陷」選併到那筆，不是就改標題` };
  if (r.status) return { error: `Notion 沒寫成：${r.err.split('\n')[0]}` };
  return { note: no ? `不是缺陷（${ans.note}）` : `是缺陷，已開單「${title}」`, bugId: String(r.out).match(/（id ([0-9a-f]{32})）/)?.[1] };
}

/** ans：{ do: 'bug'|'same'|'no'|'ai', title, type, bug, note } → { ok, note, status } 或 { ok:false, error } */
export async function decide(jobId, n, ans, d = defaultDeps) {
  const p = await pick(jobId, n, d);
  if (p.error) return { ok: false, error: p.error };
  const { s, items, x, key } = p;
  let ai = d.loadAI(jobId);
  const done = (note) => ({ ok: true, note, status: rewrite(jobId, s, items, ai, `第 ${n} 條人決定了`, d) });
  if (ai[key]) return done(ai[key].note); // 按兩次、兩個人同時按：不重複建單
  if (x.kind === 'known' || x.kind === 'notbug') return done(`Notion 已經有「${x.bug.title}」`);
  if (x.kind !== 'new') return { ok: false, error: '這條不是新失敗（環境、腳本問題），不用決定' };
  const suggest = d.loadSuggest(jobId);
  const g = suggest[key];
  if (ans.do === 'ai' && !g) return { ok: false, error: '這條沒有 AI 的建議，請自己選' };
  // 記下 AI 建議什麼、人怎麼決定：之後看 AI 準不準（哪一類可以放心照做）
  const keep = (y, rec) => { const k = aiKey(y.line, y.sig); ai = d.saveAI(jobId, k, { ...rec, n: y.n, by: 'user', 決定: ans.do, ...(suggest[k] ? { AI建議: suggest[k].動作 } : {}) }); };
  const act = ans.do === 'ai' ? fromAI(g) : ans;
  const first = carryOut(p, act, jobId, d);
  if (first.error) return { ok: false, error: first.error };
  keep(x, { note: first.note });
  // 照建議做：一樣原因的一起。開了新單的，其他條併到那一筆
  const others = ans.do !== 'ai' ? [] : items.filter((y) => y.kind === 'new' && !ai[aiKey(y.line, y.sig)] && suggest[aiKey(y.line, y.sig)]?.組 === g.組);
  const left = [];
  for (const y of others) {
    const r = act.do === 'bug' && !first.bugId ? { error: '讀不到新單的 id' } : carryOut({ ...p, x: y }, act.do === 'bug' ? { do: 'same', bug: first.bugId } : act, jobId, d);
    if (r.error) left.push(`第 ${y.n} 條：${r.error}`); else keep(y, { note: r.note });
  }
  return done(`${first.note}${others.length > left.length ? `；一樣原因的另外 ${others.length - left.length} 條一起處理了` : ''}${left.length ? `；沒處理到：${left.join('、')}` : ''}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3).trim() || '';
  const jobId = arg('job').replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
  const n = Number(arg('n'));
  const need = { bug: ['title', 'type'], same: ['bug'], no: ['note'], ai: [] }[arg('do')];
  const opts = process.argv.includes('--options');
  let r;
  if (!jobId || !(n >= 1) || (!opts && (!need || need.some((k) => !arg(k))))) r = { ok: false, error: '沒填完：是缺陷要標題和類型（或選要併的那筆），不是缺陷要寫原因' };
  else try { r = opts ? await options(jobId, n) : await decide(jobId, n, { do: arg('do'), title: arg('title'), type: arg('type'), bug: arg('bug'), note: arg('note') }); } catch (e) { r = { ok: false, error: String(e.message).split('\n')[0] }; }
  console.log(JSON.stringify(r));
  process.exitCode = r.error ? 1 : 0;
}
