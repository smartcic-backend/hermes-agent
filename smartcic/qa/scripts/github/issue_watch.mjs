// GitHub 看板追蹤（11-24 使用者）：只讀「自己開的」issue 在看板上的欄位，存到 state/issue_watch.json 給辦公室「Issue 追蹤」顯示。
// 只讀：不寫 Notion、不改 GitHub。看板狀態和關 issue 只在 Issue 重測測完時做（setBoard、closeIssue，12-30 使用者）。
// 快照跟著寫：setBoard、closeIssue、bug_verify（Notion 最後驗證）寫成功就用 patchWatch 改快照裡那幾筆，不等 5 分鐘重讀（12-31 使用者：已關了辦公室還說要關）。
// 只有人直接在 GitHub／Notion 改的才靠每 5 分鐘重讀。
// 12-30 起：看到 Done(Testing) 還沒重測、有重現測試的，就開一張 Issue 重測工單（autoRetest）；測完還壞 → 問題修正、修好 → QC完成。
//
//   node scripts/github/issue_watch.mjs          查一次、寫 state/issue_watch.json（job_closer 常駐時每 5 分鐘叫一次）
//   node scripts/github/issue_watch.mjs --print  只印結果，不寫檔
//
// 對應方式、走到哪一步：issue_link.mjs（只認 Notion「issue 號碼」）。沒連到的 issue 附最像的幾筆缺陷給人選；Notion 寫「已發 issue」卻沒號碼的列在 unsent。
// 只留 GITHUB_ISSUE_REPO 裡、作者＝GITHUB_ISSUE_AUTHOR 的 issue（沒設＝gh 登入帳號）；別人開的、別的 repo 的連結不追。
// 12-29：token 可能是別人的帳號，追誰的 issue 要寫明，不能看 token 是誰。
// 看板：GITHUB_ISSUE_PROJECT（預設「前端專案進度管理」）的 Status 欄。gh 要有 read:project 權限，沒有的話 projectItems 會是空的 → 全部顯示「不在看板」（gh auth refresh -h github.com -s read:project）。
// 判斷修好看看板欄位，不看 issue 有沒有關（11-24 實查：Done 但 issue 還開著、已關但還是 Done(未部屬) 都有）。
// boardSince：看板欄位變成現在這個值的時間（第一次看到＝那一刻）；Issue 重測流程用它判斷「Done 之後重測過沒」。
// 測試用環境變數：NOTION_API_BASE、GH_BIN、BUG_TRACKER_DB、QA_STATE_DIR／QA_STATE_ROOT（state/ 放哪，見 lib/paths.mjs）。
// 結束碼：0 成功（含沒設 repo）；1 gh 或 Notion 讀不到。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOARD, issueNo, similar, stageOf } from './issue_link.mjs';
import { retestPath } from '../lib/known_failures.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';
import { findTest } from '../lib/test_path.mjs';
import { notionDb } from '../lib/notion_dbs.mjs';

loadEnv();
export const DONE = BOARD.testing; // 要我們測的欄（12-30 起 Done(Testing)，以前是 Done）
export { BOARD };
export const ARCHIVED = 'Archived';
export const PROJECT = process.env.GITHUB_ISSUE_PROJECT || '前端專案進度管理';
export const watchFile = () => paths.state('issue_watch.json');
export const retestFile = () => paths.state('issue_retest.json');
export const readJson = (f, dflt) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return dflt; } };
const ISSUE_KEYS = ['state', 'closedAt', 'board', 'boardSince'], BUG_KEYS = ['驗證', '驗證日期'];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
const writeWatch = (f, data) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = `${f}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(data, null, 1), 'utf8'); fs.renameSync(tmp, f); };

/**
 * 寫 GitHub／Notion 成功的地方順手改快照：{ number, issue: { state, closedAt, board, boardSince } } 或 { bugId, bug: { 驗證, 驗證日期 } }。
 * 改到的列重算 stage、記 patchedAt（重讀時用）。快照沒有這筆（還沒讀過）就不動，等下次重讀。不丟錯：快照只是給畫面看的
 */
export function patchWatch({ number, issue = {}, bugId, bug = {} }, { file = watchFile(), now = new Date().toISOString() } = {}) {
  try {
    const data = readJson(file, null);
    if (!data?.items) return 0;
    let n = 0;
    for (const x of data.items) {
      const hit = number ? x.number === Number(number) : bugId && x.bug?.id === bugId;
      if (!hit) continue;
      Object.assign(x, pick(issue, ISSUE_KEYS));
      if (x.bug) Object.assign(x.bug, pick(bug, BUG_KEYS));
      x.stage = stageOf(x, x.bug);
      x.patchedAt = now;
      n++;
    }
    if (n) writeWatch(file, data);
    return n;
  } catch (e) { console.error(`[issue_watch] 快照沒跟著改（等 5 分內重讀）：${e.message}`); return 0; }
}

const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('');

/**
 * 合併成要存的樣子。
 * issues：gh issue list 的結果（只會有自己開的）；bugs：[{ id, url, 標題, 模組, 頁面, 重測方式, 狀態: [], 驗證, 驗證日期, issue: 號碼或 0 }]（整張表）
 * prev：上一次的 issue_watch.json（拿 boardSince）
 */
export function merge({ issues, bugs, prev = {}, me, repo, project = PROJECT, archived = new Set(), now = new Date().toISOString(), fetchedAt = now }) {
  const old = Object.fromEntries((prev.items || []).map((x) => [x.number, x]));
  const byNum = Object.fromEntries(issues.map((i) => [i.number, i]));
  const items = [];
  const row = (i, bug) => {
    const pi = (i.projectItems || []).find((p) => p.title === project);
    // 11-27 使用者：確認過的會在看板上 Archive → 顯示 Archived、不算待重測（gh 的 projectItems 會照樣列出封存的、還帶原欄位）
    const board = !pi ? '不在看板' : archived.has(i.number) ? ARCHIVED : pi.status?.name || '沒有欄位';
    const o = old[i.number];
    let x = { number: i.number, url: i.url, issueTitle: i.title, state: i.state, closedAt: i.closedAt || '', board,
      boardSince: o && o.board === board ? o.boardSince : now, bug };
    // 開始讀 GitHub／Notion 之後才被 patchWatch 改過的：讀到的是改之前的，留快照裡的（不然重讀一次又變回舊的）
    if (o?.patchedAt > fetchedAt) x = { ...x, ...pick(o, ISSUE_KEYS), patchedAt: o.patchedAt, bug: bug && o.bug ? { ...bug, ...pick(o.bug, BUG_KEYS) } : bug };
    return { ...x, stage: stageOf(x, bug), ...(bug ? {} : { like: similar(i.title, free).map(({ id, 標題, score }) => ({ id, 標題, score })) }) };
  };
  const linked = new Set();
  const slim = ({ id, url, 標題, 模組, 頁面, 重測方式, 驗證, 驗證日期 }) => ({ id, url, 標題, 模組, 頁面, 重測方式, 驗證, 驗證日期 });
  const real = bugs.filter((b) => !/^【系統自測/.test(b.標題));
  const free = real.filter((b) => !b.issue);
  for (const b of bugs) {
    const i = byNum[b.issue];
    if (!i) continue; // 沒有號碼、不是自己開的（或不在這個 repo）→ 不追
    linked.add(b.issue);
    // 同一張 issue 可能對到兩筆缺陷（#664、#675）：一筆缺陷一列
    items.push(row(i, slim(b)));
  }
  // 寫「已發 issue」卻沒有號碼：沒真的發、或忘了記
  const unsent = free.filter((b) => b.狀態?.includes('已發 issue')).map(slim);
  // 11-27 使用者：自己開、但 Notion 沒有缺陷連到它的（直接在 GitHub 開、或發的時候改了標題對不上）也要列 → bug＝null，只看看板、不能重測
  for (const i of issues) if (!linked.has(i.number)) items.push(row(i, null));
  items.sort((a, b) => b.number - a.number);
  return { updated: now, me, repo, project, items, unsent };
}

// 這筆要跑哪支測試：「重測方式」裡第一個存在的 tests/… 檔（寫「手動」「探索即測試…」＝沒有重現測試）
export function testOf(bug, root = ROOT) {
  const t = findTest(retestPath(`重測方式：${bug.重測方式 || ''}`), { root }); // 舊路徑照檔名找（lib/test_path.mjs）
  return t && fs.existsSync(path.join(root, t.replace(/:\d+$/, ''))) ? t : '';
}

// 還沒重測的看板 Done(Testing)：沒有重測紀錄、或最後一次重測早於變成 Done(Testing) 的時間、或上次沒真的驗到
// （11-27 P19：環境問題／這輪沒測到／對不到頁名／看不出來＝沒驗出修好沒，以前也記成測過，「重新比對」就永遠跳過它）
export const UNVERIFIED = ['這輪沒測到', '環境問題', '對不到頁名', '看不出來'];
export function pending(watch, retest = {}) {
  // 「要手動看」＝當時沒有重現測試；後來補了（補重現測試工單）就要再挑（12-30 使用者：補好了也不會再測）
  const done = (x, r) => r?.at >= x.boardSince && !UNVERIFIED.includes(r.verdict) && !(r.verdict === '要手動看' && testOf(x.bug));
  return (watch.items || []).filter((x) => x.bug && x.board === DONE && !done(x, retest[x.bug.id]));
}

const GH = process.env.GH_BIN || 'gh';
function gh(args) {
  const r = spawnSync(GH, args, { encoding: 'utf8', timeout: 120000, windowsHide: true });
  if (r.status !== 0) throw new Error(`gh ${args.slice(0, 2).join(' ')} 失敗：${(r.stderr || r.stdout || r.error?.message || '').trim().split('\n')[0]}`);
  return r.stdout;
}

// 看板上被 Archive 的 issue 號碼（gh issue list 的 projectItems 沒有 isArchived，要另外問 GraphQL；一次 50 筆）
function archivedNumbers(repo, numbers, project = PROJECT) {
  const [owner, name] = repo.split('/');
  const out = new Set();
  for (let i = 0; i < numbers.length; i += 50) {
    const part = numbers.slice(i, i + 50);
    const q = `query($o:String!,$n:String!){repository(owner:$o,name:$n){${part.map((x) => `i${x}:issue(number:${x}){projectItems(first:20,includeArchived:true){nodes{isArchived project{title}}}}`).join(' ')}}}`;
    const r = JSON.parse(gh(['api', 'graphql', '-f', `query=${q}`, '-F', `o=${owner}`, '-F', `n=${name}`]) || '{}');
    for (const [k, v] of Object.entries(r.data?.repository || {})) {
      if ((v?.projectItems?.nodes || []).some((p) => p.isArchived && p.project?.title === project)) out.add(Number(k.slice(1)));
    }
  }
  return out;
}

// 一張 issue 的測試結果 → 看板該放哪一欄（同一張對到幾筆缺陷：有一筆還在就是問題修正；都修好才 QC完成；沒真的測到不動）
export function boardFor(verdicts) {
  if (verdicts.includes('還在')) return BOARD.reopen;
  return verdicts.length && verdicts.every((v) => v === '已修好') ? BOARD.fixed : '';
}

const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
/** 把 issue 在看板上的 Status 改成 name（12-30 使用者：測完自己改）。回 '' 成功，失敗回原因 */
export function setBoard(number, name, { repo = process.env.GITHUB_ISSUE_REPO || '', project = PROJECT, run = gh } = {}) {
  try {
    const [owner, n] = repo.split('/');
    const q = 'query($o:String!,$n:String!,$i:Int!){repository(owner:$o,name:$n){issue(number:$i){projectItems(first:20){nodes{id project{id title field(name:"Status"){... on ProjectV2SingleSelectField{id options{id name}}}}}}}}}';
    const r = JSON.parse(run(['api', 'graphql', '-f', `query=${q}`, '-F', `o=${owner}`, '-F', `n=${n}`, '-F', `i=${number}`]) || '{}');
    const it = (r.data?.repository?.issue?.projectItems?.nodes || []).find((x) => x.project?.title === project);
    if (!it) return `#${number} 不在看板「${project}」`;
    const f = it.project.field;
    const opt = (f?.options || []).find((o) => norm(o.name) === norm(name));
    if (!opt) return `看板 Status 沒有「${name}」這欄`;
    const m = 'mutation($p:ID!,$i:ID!,$f:ID!,$v:String!){updateProjectV2ItemFieldValue(input:{projectId:$p,itemId:$i,fieldId:$f,value:{singleSelectOptionId:$v}}){projectV2Item{id}}}';
    run(['api', 'graphql', '-f', `query=${m}`, '-f', `p=${it.project.id}`, '-f', `i=${it.id}`, '-f', `f=${f.id}`, '-f', `v=${opt.id}`]);
    patchWatch({ number, issue: { board: opt.name, boardSince: new Date().toISOString() } });
    return '';
  } catch (e) {
    // 12-31 使用者：結果是給人看的，不貼 gh 的英文原文（原文留在 log）
    console.error(`[看板] #${number} 改「${name}」失敗：${e.message}`);
    // gh 用 GH_TOKEN 時 gh auth refresh 沒用（12-31 使用者）：要去 GitHub 把那把 token 加上 project 權限
    return /scope|permission|not accessible/i.test(e.message) ? (process.env.GH_TOKEN
      ? '這台用的 GitHub token（GH_TOKEN）只能讀看板、不能改：到 GitHub 設定 → Personal access tokens 把它加上 project 權限（classic 勾 project；fine-grained 給 Projects 讀寫），存檔後按「重跑」'
      : '這台 gh 登入的帳號沒有改看板的權限：在這台跑 gh auth refresh -h github.com -s project，再按「重跑」')
      : `GitHub 回錯誤：${String(e.message).split('\n')[0].slice(0, 150)}`;
  }
}

/** 關 issue（12-30 使用者：修好 → QC完成、也要 close）。回 '' 成功，失敗回原因 */
export function closeIssue(number, comment, { repo = process.env.GITHUB_ISSUE_REPO || '', run = gh } = {}) {
  try { run(['issue', 'close', String(number), '--repo', repo, '--comment', comment]); } catch (e) { return e.message; }
  patchWatch({ number, issue: { state: 'CLOSED', closedAt: new Date().toISOString() } });
  return '';
}

async function notionBugs(repo) {
  const base = process.env.NOTION_API_BASE || 'https://api.notion.com';
  const db = await notionDb('BUG_TRACKER_DB');
  const out = [];
  let cursor;
  do {
    const r = await fetch(`${base}/v1/databases/${db}/query`, { method: 'POST',
      headers: { Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_size: 100, start_cursor: cursor }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Notion 回 ${r.status}：${j.message || ''}`);
    for (const p of j.results || []) {
      if (p.archived) continue;
      const P = p.properties || {};
      out.push({ id: p.id.replace(/-/g, ''), url: p.url, 標題: plain(P['名稱']), 模組: P['模組']?.select?.name || '', 頁面: plain(P['頁面']), 重測方式: plain(P['重測方式']),
        狀態: (P['狀態']?.multi_select || []).map((x) => x.name), 驗證: P['最後驗證結果']?.select?.name || '', 驗證日期: P['最後驗證日期']?.date?.start || '', issue: issueNo(P, repo) });
    }
    cursor = j.has_more ? j.next_cursor : undefined;
  } while (cursor);
  return out;
}

/** 追誰開的 issue */
export const authorOf = (env, ask) => (env.GITHUB_ISSUE_AUTHOR || '').trim() || ask();

/** 查一次；回存好的物件。write=false 只回不寫 */
export async function watch({ write = true } = {}) {
  const repo = process.env.GITHUB_ISSUE_REPO || '';
  if (!repo) return { skipped: '.env 沒有 GITHUB_ISSUE_REPO，不追' };
  const fetchedAt = new Date().toISOString();
  const me = authorOf(process.env, () => gh(['api', 'user', '--jq', '.login']).trim());
  const issues = JSON.parse(gh(['issue', 'list', '--repo', repo, '--author', me, '--state', 'all', '--limit', '300', '--json', 'number,title,state,url,closedAt,projectItems']) || '[]');
  const bugs = await notionBugs(repo);
  const archived = archivedNumbers(repo, issues.map((i) => i.number));
  const f = watchFile();
  const data = merge({ issues, bugs, prev: readJson(f, {}), me, repo, archived, fetchedAt });
  if (write) writeWatch(f, data);
  return data;
}

// 驗證修好以看板 Done(Testing) 為準（12-30 使用者）：有 Done(Testing) 還沒重測、而且有重現測試能跑的，就開一張 Issue 重測（已經有一張在排／在跑就不開）。
// 沒有重現測試的不開單：開了也只能寫「要手動看」，交給補重現測試。回一句給 log 看的話（沒事回 ''）
const ISSUE_ALL = /^Issue 重測：看板 Done/; // 新標題「看板 Done(Testing)…」、舊的「看板 Done…」都認
const jobsOf = (status) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'jobs', 'job.mjs'), 'list', `--status=${status}`, '--json'], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000 });
  if (r.status) throw new Error(`讀工單失敗：${(r.stderr || r.stdout || '').trim().split('\n')[0]}`);
  return JSON.parse(r.stdout || '[]');
};
export function autoRetest(data, {
  retest = readJson(retestFile(), {}),
  runnable = (bug) => !!testOf(bug),
  active = () => ['待接單', '處理中'].some((st) => jobsOf(st).some((j) => ISSUE_ALL.test(j.工單 || j.title || ''))),
  open = () => JSON.parse(spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'flow', 'open_job.mjs'), '--type=issue'], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 150000 }).stdout || '{}'),
} = {}) {
  const todo = pending(data, retest).filter((x) => runnable(x.bug));
  if (!todo.length) return '';
  if (active()) return `看板 ${DONE} 有 ${todo.length} 筆待重測，已經有 Issue 重測在排／在跑`;
  const r = open();
  return r.ok ? `看板 ${DONE} 有 ${todo.length} 筆待重測 → 開了 Issue 重測（${r.id || r.title}）` : `看板 ${DONE} 有 ${todo.length} 筆待重測，但 Issue 重測沒開成：${r.error || '不明原因'}`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  (async () => {
    try {
      const d = await watch({ write: !process.argv.includes('--print') });
      if (d.skipped) { console.log(`[issue_watch] ${d.skipped}`); return; }
      if (!process.argv.includes('--print')) { const said = autoRetest(d); if (said) console.log(`[issue_watch] ${said}`); }
      const count = (b) => d.items.filter((x) => x.board === b).length;
      console.log(`[issue_watch] ${d.me} 的 issue 對到 ${d.items.length} 筆缺陷：${DONE} ${count(DONE)}、${BOARD.reopen} ${count(BOARD.reopen)}、${BOARD.fixed} ${count(BOARD.fixed)}、Archived ${count(ARCHIVED)}、不在看板 ${count('不在看板')}；還沒重測的 ${DONE} ${pending(d, readJson(retestFile(), {})).length}`);
      if (process.argv.includes('--print')) for (const x of d.items) console.log(`#${x.number}\t${x.board}\t${x.state}\t${x.bug?.標題 || `（Notion 沒對到）${x.issueTitle}`}`);
    } catch (e) { console.error(`[issue_watch] ${e.message}`); process.exitCode = 1; }
  })();
}
