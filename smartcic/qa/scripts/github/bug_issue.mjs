// 發 GitHub issue 一定是人按 Submit（12-30 使用者）：程式只準備草稿、把 issue 接回 Notion，自己不開 issue。
//   1. 人在辦公室「待處理」按「是缺陷」→ Notion 狀態「待發 issue」（todo_actions）。
//   2. 待處理的草稿卡：draftIssue 備好標題、內文，截圖先用瀏覽器傳到 GitHub（user-attachments 網址不會過期）→ 「去 GitHub 發」開新 issue 頁、內容帶進去 → 人看過按 Submit。
//   3. 這支（job_closer 每 5 分鐘叫一次）：比對 GitHub 同標題（去空白標點）找到人發的那張 → Notion 改「已發 issue」＋寫「issue 號碼」。
//   repo 用 .env 的 GITHUB_ISSUE_REPO，沒設就不動作。不指派人（Notion 沒有指派欄位，不猜）。
//
//   node.exe scripts/github/bug_issue.mjs            # 把人發好的接回 Notion
//   node.exe scripts/github/bug_issue.mjs --dry-run  # 只列出會接回哪些，不改 Notion
//   node.exe scripts/github/bug_issue.mjs --login    # 第一次（或登入過期）：開有畫面的瀏覽器，人登入 GitHub 後把視窗關掉（草稿傳截圖要用）
//
// 標題、內文格式見 issueTitle／issueBody（使用者 11-12 指定）。草稿另附提醒：GitHub 上還開著、標題含同一頁名的 issue＝可能重複；沒截圖（11-27）。
// Notion 原圖下載到 state/bug_issue_tmp/（不馬賽克）。瀏覽器登入狀態存在 state/github-profile/（.gitignore 擋 /state/，不上傳）。
// 號碼寫進 Notion「issue 號碼」（12-29；以前寫在「下一步」，讀得懂，見 issue_link.mjs）。
// 測試用環境變數：NOTION_API_BASE（假 Notion）、GH_BIN（假 gh）、BUG_TRACKER_DB、GITHUB_WEB_BASE（假 GitHub 網頁）、GITHUB_PROFILE_DIR。
// 結束碼：0 成功（含沒設 repo、沒東西要接）；1 GitHub 讀不到或 Notion 讀寫失敗。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT as REPO_DIR, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';
import { issueNo, issueProp, issueUrl } from './issue_link.mjs';
import { PROJECT } from './issue_watch.mjs';
import { notionDb } from '../lib/notion_dbs.mjs';
import { bugTraceFiles } from '../lib/trace_store.mjs';

loadEnv();
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const DB = () => notionDb('BUG_TRACKER_DB');
const GH = process.env.GH_BIN || 'gh';
const GH_REPO = process.env.GITHUB_ISSUE_REPO || '';
const WEB = (process.env.GITHUB_WEB_BASE || 'https://github.com').replace(/\/$/, '');
const PROFILE = process.env.GITHUB_PROFILE_DIR || paths.state('github-profile');
const TMP_IMG = paths.state('bug_issue_tmp');
const TODO = '待發 issue';
const DONE = '已發 issue';
const SPAWN = { encoding: 'utf8', timeout: 120000, windowsHide: true };

const H = () => ({ Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' });
async function api(method, url, body) {
  const r = await fetch(`${BASE}${url}`, { method, headers: H(), body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Notion ${method} ${url} 回 ${r.status}：${j.message || ''}`);
  return j;
}
const plain = (v) => {
  if (!v) return '';
  if (v.type === 'title') return v.title.map((t) => t.plain_text).join('');
  if (v.type === 'rich_text') return v.rich_text.map((t) => t.plain_text).join('');
  if (v.type === 'select') return v.select?.name || '';
  if (v.type === 'multi_select') return v.multi_select.map((x) => x.name).join('、');
  if (v.type === 'url') return v.url || '';
  return '';
};
const statusOf = (p) => (p.properties?.['狀態']?.multi_select || []).map((x) => x.name);

// 頁面內文：文字段落＋圖片網址（只拿來下載，不寫進 issue：Notion 簽名網址會過期）
export async function bodyOf(pageId) {
  const lines = [];
  const images = [];
  let cursor;
  do {
    const r = await api('GET', `/v1/blocks/${pageId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
    for (const b of r.results || []) {
      const v = b[b.type] || {};
      if (b.type === 'image') images.push(v.type === 'external' ? v.external?.url : v.file?.url);
      else if (Array.isArray(v.rich_text)) {
        const t = v.rich_text.map((x) => x.plain_text).join('');
        if (t.trim()) lines.push(/^heading/.test(b.type) ? `### ${t}` : /list_item/.test(b.type) ? `- ${t}` : t);
      }
    }
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return { text: lines.join('\n'), images: images.filter(Boolean) };
}

// 標題：使用者格式（11-12）「fix:  bug 修正- 模組 › 頁面：問題」；類型含優化／畫面（UI 版面）→「refactor: UI版面重構- …」。fix: 後兩個空格照抄使用者
export function issueTitle(page) {
  const P = page.properties || {};
  const title = plain(P['名稱']);
  const parts = title.split('_');
  const problem = (parts.length >= 3 ? parts.slice(2).join('_') : title).trim();
  const where = [plain(P['模組']), plain(P['頁面'])].filter(Boolean).join(' › ') || parts.slice(0, 2).join(' › ');
  const types = (P['類型']?.multi_select || []).map((x) => x.name);
  return types.some((t) => /優化|畫面/.test(t)) ? `refactor: UI版面重構- ${where}：${problem}` : `fix:  bug 修正- ${where}：${problem}`;
}

// 兩個 issue 標題算不算同一張：去掉空白、引號、標點、› / 這類分隔再比（人發的時候常改這些）
export const normTitle = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s"'“”‘’「」『』`:：,，、.。;；!！?？()（）\[\]【】<>《》›>\/\\|｜_-]/g, '');
export const sameTitle = (a, b) => normTitle(a) === normTitle(b);

// 疑似重複（11-27 使用者：#715 人已經先發了、標題跟卡片差很多，完全比對對不到）：
//   GitHub 上「還開著」的 issue，標題含這張卡「頁面」欄任一頁名（記錄／紀錄當同一個字）就列為疑似重複，交給人判斷，不自動連。
const normLoose = (s) => normTitle(s).replace(/記錄/g, '紀錄');
export const pageNames = (page) => plain(page.properties?.['頁面']).split(/[、,，/｜|]/).map((x) => x.trim()).filter((x) => x.length >= 2);
export function maybeDup(list, page) {
  const names = pageNames(page).map(normLoose);
  if (!names.length) return [];
  return (list || []).filter((x) => String(x.state || 'OPEN').toUpperCase() !== 'CLOSED' && names.some((n) => normLoose(x.title).includes(n)));
}

// 內文格式（11-25 使用者：冗言贅字太多）：
//   ## 問題（一句）／## 重現步驟（編號）／## 預期／## 實際／## 原因（前端或後端＋一行證據）／## 截圖（重點加紅框箭頭）
// 不放：對應測試、trace 路徑（trace 檔另外附在「## Trace」，12-30）、Notion 連結與圖片網址（內部資訊／會過期）、「前後端判斷：前後端：」這種重複前綴。
// 核對結果照「標籤：內容」寫（重現步驟／預期／實際／對照／前後端），一行或用｜分隔都可；沒標籤的開頭段當重現步驟。
// shots：陣列＝已上傳的圖片標記；'uploading'＝開 issue 當下；'none'＝沒有；'notion'＝上傳失敗
export function parseDetail(detail) {
  const out = { 步驟: [], 預期: '', 實際: '', 對照: '', 原因: '', 其他: [] };
  const segs = String(detail || '').split(/\n|｜/).map((x) => x.trim()).filter(Boolean);
  for (const seg of segs) {
    const m = seg.match(/^(重現步驟|步驟|預期|實際|對照|前後端判斷|前後端|原因)\s*[：:]\s*(.*)$/s);
    const k = m?.[1], v = (m ? m[2] : seg).trim();
    if (!m && !out.預期 && !out.實際) out.步驟.push(v);
    else if (k === '重現步驟' || k === '步驟') out.步驟.push(v);
    else if (k === '預期') out.預期 = v;
    else if (k === '實際') out.實際 = v;
    else if (k === '對照') out.對照 = v;
    else if (k) out.原因 = v.replace(/^前後端(判斷)?[：:]\s*/, '');
    else if (/前端|後端/.test(v) && !out.原因) out.原因 = v;
    else out.其他.push(v);
  }
  // 步驟拆成編號：「A → B → C」或「1. A 2. B」
  out.步驟 = out.步驟.flatMap((x) => x.split(/\s*→\s*|\s+(?=\d+\.\s)/)).map((x) => x.replace(/^\d+\.\s*/, '').replace(/[。．]$/, '').trim()).filter(Boolean);
  return out;
}

// trace：null＝這筆沒有 trace（不放這段）；陣列＝附件連結／說明，一行一個
export function issueBody(page, extra, shots = 'none', trace = null) {
  const P = page.properties || {};
  const d = parseDetail(plain(P['核對結果']).trim());
  const where = [plain(P['模組']), plain(P['頁面'])].filter(Boolean).join(' › ');
  const sec = (h, body) => (body ? [`## ${h}`, body, ''] : []);
  return [
    ...sec('問題', `${where ? where + '：' : ''}${issueTitle(page).replace(/^.*?：/, '')}`),
    ...sec('重現步驟', d.步驟.map((x, i) => `${i + 1}. ${x}`).join('\n')),
    ...sec('預期', d.預期),
    ...sec('實際', [d.實際, d.對照 && `（對照：${d.對照}）`].filter(Boolean).join('\n')),
    ...sec('原因', d.原因 || '未判斷'),
    ...sec('補充', [...d.其他, extra?.text?.trim()].filter(Boolean).join('\n')),
    '## 截圖',
    ...(Array.isArray(shots) ? shots : [shots === 'uploading' ? '上傳中…' : shots === 'notion' ? '自動上傳失敗' : '無']),
    ...(trace ? ['', '## Trace', ...trace, '下載後拖進 https://trace.playwright.dev 看每一步的畫面、網路、錯誤（檔案只在瀏覽器裡開）'] : []),
  ].join('\n');
}

function gh(args) {
  // GH_BIN 是 .mjs（單元測試的假 gh）→ 用 node 跑
  const r = /\.m?js$/i.test(GH) ? spawnSync(process.execPath, [GH, ...args], SPAWN) : spawnSync(GH, args, SPAWN);
  return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}`.trim() };
}

// 新 issue 頁預設放進看板（12-30 使用者：開 issue 的預設 project＝前端專案進度管理）。
// GitHub 新 issue 網址吃 projects=<擁有者>/<編號>；編號用看板名字從 repo 連著的 projects 查（不寫死）。查不到回 ''，網址就不帶（人自己選）
export function projectRef(nodes, title = PROJECT) {
  const p = (nodes || []).find((x) => x?.title === title);
  return p?.owner?.login && p.number ? `${p.owner.login}/${p.number}` : '';
}
function projectOf(repo) {
  const [owner, name] = repo.split('/');
  const q = 'query($o:String!,$n:String!){repository(owner:$o,name:$n){projectsV2(first:50){nodes{number title owner{... on Organization{login} ... on User{login}}}}}}';
  const r = gh(['api', 'graphql', '-f', `query=${q}`, '-F', `o=${owner}`, '-F', `n=${name}`]);
  if (r.status !== 0) return '';
  try { return projectRef(JSON.parse(r.out).data?.repository?.projectsV2?.nodes); } catch { return ''; }
}

async function pending() {
  const out = [];
  let cursor;
  do {
    const r = await api('POST', `/v1/databases/${await DB()}/query`, { filter: { property: '狀態', multi_select: { contains: TODO } }, start_cursor: cursor, page_size: 100 });
    out.push(...(r.results || []).filter((p) => !p.archived));
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out;
}

// ───────── 瀏覽器：登入狀態、上傳截圖 ─────────
// 用電腦上真的 Chrome、拿掉「自動化控制」標記：內建 Chromium＋自動化標記會被 Google 擋（「目前無法登入帳戶」，11-13 用 Google 登入 GitHub 時）。
// 沒裝 Chrome 才退回內建 Chromium。GITHUB_BROWSER_CHANNEL 可換（例：msedge）。
const openBrowser = async (headless = true) => {
  const { chromium } = await import('@playwright/test');
  const base = { headless, viewport: { width: 1280, height: 900 }, ignoreDefaultArgs: ['--enable-automation'], args: ['--disable-blink-features=AutomationControlled'] };
  try { return await chromium.launchPersistentContext(PROFILE, { ...base, channel: process.env.GITHUB_BROWSER_CHANNEL || 'chrome' }); } catch { return chromium.launchPersistentContext(PROFILE, base); }
};
const loginExpired = (url) => /\/(login|session)(\b|\?|$)/.test(new URL(url).pathname + new URL(url).search);

// 開 repo 的 issues 頁，被導去 /login＝沒登入
export async function checkLogin(ctx) {
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(`${WEB}/${GH_REPO}/issues`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (loginExpired(page.url())) return false;
  // 私人 repo：沒登入（或登入的帳號沒權限）不會導去 /login，而是 404「Page not found」——也算沒登入（11-13 test123 被騙過）
  return !/Page not found/i.test(await page.title());
}

// Notion 原圖下載到 state/bug_issue_tmp/<頁 id>/（不馬賽克）；回傳本機檔案路徑
async function downloadImages(pageId, urls) {
  const dir = path.join(TMP_IMG, pageId.replace(/-/g, ''));
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (const [i, u] of urls.entries()) {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`下載第 ${i + 1} 張圖失敗（${r.status}）`);
    const type = r.headers.get('content-type') || '';
    const ext = /png/.test(type) ? 'png' : /jpe?g/.test(type) ? 'jpg' : /gif/.test(type) ? 'gif' : /webp/.test(type) ? 'webp'
      : (new URL(u).pathname.match(/\.(png|jpe?g|gif|webp)$/i)?.[1] || 'png');
    const f = path.join(dir, `截圖${i + 1}.${ext}`);
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    files.push(f);
  }
  return { dir, files };
}

// 人工發 issue 的草稿（11-25 使用者：要有一步去 GitHub，在新 issue 頁帶著內容）：最後由人按 Submit。
//   回 { title, body, newUrl（github.com/<repo>/issues/new?title=&body=&projects= 預填，看板預設 GITHUB_ISSUE_PROJECT）, images（Notion 截圖網址，約 1 小時有效）}。
//   截圖只放 Notion（標紅框的版本用 bug_tracker.mjs shots --replace 換上去）；不放本機資料夾——之後資料都在 GitHub、不連本機（11-25 使用者）。
//   網址帶不了圖 → 辦公室草稿卡顯示截圖，人點開後拖進 GitHub 內文。
export async function draftIssue(id) {
  const pid = String(id).replace(/-/g, '');
  const page = await api('GET', `/v1/pages/${pid}`);
  const extra = await bodyOf(pid);
  const title = issueTitle(page);
  const n = extra.images.length;
  // 截圖先用已登入的瀏覽器傳到 GitHub（user-attachments 網址不會過期），標記直接放進預填內文（11-25 使用者：圖要跟著過去）。
  //   快取 state/bug_issue_tmp/<頁>/attach.json（同樣張數就不重傳）；登入過期或失敗 → 退回「手動貼圖」提示。
  let shots = n ? [`（把辦公室草稿卡上的 ${n} 張截圖貼進這裡）`] : 'none', shotErr = '';
  if (n && GH_REPO) {
    const cache = path.join(TMP_IMG, pid, 'attach.json');
    let hit = null; try { hit = JSON.parse(fs.readFileSync(cache, 'utf8')); } catch {}
    if (hit?.n === n && hit.images?.length === n) shots = hit.images;
    else {
      let ctx;
      try {
        const dl = await downloadImages(pid, extra.images);
        ctx = await openBrowser(true);
        const up = await uploadShots(ctx, `${WEB}/${GH_REPO}/issues/new`, dl.files);
        if (up.ok && up.images.length === n) { shots = up.images; fs.writeFileSync(cache, JSON.stringify({ n, images: up.images })); }
        else shotErr = up.why === 'login' ? 'GitHub 登入過期（跑 node scripts/github/bug_issue.mjs --login）' : '截圖上傳不完整';
      } catch (e) { shotErr = '截圖自動上傳失敗：' + String(e.message || e).split('\n')[0]; }
      finally { await ctx?.close().catch(() => {}); }
    }
  }
  const { trace, traceErr } = await attachTraces(pid);
  const body = issueBody(page, extra, shots, trace);
  const project = GH_REPO ? projectOf(GH_REPO) : '';
  const newUrl = GH_REPO ? `${WEB}/${GH_REPO}/issues/new?${new URLSearchParams({ title, body, ...(project ? { projects: project } : {}) })}` : '';
  // 11-27：發之前提醒——GitHub 上可能已經有人發了（還開著、標題含同一頁）、這張還沒截圖
  let 可能重複 = [];
  if (GH_REPO) {
    const r = gh(['issue', 'list', '--repo', GH_REPO, '--state', 'open', '--json', 'number,title,url,state', '--limit', '200']);
    if (r.status === 0) { try { 可能重複 = maybeDup(JSON.parse(r.out || '[]'), page).slice(0, 5).map(({ number, title: t, url }) => ({ number, title: t, url })); } catch { /* 讀不懂就不提醒 */ } }
  }
  return { title, body, newUrl, project, images: extra.images, shotErr, traceErr, 可能重複, 缺截圖: n === 0 };
}

// trace 附進 issue（12-30 使用者：trace 存這台 state/traces/<id>/，發 issue 時跟著過去）。GitHub 附件一個最多 25 MB，太大的寫「跟 QA 拿」。
// 跟截圖一樣用已登入的瀏覽器傳（user-attachments 網址），快取 state/bug_issue_tmp/<頁>/trace.json（同一批檔就不重傳）
export const TRACE_MAX = 25 * 1048576;
async function attachTraces(pid) {
  const files = bugTraceFiles(pid);
  if (!files.length) return { trace: null, traceErr: '' };
  const fit = files.filter((f) => fs.statSync(f).size <= TRACE_MAX);
  const big = files.length - fit.length;
  const tail = big ? [`另外 ${big} 個 trace 超過 25 MB 附不上，要的話跟 QA 拿`] : [];
  const later = (why) => ({ trace: [`（${fit.length} 個 trace 沒附上，要的話跟 QA 拿）`, ...tail], traceErr: why });
  if (!fit.length) return { trace: tail, traceErr: '' };
  if (!GH_REPO) return later('');
  const dir = path.join(TMP_IMG, pid);
  const key = fit.map((f) => `${fs.statSync(f).size}:${fs.statSync(f).mtimeMs}`).join('|');
  const cache = path.join(dir, 'trace.json');
  let hit = null; try { hit = JSON.parse(fs.readFileSync(cache, 'utf8')); } catch {}
  if (hit?.key === key && hit.links?.length === fit.length) return { trace: [...hit.links, ...tail], traceErr: '' };
  let ctx;
  try {
    // 每個都叫 trace.zip：複製成 trace-1.zip、trace-2.zip… 再傳，issue 上才分得出來
    fs.mkdirSync(dir, { recursive: true });
    const named = fit.map((f, i) => { const t = path.join(dir, `trace-${i + 1}.zip`); fs.copyFileSync(f, t); return t; });
    ctx = await openBrowser(true);
    const up = await uploadShots(ctx, `${WEB}/${GH_REPO}/issues/new`, named);
    named.forEach((t) => fs.rmSync(t, { force: true }));
    if (!up.ok || up.files.length !== fit.length) return later(up.why === 'login' ? 'GitHub 登入過期（跑 node scripts/github/bug_issue.mjs --login）' : 'trace 上傳不完整');
    fs.writeFileSync(cache, JSON.stringify({ key, links: up.files }));
    return { trace: [...up.files, ...tail], traceErr: '' };
  } catch (e) { return later('trace 自動上傳失敗：' + String(e.message || e).split('\n')[0]); }
  finally { await ctx?.close().catch(() => {}); }
}

// issue 頁的留言框：setInputFiles 等同拖圖 → 等 GitHub 把每張圖換成 user-attachments 網址 → 拿走圖片標記、清空留言框（不送出留言）。
// 圖片標記由呼叫端用 gh issue edit 放進 issue 內文（11-13 使用者：圖要直接在 issue 裡，不要另一則留言、不要連 Notion）。
export async function uploadShots(ctx, issueUrl, files) {
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(issueUrl.replace(/^https?:\/\/[^/]+/, WEB), { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (loginExpired(page.url())) return { ok: false, why: 'login' };
  const BOX = '#new_comment_field, textarea[aria-label="Markdown value"], textarea[name="comment[body]"], textarea[placeholder="Use Markdown to format your comment"]';
  const box = page.locator(BOX).last();
  await box.waitFor({ state: 'visible', timeout: 30000 });
  await box.click();
  await box.fill('');
  // 檔案 input 跟留言框在同一個表單；找不到就用頁面最後一個（新版 GitHub 留言框不一定是 form）
  const form = box.locator('xpath=ancestor::form[1]');
  if ((await form.count()) && (await form.locator('input[type=file]').count())) await form.locator('input[type=file]').first().setInputFiles(files);
  else if (await page.locator('input[type=file]').count()) await page.locator('input[type=file]').last().setInputFiles(files);
  else {
    // 新版 GitHub（React 留言框，11-13）：頁面上沒有檔案 input，要按「Paste, drop, or click to add files」才跳選檔
    const chooser = page.waitForEvent('filechooser', { timeout: 30000 });
    await page.getByRole('button', { name: /click to add files/i }).last().click();
    await (await chooser).setFiles(files);
  }
  await page.waitForFunction(({ sel, n }) => {
    const t = [...document.querySelectorAll(sel)].at(-1)?.value || '';
    return (t.match(/user-attachments\/(assets|files)\/[\w-]+/g) || []).length >= n && !/Uploading/i.test(t);
  }, { sel: BOX, n: files.length }, { timeout: 120000 });
  const text = await box.inputValue();
  // 清空：不留草稿（持久化的瀏覽器 profile 會記住沒送出的留言）
  await box.fill('');
  const images = text.match(/<img\b[^>]*user-attachments\/assets\/[^>]*>|!\[[^\]]*\]\(https?:\/\/\S*user-attachments\/assets\/[\w-]+\)/g) || [];
  // 不是圖的（trace.zip）GitHub 給 [檔名](…/user-attachments/files/…) 連結
  const attached = text.match(/\[[^\]]*\]\(https?:\/\/\S*user-attachments\/files\/[^)\s]+\)/g) || [];
  return { ok: true, links: text.match(/https?:\/\/\S*user-attachments\/assets\/[\w-]+/g) || [], images, files: attached };
}

async function login() {
  fs.mkdirSync(PROFILE, { recursive: true });
  const ctx = await openBrowser(false);
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(`${WEB}/login`);
  console.log(`[bug_issue] 在跳出的瀏覽器登入 GitHub（${WEB}），看到首頁後把視窗關掉。登入狀態存在 ${path.relative(REPO_DIR, PROFILE)}（不會上傳）`);
  await new Promise((r) => ctx.on('close', r));
  const check = await openBrowser(true);
  const ok = await checkLogin(check).catch(() => false);
  await check.close();
  console.log(ok ? `[bug_issue] 已登入，${GH_REPO || '（GITHUB_ISSUE_REPO 沒設）'} 的 issue 頁打得開` : '[bug_issue] 還是沒登入（或沒有這個 repo 的權限），請再跑一次 --login');
  if (!ok) process.exitCode = 1;
}

// 只接回、不發（12-30 使用者：發 issue 一定是人在 GitHub 按 Submit）：人從辦公室「去 GitHub 發」送出後，
// 這裡比對 GitHub 同標題（去空白標點）找到那張 → Notion 改「已發 issue」＋記號碼。找不到就等人發，不動。--dry-run 只印不寫。
async function main() {
  if (process.argv.includes('--login')) return login();
  if (!GH_REPO) { console.log('[bug_issue] .env 沒設 GITHUB_ISSUE_REPO（例：owner/repo），不接 issue'); return; }
  if (!process.env.NOTION_TOKEN) { console.error('[bug_issue] .env 沒有 NOTION_TOKEN'); process.exitCode = 1; return; }
  const pages = await pending();
  if (!pages.length) { console.log('[bug_issue] 沒有「待發 issue」的缺陷'); return; }
  const write = !process.argv.includes('--dry-run');
  let bad = 0;
  let recent = null; // 這一輪 GitHub 最近的 issue（第一次要比對時才抓）
  for (const p of pages) {
    const title = plain(p.properties?.['名稱']) || '（沒有標題）';
    const status = statusOf(p);
    const swap = (url) => {
      const st = [...status.filter((x) => x !== TODO), ...(status.includes(DONE) ? [] : [DONE])];
      return { properties: { 狀態: { multi_select: st.map((name) => ({ name })) }, ...issueProp(url.match(/(\d+)$/)[1]) } };
    };
    try {
      // 人把 issue 網址貼到「下一步」（自己先發了、或認了疑似重複）→ 補成已發
      let url = issueUrl(issueNo(p.properties, GH_REPO), GH_REPO);
      let how = '已有 issue';
      if (!url) {
        // 11-27：人發的時候常順手改標題（#713 加了引號空格）→ 去掉空白／標點再比；不用 --search（片語搜尋對不到改過的）
        recent ??= gh(['issue', 'list', '--repo', GH_REPO, '--state', 'all', '--json', 'number,title,url,state', '--limit', '200']);
        if (recent.status !== 0) { console.error(`[bug_issue] 讀不到 GitHub issue：${recent.out.slice(0, 200)}`); bad++; break; }
        const ititle = issueTitle(p);
        url = JSON.parse(recent.out || '[]').find((x) => sameTitle(x.title, ititle))?.url || '';
        how = 'GitHub 找到人發的';
      }
      if (!url) { console.log(`[bug_issue] 等人發：「${title}」（辦公室待處理「去 GitHub 發」）`); continue; }
      if (write) await api('PATCH', `/v1/pages/${p.id}`, swap(url));
      console.log(`[bug_issue] ${how}：「${title}」${url}${write ? '（Notion 改已發 issue）' : ''}`);
    } catch (e) {
      console.error(`[bug_issue] 「${title}」出錯：${e.message}`);
      bad++;
    }
  }
  if (bad) process.exitCode = 1;
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`[bug_issue] ${e?.stack || e}`); process.exitCode = 1; });
}
