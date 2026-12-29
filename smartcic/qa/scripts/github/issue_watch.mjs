// GitHub 看板追蹤（11-24 使用者）：只讀「自己開的」issue 在看板上的欄位，存到 state/issue_watch.json 給辦公室「Issue 追蹤」顯示。
// 只讀：不寫 Notion、不改 GitHub（狀態由人改；使用者 11-24「給我連結、狀態還是我人工動」）。
//
//   node scripts/github/issue_watch.mjs          查一次、寫 state/issue_watch.json（job_closer 常駐時每 5 分鐘叫一次）
//   node scripts/github/issue_watch.mjs --print  只印結果，不寫檔
//
// 對應方式：Notion Bug Tracker「下一步」裡的 issue 連結（bug_issue.mjs 發的、或 11-24 手動補的「issue：<url>」）。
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
import { retestPath } from '../lib/known_failures.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';
import { findTest } from '../lib/test_path.mjs';

loadEnv();
export const DONE = 'Done';
export const ARCHIVED = 'Archived';
export const PROJECT = process.env.GITHUB_ISSUE_PROJECT || '前端專案進度管理';
export const watchFile = () => paths.state('issue_watch.json');
export const retestFile = () => paths.state('issue_retest.json');
export const readJson = (f, dflt) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return dflt; } };

const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('');
// 「下一步」裡的 issue 連結（可能不只一個；只取這個 repo 的）
export function issueNumbers(text, repo) {
  const re = new RegExp(`https://github\\.com/${repo.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/issues/(\\d+)`, 'gi');
  return [...new Set([...String(text || '').matchAll(re)].map((m) => Number(m[1])))];
}

/**
 * 合併成要存的樣子。
 * issues：gh issue list 的結果（只會有自己開的）；bugs：[{ id, url, 標題, 模組, 頁面, 重測方式, issues: [號碼] }]
 * prev：上一次的 issue_watch.json（拿 boardSince）
 */
export function merge({ issues, bugs, prev = {}, me, repo, project = PROJECT, archived = new Set(), now = new Date().toISOString() }) {
  const old = Object.fromEntries((prev.items || []).map((x) => [x.number, x]));
  const byNum = Object.fromEntries(issues.map((i) => [i.number, i]));
  const items = [];
  const row = (i, bug) => {
    const pi = (i.projectItems || []).find((p) => p.title === project);
    // 11-27 使用者：確認過的會在看板上 Archive → 顯示 Archived、不算待重測（gh 的 projectItems 會照樣列出封存的、還帶原欄位）
    const board = !pi ? '不在看板' : archived.has(i.number) ? ARCHIVED : pi.status?.name || '沒有欄位';
    const o = old[i.number];
    return { number: i.number, url: i.url, issueTitle: i.title, state: i.state, board,
      boardSince: o && o.board === board ? o.boardSince : now, bug };
  };
  const linked = new Set();
  for (const b of bugs) {
    for (const n of b.issues) {
      const i = byNum[n];
      if (!i) continue; // 不是自己開的（或不在這個 repo）→ 不追
      linked.add(n);
      // 同一張 issue 可能對到兩筆缺陷（#664、#675）：一筆缺陷一列
      items.push(row(i, { id: b.id, url: b.url, 標題: b.標題, 模組: b.模組, 頁面: b.頁面, 重測方式: b.重測方式 }));
    }
  }
  // 11-27 使用者：自己開、但 Notion 沒有缺陷連到它的（直接在 GitHub 開、或發的時候改了標題對不上）也要列 → bug＝null，只看看板、不能重測
  for (const i of issues) if (!linked.has(i.number)) items.push(row(i, null));
  items.sort((a, b) => b.number - a.number);
  return { updated: now, me, repo, project, items };
}

// 這筆要跑哪支測試：「重測方式」裡第一個存在的 tests/… 檔（寫「手動」「探索即測試…」＝沒有重現測試）
export function testOf(bug, root = ROOT) {
  const t = findTest(retestPath(`重測方式：${bug.重測方式 || ''}`), { root }); // 舊路徑照檔名找（lib/test_path.mjs）
  return t && fs.existsSync(path.join(root, t.replace(/:\d+$/, ''))) ? t : '';
}

// 還沒重測的看板 Done：沒有重測紀錄、或最後一次重測早於變成 Done 的時間、或上次沒真的驗到
// （11-27 P19：環境問題／這輪沒測到／對不到頁名／看不出來＝沒驗出修好沒，以前也記成測過，「重新比對」就永遠跳過它）
export const UNVERIFIED = ['這輪沒測到', '環境問題', '對不到頁名', '看不出來'];
export function pending(watch, retest = {}) {
  const done = (r, since) => r?.at >= since && !UNVERIFIED.includes(r.verdict);
  return (watch.items || []).filter((x) => x.bug && x.board === DONE && !done(retest[x.bug.id], x.boardSince));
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

async function notionBugs(repo) {
  const base = process.env.NOTION_API_BASE || 'https://api.notion.com';
  const db = process.env.BUG_TRACKER_DB || '8c182143cbf3499f89961c2d1842d785';
  const out = [];
  let cursor;
  do {
    const r = await fetch(`${base}/v1/databases/${db}/query`, { method: 'POST',
      headers: { Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      body: JSON.stringify({ filter: { property: '下一步', rich_text: { contains: '/issues/' } }, page_size: 100, start_cursor: cursor }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Notion 回 ${r.status}：${j.message || ''}`);
    for (const p of j.results || []) {
      if (p.archived) continue;
      const P = p.properties || {};
      const issues = issueNumbers(plain(P['下一步']), repo);
      if (issues.length) out.push({ id: p.id.replace(/-/g, ''), url: p.url, 標題: plain(P['名稱']), 模組: P['模組']?.select?.name || '', 頁面: plain(P['頁面']), 重測方式: plain(P['重測方式']), issues });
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
  const me = authorOf(process.env, () => gh(['api', 'user', '--jq', '.login']).trim());
  const issues = JSON.parse(gh(['issue', 'list', '--repo', repo, '--author', me, '--state', 'all', '--limit', '300', '--json', 'number,title,state,url,projectItems']) || '[]');
  const bugs = await notionBugs(repo);
  const archived = archivedNumbers(repo, issues.map((i) => i.number));
  const f = watchFile();
  const data = merge({ issues, bugs, prev: readJson(f, {}), me, repo, archived });
  if (write) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(data, null, 1), 'utf8'); }
  return data;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  (async () => {
    try {
      const d = await watch({ write: !process.argv.includes('--print') });
      if (d.skipped) { console.log(`[issue_watch] ${d.skipped}`); return; }
      const count = (b) => d.items.filter((x) => x.board === b).length;
      console.log(`[issue_watch] ${d.me} 的 issue 對到 ${d.items.length} 筆缺陷：Done ${count(DONE)}、Done(未部屬) ${count('Done(未部屬)')}、Archived ${count(ARCHIVED)}、不在看板 ${count('不在看板')}；還沒重測的 Done ${pending(d, readJson(retestFile(), {})).length}`);
      if (process.argv.includes('--print')) for (const x of d.items) console.log(`#${x.number}\t${x.board}\t${x.state}\t${x.bug?.標題 || `（Notion 沒對到）${x.issueTitle}`}`);
    } catch (e) { console.error(`[issue_watch] ${e.message}`); process.exitCode = 1; }
  })();
}
