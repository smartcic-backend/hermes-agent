// 辦公室「要你處理」的後端 CLI（11-13 使用者：在辦公室直接處理，不用跳 Notion）。外掛 plugin_api.py 呼叫，每次輸出一行 JSON。
//
//   node scripts/jobs/todo_actions.mjs list
//   node scripts/jobs/todo_actions.mjs answer --id=QC-3 --choice="<選項>" [--note="…"]
//   node scripts/jobs/todo_actions.mjs check-bug --id=<缺陷頁 id 或網址> --to=<核對結果> [--side=前端|後端（--to=已核對 時必填）]
//   node scripts/jobs/todo_actions.mjs job --id=<工單 id 或網址> --do=retry|chief|drop
//   node scripts/jobs/todo_actions.mjs bug --id=<缺陷頁 id 或網址>        單筆全文（核對結果、內文、圖、trace、對應測試、最後驗證、issue 連結）
// list 另回 tracked＝狀態「待發 issue」（最多 100 筆，最近改的在前）＋自己開的 issue 對到的缺陷（state/issue_watch.json：看板欄位、Issue 重測結果 state/issue_retest.json）、
//   needRetest＝看板 Done 還沒重測的筆數、watchAt＝看板上次讀的時間
//
// list：questions＝問使用者、等回覆的問題卡；bugs＝Bug Tracker 狀態含「待核對」；jobs＝工單「等人決定」。
// answer：包 question_card.mjs answer（人回答＝狀態改已回答，notion_watch 會交給提出角色）。
// check-bug：只能從「待核對」改成 CHECK_TO 其中一個（拿掉待核對、加上新的，其他標籤保留——跟 bug_verify 重開時的處理一樣）。
//   改「已核對」＝確認是缺陷，要 --side=前端|後端（寫進「前後端」欄）：notion_watch 補重現測試；
//   前端一起加「待發 issue」→ 待處理出現 issue 草稿卡，人去 GitHub 按 Submit 才發；後端加「待送後端」→ 人按「送給後端」才送共用表（backend_send.mjs）。
// job：retry＝固定流程的從頭重跑（scripts/flow/start.mjs --fresh），其他改回「待接單」讓 notion_watch 重派；
//   chief＝（舊，總管停用）同非固定流程的 retry；drop＝改「退回」、結果補「人決定不做」。
// 問題卡、工單的讀寫沿用 question_card.mjs、job.mjs（子程序，NOTION_API_BASE／QUESTION_CARD_DB／JOB_DB 一起帶過去）。
// 需要 .env 的 NOTION_TOKEN。BUG_TRACKER_DB 換缺陷表、NOTION_API_BASE 換 API 位址（測試用）。
// 結束碼：0 成功；2 參數不對；3 找不到；4 狀態不允許（例：不是待核對）；1 其他錯誤（含 Notion、子程序失敗）。
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pending, readJson, retestFile, testOf, watchFile } from '../github/issue_watch.mjs';
import { issueNo, issueUrl, stageOf } from '../github/issue_link.mjs';
import { draftIssue } from '../github/bug_issue.mjs';
import { ROOT } from '../lib/paths.mjs';
import { confirmedFor, SIDES, TO_BACKEND, NOT_BUG, IMPROVE } from '../lib/known_failures.mjs';
import { pendingDecisions } from './pending_decisions.mjs';
import { loadEnv } from '../lib/env.mjs';
import { notionDb, notionDbInfo } from '../lib/notion_dbs.mjs';

loadEnv();
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const BUG_DB = () => notionDb('BUG_TRACKER_DB');
// 核對結果可以改成的狀態（Bug Tracker「狀態」多選欄，11-13 查 schema）。分類標籤（匯入匯出、擋api…）和腳本才會設的（已問開發、已發 issue、已修）不在這裡
// 12-30 使用者：確認只有一套——是缺陷（前端／後端）、待優化、不是缺陷。待問開發／待問前端／待倒資料重測／結案拿掉：
// 是缺陷就直接走發 issue／送後端，修好由驗證流程結案，不用人在這裡選
export const CHECK_TO = ['已核對', IMPROVE, NOT_BUG];
const FROM = '待核對';

const [cmd, ...rest] = process.argv.slice(2);
const arg = (k) => rest.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
class Fail extends Error { constructor(msg, code = 1) { super(msg); this.code = code; } }
const pageId = (s) => {
  const hex = String(s || '').replace(/-/g, '').match(/[0-9a-f]{32}(?=[^0-9a-f]*$)/i);
  if (!hex) throw new Fail('--id 要是 Notion 頁面 id 或網址', 2);
  return hex[0];
};
const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('');
const tags = (p) => (p?.multi_select || []).map((x) => x.name);

async function api(method, url, body) {
  if (!process.env.NOTION_TOKEN) throw new Fail('.env 沒有 NOTION_TOKEN');
  const r = await fetch(`${BASE}${url}`, { method, headers: { Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 404) throw new Fail(`Notion 找不到 ${url}`, 3);
  if (!r.ok) throw new Fail(`Notion ${method} ${url} 回 ${r.status}：${j.message || ''}`);
  return j;
}

// 跑專案裡的另一支腳本；回 stdout（失敗丟 Fail，結束碼照搬：2 參數、3 找不到）
function run(script, args) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000, env: process.env });
  if (r.status !== 0) {
    const msg = (r.stderr || r.stdout || r.error?.message || '').trim().split('\n').slice(-2).join(' ');
    // job.mjs 遇到 Notion 404 只丟一般錯誤（結束碼 1），從訊息認出來當「找不到」
    const code = [2, 3].includes(r.status) ? r.status : / 回 404/.test(msg) ? 3 : 1;
    throw new Fail(`${path.basename(script)} ${args[0]} 失敗：${msg}`, code);
  }
  return r.stdout || '';
}
const job = (id) => JSON.parse(run('jobs/job.mjs', ['show', `--id=${id}`, '--json']));
const isFlow = (j) => /固定流程/.test(j.進度 || '');

async function list() {
  const questions = JSON.parse(run('jobs/question_card.mjs', ['list', '--status=等回覆', '--who=使用者', '--json']) || '[]')
    .map((c) => ({ id: c.id, url: c.url, 模組: c.module || '', 頁面: c.page || '', 問題: c.question || '', 選項: c.options || [], why: c.why || '', fallback: c.fallback || '' }));
  const bugs = [];
  let cursor;
  do {
    const r = await api('POST', `/v1/databases/${await BUG_DB()}/query`, { filter: { property: '狀態', multi_select: { contains: FROM } }, page_size: 100, start_cursor: cursor });
    for (const p of r.results || []) {
      if (p.archived) continue;
      const P = p.properties || {};
      bugs.push({ id: p.id.replace(/-/g, ''), url: p.url, 標題: plain(P['名稱']), 模組: P['模組']?.select?.name || '', 頁面: plain(P['頁面']), 類型: tags(P['類型']), 說明: plain(P['核對結果']).slice(0, 200) });
    }
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  // 同標題只算最新那張（pending_decisions.mjs，工單頁也用同一套）
  const jobs = pendingDecisions(JSON.parse(run('jobs/job.mjs', ['list', '--status=all', '--json']) || '[]'))
    .map((j) => ({ id: j.id, url: j.url, 標題: j.工單, 結果: String(j.結果 || '').split('\n')[0], 固定流程: isFlow(j) }));
  // 追蹤中：按了「待發 issue」之後卡片不要直接消失——等腳本發（待發 issue）→ 已發 issue＋連結（11-13 使用者）
  // 11-24 使用者：已發的只列「自己開的 issue」（issue_watch.mjs 存的 state/issue_watch.json），帶看板欄位、Issue 重測結果；別人開的不列（11-27：自己開、Notion 沒連到的也列，noBug）
  const t = await api('POST', `/v1/databases/${await BUG_DB()}/query`, {
    filter: { property: '狀態', multi_select: { contains: ISSUE_STATES[0] } },
    sorts: [{ timestamp: 'last_edited_time', direction: 'descending' }], page_size: 100, // 12-30：待發是要人處理的，待處理頁要數得到全部
  });
  const waiting = (t.results || []).filter((p) => !p.archived).map((p) => {
    const P = p.properties || {};
    return { id: p.id.replace(/-/g, ''), url: p.url, 標題: plain(P['名稱']), 模組: P['模組']?.select?.name || '', 頁面: plain(P['頁面']), 狀態: ISSUE_STATES[0], issue: issueOf(P), 更新: p.last_edited_time };
  });
  const w = readJson(watchFile(), { items: [] });
  const retest = readJson(retestFile(), {});
  const todoIds = new Set(pending(w, retest).map((x) => x.bug.id));
  // stage 讀的時候算，不信快照存的（舊快照沒有、或算法改過）
  const watched = (w.items || []).map((x) => {
    const base = { 狀態: ISSUE_STATES[1], issue: x.url, number: x.number, board: x.board, issueState: x.state, boardSince: x.boardSince, stage: stageOf(x, x.bug), like: x.like || [] };
    // 11-27：Notion 沒有缺陷連到的 issue（bug＝null）→ 用 issue 標題、noBug 標記（畫面不給 Trace／重測）
    if (!x.bug) return { ...base, id: `gh-${x.number}`, 標題: x.issueTitle || `#${x.number}`, 模組: '', 頁面: '', noBug: true, retest: null, needRetest: false, canRetest: false };
    return { ...base, id: x.bug.id, url: x.bug.url, 標題: x.bug.標題, 模組: x.bug.模組, 頁面: x.bug.頁面,
      retest: retest[x.bug.id] || null, needRetest: todoIds.has(x.bug.id), canRetest: Boolean(testOf(x.bug)) };
  });
  const tracked = [...waiting.filter((x) => !watched.some((y) => y.id === x.id)), ...watched];
  // 待送後端（12-30）：後端缺陷，人看過草稿按「送給後端」才送共用表
  const b = await api('POST', `/v1/databases/${await BUG_DB()}/query`, { filter: { property: '狀態', multi_select: { contains: TO_BACKEND } }, sorts: [{ timestamp: 'last_edited_time', direction: 'descending' }], page_size: 100 });
  const toBackend = (b.results || []).filter((p) => !p.archived).map((p) => { const P = p.properties || {}; return { id: p.id.replace(/-/g, ''), url: p.url, 標題: plain(P['名稱']), 模組: P['模組']?.select?.name || '', 頁面: plain(P['頁面']) }; });
  // 共用表找不到就只給看草稿、不能送（ui 會講原因）
  const shared = await notionDbInfo('BACKEND_BUG_DB').then(() => '', (e) => e.message);
  const bugDbUrl = (await notionDbInfo('BUG_TRACKER_DB')).url;
  return { questions, bugs, jobs, checkTo: CHECK_TO, tracked, toBackend, sharedDb: !shared, sharedDbError: shared, bugDbUrl, unsent: w.unsent || [], watchAt: w.updated || '', watchMe: w.me || '', needRetest: todoIds.size };
}
const ISSUE_STATES = ['待發 issue', '已發 issue'];
const issueOf = (P) => { const repo = process.env.GITHUB_ISSUE_REPO || ''; return issueUrl(issueNo(P, repo), repo); };

// bug：單筆缺陷的全文（辦公室卡片展開看，不用開 Notion）。欄位全帶、內文最多 100 塊、圖最多 6 張（Notion 圖片網址是暫時的，約 1 小時）
async function bug() {
  const id = pageId(arg('id'));
  const p = await api('GET', `/v1/pages/${id}`);
  const P = p.properties || {};
  const lines = [];
  const images = [];
  const r = await api('GET', `/v1/blocks/${id}/children?page_size=100`);
  for (const b of r.results || []) {
    const v = b[b.type] || {};
    if (b.type === 'image') { const u = v.type === 'external' ? v.external?.url : v.file?.url; if (u && images.length < 6) images.push(u); continue; }
    const text = (v.rich_text || []).map((x) => x.plain_text ?? x.text?.content ?? '').join('');
    if (text) lines.push(/heading/.test(b.type) ? `【${text}】` : b.type.includes('list_item') ? `・${text}` : text);
  }
  const date = (x) => x?.date?.start || '';
  // 待發 issue：附 GitHub 草稿（標題、內文、預填新 issue 網址、Notion 截圖），辦公室「去 GitHub 發」用（11-25 使用者）
  let 草稿 = null;
  if (tags(P['狀態']).includes(ISSUE_STATES[0])) {
    try { 草稿 = await draftIssue(id); } catch (e) { 草稿 = { error: String(e.message || e).split('\n')[0] }; }
  }
  return {
    id, url: p.url, 標題: plain(P['名稱']), 模組: P['模組']?.select?.name || '', 頁面: plain(P['頁面']), 類型: tags(P['類型']), 狀態: tags(P['狀態']),
    優先: P['優先']?.select?.name || '', 發現日期: date(P['發現日期']), 提出角色: P['提出角色']?.select?.name || '', 來源: plain(P['來源']),
    核對結果: plain(P['核對結果']), 對應測試: plain(P['對應測試']), 重測方式: plain(P['重測方式']), trace: plain(P['trace 資料夾']),
    最後驗證: P['最後驗證結果']?.select?.name || '', 最後驗證日期: date(P['最後驗證日期']), 下一步: plain(P['下一步']), issue: issueOf(P),
    內文: lines.join('\n').slice(0, 6000), 圖片: images, 草稿,
  };
}

async function answer() {
  const id = arg('id');
  const choice = arg('choice');
  if (!/^QC-\d+$/.test(id || '')) throw new Fail('--id 要是 QC-<編號>', 2);
  if (!choice) throw new Fail('--choice 要填（問題卡的選項，或自己打的答案）', 2);
  const card = JSON.parse(run('jobs/question_card.mjs', ['answer', `--id=${id}`, `--choice=${choice}`, ...(arg('note') ? [`--note=${arg('note')}`] : []), '--json']) || '{}');
  // 寫測試工單開的卡（查重鍵「寫測試:<工單 id>」）：答完直接從頭重跑那張單，人不用再回工單按「重跑」（11-24 使用者）
  const jid = (String(card.key || '').match(/^寫測試:(\S+)$/) || [])[1];
  let rerun = '';
  if (jid) {
    try {
      const j = job(jid);
      if (j.狀態 === '等人決定' && isFlow(j)) { run(path.join('flow', 'start.mjs'), [`--job=${jid}`, '--fresh']); rerun = jid; }
    } catch { /* 重跑失敗不影響答案已存；人還能自己按重跑 */ }
  }
  // 比對文件草稿的卡（查重鍵 doc-draft-<工單 id>）：答完直接照答案發佈／收尾（scripts/flow/doc_publish.mjs，11-24 使用者）
  const did = (String(card.key || '').match(/doc-draft-(\S+)/) || [])[1];
  let publish = '';
  if (did) {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'flow', 'doc_publish.mjs'), `--job=${did}`, `--choice=${choice}`, ...(arg('note') ? [`--note=${arg('note')}`] : [])], { cwd: ROOT, encoding: 'utf8', timeout: 6 * 60e3 });
    publish = `${r.stdout || ''}${r.stderr || ''}`.trim() || `發佈腳本結束碼 ${r.status}`;
  }
  // 頁面物件對不上的卡（查重鍵「頁面物件不符:…」，12-15）：背景修頁面物件／開缺陷、修好重跑那張單
  //   （頁面上方要重新實測一頁，會超過辦公室回答的逾時，所以不等；結果看工單）
  let pom = '';
  if (String(card.key || '').startsWith('頁面物件不符:')) {
    const dir = path.join(ROOT, 'state', 'pom-mismatch');
    fs.mkdirSync(dir, { recursive: true });
    const fd = fs.openSync(path.join(dir, `${id}.log`), 'a');
    spawn(process.execPath, [path.join(ROOT, 'scripts', 'pom-gen', 'pom_mismatch.mjs'), 'answer', `--key=${card.key}`, `--choice=${choice}`], { cwd: ROOT, windowsHide: true, detached: true, stdio: ['ignore', fd, fd] }).unref();
    pom = /^\s*改版/.test(choice) ? '修頁面物件中，修好自動重跑工單（看「進行中」）' : /^\s*缺陷/.test(choice) ? '開缺陷單中，頁面物件不動' : '';
  }
  // .89 選單沒有這頁的卡（查重鍵「選單沒有:<網址>」，12-16）：寫進這頁 metadata 的選單狀態
  if (String(card.key || '').startsWith('選單沒有:')) spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'explore', 'nav_answer.mjs'), `--key=${card.key}`, `--choice=${choice}`], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  return { id, choice, note: arg('note') || '', rerun, publish, pom };
}

async function checkBug() {
  const id = pageId(arg('id'));
  const to = arg('to');
  if (!CHECK_TO.includes(to)) throw new Fail(`--to 只能是：${CHECK_TO.join('、')}`, 2);
  const side = arg('side') || '';
  if (side && !SIDES.includes(side)) throw new Fail(`--side 只能是：${SIDES.join('、')}`, 2);
  if (to === '已核對' && !side) throw new Fail('確認是缺陷要選前端還是後端（--side）', 2);
  // schema 也要有這個選項（有人在 Notion 改了選項名稱時，不要寫出一個新標籤）
  const db = await api('GET', `/v1/databases/${await BUG_DB()}`);
  const opts = (db.properties?.['狀態']?.multi_select?.options || []).map((o) => o.name);
  if (!opts.includes(to)) throw new Fail(`Bug Tracker「狀態」沒有「${to}」這個選項（現有：${opts.join('、')}）`, 4);
  const page = await api('GET', `/v1/pages/${id}`);
  const st = tags(page.properties?.['狀態']);
  if (!st.includes(FROM)) throw new Fail(`這筆不是「${FROM}」（現在：${st.join('、') || '空'}），不能用核對改狀態`, 4);
  const next = st.filter((x) => x !== FROM);
  for (const x of to === '已核對' ? confirmedFor(side) : [to]) if (!next.includes(x)) next.push(x);
  await api('PATCH', `/v1/pages/${id}`, { properties: { 狀態: { multi_select: next.map((name) => ({ name })) }, ...(side ? { 前後端: { select: { name: side } } } : {}) } });
  return { id, from: st, to: next, title: plain(page.properties?.['名稱']) };
}

async function jobAction() {
  const id = pageId(arg('id'));
  const what = arg('do');
  if (!['retry', 'chief', 'drop'].includes(what)) throw new Fail('--do 只能是 retry、chief、drop', 2);
  const j = job(id);
  if (j.狀態 !== '等人決定') throw new Fail(`這張工單是「${j.狀態}」，不是「等人決定」`, 4);
  if (what === 'retry' && isFlow(j)) {
    run(path.join('flow', 'start.mjs'), [`--job=${id}`, '--fresh']);
    return { id, do: what, how: '固定流程從頭重跑' };
  }
  // chief：辦公室 11-26 起不再顯示（總管 D45 停用），留著相容舊呼叫，行為跟非固定流程的 retry 一樣
  if (what === 'retry' || what === 'chief') {
    const progress = '人要求重做，等重新派工';
    run('jobs/job.mjs', ['update', `--id=${id}`, '--status=待接單', `--progress=${progress}`]);
    return { id, do: what, how: `改回待接單（${progress}）` };
  }
  const result = [j.結果, '人決定不做'].filter(Boolean).join('\n');
  run('jobs/job.mjs', ['update', `--id=${id}`, '--status=退回', `--result=${result}`]);
  return { id, do: what, how: '改成退回' };
}

const CMDS = { list, bug, answer, 'check-bug': checkBug, job: jobAction };
// 不用 process.exit：fetch 剛用完就強制結束，Windows 上 Node 可能崩成 127（job.mjs 同一個坑）
(async () => {
  try {
    if (!CMDS[cmd]) throw new Fail(`用法：node scripts/jobs/todo_actions.mjs list | answer --id=QC-n --choice=… | check-bug --id=… --to=${CHECK_TO.join('|')} | job --id=… --do=retry|chief|drop`, 2);
    console.log(JSON.stringify({ ok: true, ...(await CMDS[cmd]()) }));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: e.message }));
    process.exitCode = e instanceof Fail ? e.code : 1;
  }
})();
