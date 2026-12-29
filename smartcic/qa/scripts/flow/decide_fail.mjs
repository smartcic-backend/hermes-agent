// 人直接決定一條失敗（12-29 使用者：待決策要有按鈕，按了跟自己在 Notion 上改一樣）。不叫 AI。
//
//   node scripts/flow/decide_fail.mjs --job=<工單 id> --n=<第幾條> --options                         開單要填的：預設標題、類型、可以併的缺陷
//   node scripts/flow/decide_fail.mjs --job=… --n=… --do=bug --title="模組_頁面_問題" --type=<類型>   是缺陷 → Notion 建一筆「已核對」
//   node scripts/flow/decide_fail.mjs --job=… --n=… --do=same --bug=<缺陷 id>                        跟那筆同一個原因 → 記到那筆、最後驗證「還在」
//   node scripts/flow/decide_fail.mjs --job=… --n=… --do=no --note="<為什麼>"                        不是缺陷 → Notion 建一筆「不是缺陷」
//
// 三種都把「對應測試＋失敗特徵」寫進 Notion 那筆，下次同一個失敗程式自己認得（fail_items.classify），不再問人；原因變了才再問。
// 做完重寫工單結果；新失敗都處理過 → 工單完成（跟 analyze_fail.mjs 共用 rewrite）。最後一行印 JSON（辦公室讀）。
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKnown, NOT_BUG } from '../lib/known_failures.mjs';
import { findTest } from '../lib/test_path.mjs';
import { parseLine } from '../lib/trace_digest.mjs';
import { 模組名稱of } from '../lib/modules.mjs';
import { aiKey, classify, loadAI, loadFlowState, reasonOf, ROOT, saveAI, shortName } from './fail_items.mjs';
import { rewrite } from './analyze_fail.mjs';
import { headers } from './flows.mjs';
import { defaultDeps as retestDeps } from './retest.mjs';

const TITLE = /^([^_]+)_([^_]+)_.+/;

export const defaultDeps = {
  loadState: loadFlowState,
  loadKnown,
  loadAI: (id) => loadAI(id),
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

/** ans：{ do: 'bug'|'same'|'no', title, type, bug, note } → { ok, note, status } 或 { ok:false, error } */
export async function decide(jobId, n, ans, d = defaultDeps) {
  const p = await pick(jobId, n, d);
  if (p.error) return { ok: false, error: p.error };
  const { s, items, x, key, where } = p;
  let ai = d.loadAI(jobId);
  let note;
  if (ai[key]) note = ai[key].note; // 按兩次、兩個人同時按：不重複建單
  else if (x.kind === 'known' || x.kind === 'notbug') note = `Notion 已經有「${x.bug.title}」`;
  else if (x.kind !== 'new') return { ok: false, error: '這條不是新失敗（環境、腳本問題），不用決定' };
  else {
    const save = [`--test=${x.line}`, ...(x.sig ? [`--sig=${x.sig}`] : [])];
    if (ans.do === 'same') {
      const r = d.bugVerify([`--id=${ans.bug}`, '--result=還在', '--if-open', ...(s.run.trace ? [`--trace=${s.run.trace}`] : []), ...save]);
      if (r.status && r.status !== 4) return { ok: false, error: `Notion 沒寫成：${r.line}` }; // 4＝那筆已修又壞，已重開
      note = `跟已有的缺陷同一個原因，${r.status === 4 ? '那筆已修過、已重開' : '已記到那筆'}（${String(r.line).match(/「[^」]+」/)?.[0] || ans.bug}）`;
    } else {
      const no = ans.do === 'no';
      const title = no ? `${where.module}_${where.page || '—'}_${shortName(x.line)}：${ans.note}`.replace(/\s+/g, ' ') : ans.title;
      const m = String(title).match(TITLE);
      if (!m) return { ok: false, error: '標題要是「模組_頁面_問題」' };
      const r = d.tracker(['create', `--status=${no ? NOT_BUG : '已核對'}`, `--title=${title}`, `--module=${m[1]}`, `--page=${m[2]}`,
        ...(no ? [] : [`--type=${ans.type}`]), `--detail=${no ? `人決定不是缺陷：${ans.note}` : reasonOf(x.sig)}\n失敗訊息：${x.sig}`,
        ...(where.file ? [`--retest=${where.file}`] : []), ...(!no && s.run.trace ? [`--trace=${s.run.trace}`] : []), ...save, `--source=工單 ${jobId}（人在辦公室決定）`]);
      if (r.status === 3) return { ok: false, error: `Notion 已有同標題的缺陷「${title}」：同一件事請選「併到」那筆，不是就改標題` };
      if (r.status) return { ok: false, error: `Notion 沒寫成：${r.err.split('\n')[0]}` };
      note = no ? `不是缺陷（${ans.note}）` : `是缺陷，已開單「${title}」`;
    }
    ai = d.saveAI(jobId, key, { note, n, by: 'user' });
  }
  return { ok: true, note, status: rewrite(jobId, s, items, ai, `第 ${n} 條人決定了`, d) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3).trim() || '';
  const jobId = arg('job').replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
  const n = Number(arg('n'));
  const need = { bug: ['title', 'type'], same: ['bug'], no: ['note'] }[arg('do')];
  const opts = process.argv.includes('--options');
  let r;
  if (!jobId || !(n >= 1) || (!opts && (!need || need.some((k) => !arg(k))))) r = { ok: false, error: '沒填完：是缺陷要標題和類型（或選要併的那筆），不是缺陷要寫原因' };
  else try { r = opts ? await options(jobId, n) : await decide(jobId, n, { do: arg('do'), title: arg('title'), type: arg('type'), bug: arg('bug'), note: arg('note') }); } catch (e) { r = { ok: false, error: String(e.message).split('\n')[0] }; }
  console.log(JSON.stringify(r));
  process.exitCode = r.error ? 1 : 0;
}
