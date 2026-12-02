// Notion Bug Tracker 狀態改「待發 issue」→ 用 gh 開 GitHub issue（不叫 AI）→ 截圖用瀏覽器上傳、放進 issue 內文 → 狀態換「已發 issue」＋寫 issue 連結。
// 11-12 使用者決定（經監督轉達）：人在 Notion 把狀態改「待發 issue」就自動發；repo 用 .env 的 GITHUB_ISSUE_REPO（2023Smartcic/nginx），沒設就不動作；
// 真的發還要 GITHUB_ISSUE_ENABLED=true（沒開＝只列出，不發不改）。不指派人（Notion 沒有指派欄位，不猜）。
//
//   node.exe scripts/bug_issue.mjs            # 發所有「待發 issue」的（job_closer 常駐時每 5 分鐘叫一次）
//   node.exe scripts/bug_issue.mjs --dry-run  # 只列出會發哪些，不開 issue、不改 Notion、不開瀏覽器
//   node.exe scripts/bug_issue.mjs --login    # 第一次（或登入過期）：開有畫面的瀏覽器，人登入 GitHub 後把視窗關掉
//
// 標題、內文格式見 issueTitle／issueBody（使用者 11-12 指定）。
// 截圖（使用者 11-12 選，11-13 改成放內文）：gh 只能開文字，圖片走瀏覽器——在留言框拖圖讓 GitHub 存成 user-attachments 網址（不會過期、不進 repo），
//   不送出留言，拿網址用 gh issue edit 放進內文「截圖」段。沒有截圖寫「截圖：無」，不連 Notion。
//   Notion 原圖下載到 state/bug_issue_tmp/（不馬賽克），傳完刪。瀏覽器登入狀態存在 state/github-profile/（.gitignore 擋 /state/，不上傳）。
//   登入過期（被導到 /login）→ 不硬做：issue 照開、內文寫「截圖：自動上傳失敗」，開一張環境問題卡請人跑 --login（同一件事不重複開）。
// 不重發：「下一步」已有 …/issues/<號> 就跳過（開關沒開也補成已發）；開之前比對 GitHub 同標題（去標點後相同）。
// 先擋（11-27）：GitHub 上還開著、標題含同一頁名的 issue＝疑似重複；沒截圖。兩種都不發，原因寫在「下一步」，人寫「照發」才發。
// Notion 沒有 issue 連結欄位 → 寫在「下一步」最前面「issue：<url>」（不新增欄位）。
// 測試用環境變數：NOTION_API_BASE（假 Notion）、GH_BIN（假 gh）、BUG_TRACKER_DB、GITHUB_WEB_BASE（假 GitHub 網頁）、GITHUB_PROFILE_DIR、QUESTION_CARD_BIN（假問題卡）。
// 結束碼：0 成功（含沒設 repo、沒東西要發）；1 有頁發失敗或 Notion 讀寫失敗。
import dotenv from 'dotenv';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ quiet: true, path: path.join(REPO_DIR, '.env') });
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const DB = process.env.BUG_TRACKER_DB || '8c182143cbf3499f89961c2d1842d785';
const GH = process.env.GH_BIN || 'gh';
const GH_REPO = process.env.GITHUB_ISSUE_REPO || '';
const WEB = (process.env.GITHUB_WEB_BASE || 'https://github.com').replace(/\/$/, '');
const PROFILE = process.env.GITHUB_PROFILE_DIR || path.join(REPO_DIR, 'state', 'github-profile');
const TMP_IMG = path.join(REPO_DIR, 'state', 'bug_issue_tmp');
const QC = process.env.QUESTION_CARD_BIN || path.join(REPO_DIR, 'scripts', 'question_card.mjs');
// 真的發要 .env 設 GITHUB_ISSUE_ENABLED=true（11-12：repo 已設好，但使用者說監督點頭前絕對不發；沒開就一律當 --dry-run）
const ENABLED = /^(1|true|yes)$/i.test(process.env.GITHUB_ISSUE_ENABLED || '');
const DRY = process.argv.includes('--dry-run') || !ENABLED;
const TODO = '待發 issue';
const DONE = '已發 issue';
const ISSUE_RE = /https?:\/\/\S+?\/[^\s/]+\/[^\s/]+\/issues\/\d+/;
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
async function bodyOf(pageId) {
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
// 人在「下一步」寫「照發」＝看過疑似重複／沒截圖，還是要發
const OVERRIDE_RE = /照發/;
const NOTE_DUP = '疑似重複：', NOTE_SHOT = '缺截圖：';

// 內文格式＝員工/缺陷員.md「issue 內容規範」（11-25 使用者：冗言贅字太多）：
//   ## 問題（一句）／## 重現步驟（編號）／## 預期／## 實際／## 原因（前端或後端＋一行證據）／## 截圖（重點加紅框箭頭）
// 不放：對應測試、trace、Notion 連結與圖片網址（內部資訊／會過期）、「前後端判斷：前後端：」這種重複前綴。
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

export function issueBody(page, extra, shots = 'none') {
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
  ].join('\n');
}

// 內文寫成暫存檔給 gh --body-file（中文長文字放命令列參數在 Windows 會亂）；gh 跑完不刪也沒關係，同一筆下次覆蓋
function writeTmp(id, text) {
  const f = path.join(os.tmpdir(), `bug_issue_${id}_body.md`);
  fs.writeFileSync(f, text, 'utf8');
  return f;
}

function gh(args) {
  // GH_BIN 是 .mjs（單元測試的假 gh）→ 用 node 跑
  const r = /\.m?js$/i.test(GH) ? spawnSync(process.execPath, [GH, ...args], SPAWN) : spawnSync(GH, args, SPAWN);
  return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}`.trim() };
}

async function pending() {
  const out = [];
  let cursor;
  do {
    const r = await api('POST', `/v1/databases/${DB}/query`, { filter: { property: '狀態', multi_select: { contains: TODO } }, start_cursor: cursor, page_size: 100 });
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

// 人工發 issue 的草稿（11-25 使用者：要有一步去 GitHub，在新 issue 頁帶著內容）：不需要 GITHUB_ISSUE_ENABLED，最後由人按 Submit。
//   回 { title, body, newUrl（github.com/<repo>/issues/new?title=&body= 預填）, images（Notion 截圖網址，約 1 小時有效）}。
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
        else shotErr = up.why === 'login' ? 'GitHub 登入過期（跑 node scripts/bug_issue.mjs --login）' : '截圖上傳不完整';
      } catch (e) { shotErr = '截圖自動上傳失敗：' + String(e.message || e).split('\n')[0]; }
      finally { await ctx?.close().catch(() => {}); }
    }
  }
  const body = issueBody(page, extra, shots);
  const newUrl = GH_REPO ? `${WEB}/${GH_REPO}/issues/new?${new URLSearchParams({ title, body })}` : '';
  // 11-27：發之前提醒——GitHub 上可能已經有人發了（還開著、標題含同一頁）、這張還沒截圖
  let 可能重複 = [];
  if (GH_REPO) {
    const r = gh(['issue', 'list', '--repo', GH_REPO, '--state', 'open', '--json', 'number,title,url,state', '--limit', '200']);
    if (r.status === 0) { try { 可能重複 = maybeDup(JSON.parse(r.out || '[]'), page).slice(0, 5).map(({ number, title: t, url }) => ({ number, title: t, url })); } catch { /* 讀不懂就不提醒 */ } }
  }
  return { title, body, newUrl, images: extra.images, shotErr, 可能重複, 缺截圖: n === 0 };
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
    return (t.match(/user-attachments\/assets\/[\w-]+/g) || []).length >= n && !/Uploading/i.test(t);
  }, { sel: BOX, n: files.length }, { timeout: 120000 });
  const text = await box.inputValue();
  // 清空：不留草稿（持久化的瀏覽器 profile 會記住沒送出的留言）
  await box.fill('');
  const images = text.match(/<img\b[^>]*user-attachments\/assets\/[^>]*>|!\[[^\]]*\]\(https?:\/\/\S*user-attachments\/assets\/[\w-]+\)/g) || [];
  return { ok: true, links: text.match(/https?:\/\/\S*user-attachments\/assets\/[\w-]+/g) || [], images };
}

// 登入過期：開環境問題卡請人跑 --login（question_card 用查重鍵，同一件事還在等回覆就不重開）
function askLogin(issueUrl) {
  const args = ['open', '--type=環境', '--who=使用者', '--module=全部', '--key=bug_issue_github_login',
    '--question=GitHub 登入過期，issue 截圖沒辦法自動上傳。請在這台電腦跑 node scripts/bug_issue.mjs --login，在跳出的瀏覽器登入 GitHub 後關掉視窗',
    `--why=自動發 issue 要用瀏覽器上傳截圖（存成 GitHub user-attachments），登入狀態過期了；這次的 issue 已照開，內文寫「截圖：自動上傳失敗」（${issueUrl}）`,
    '--blocks=之後的 GitHub issue 截圖', '--fallback=issue 照開，截圖寫「自動上傳失敗」', '--options=已重新登入|先不用截圖'];
  const r = /\.m?js$/i.test(QC) ? spawnSync(process.execPath, [QC, ...args], { ...SPAWN, cwd: REPO_DIR }) : spawnSync(QC, args, { ...SPAWN, cwd: REPO_DIR });
  return `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n').at(-1);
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

async function main() {
  if (process.argv.includes('--login')) return login();
  if (!GH_REPO) { console.log('[bug_issue] .env 沒設 GITHUB_ISSUE_REPO（例：owner/repo），不發 issue'); return; }
  if (!process.env.NOTION_TOKEN) { console.error('[bug_issue] .env 沒有 NOTION_TOKEN'); process.exitCode = 1; return; }
  const pages = await pending();
  if (!pages.length) { console.log('[bug_issue] 沒有「待發 issue」的缺陷'); return; }
  if (DRY && !process.argv.includes('--dry-run')) console.log('[bug_issue] GITHUB_ISSUE_ENABLED 沒開：只列出會發的，不開 issue、不改 Notion');
  let bad = 0;
  let ctx = null;
  let loggedIn = null; // 這一輪第一次要傳圖時才開瀏覽器查
  let asked = false;
  let recent = null; // 這一輪 GitHub 最近的 issue（第一次要比對時才抓）
  try {
    for (const p of pages) {
      const title = plain(p.properties?.['名稱']) || '（沒有標題）';
      const next = plain(p.properties?.['下一步']);
      const status = statusOf(p);
      const swap = (url) => {
        const st = [...status.filter((x) => x !== TODO), ...(status.includes(DONE) ? [] : [DONE])];
        const nx = next.match(ISSUE_RE) ? next : `issue：${url}${next ? `｜${next}` : ''}`;
        return { properties: { 狀態: { multi_select: st.map((name) => ({ name })) }, 下一步: { rich_text: [{ text: { content: nx.slice(0, 2000) } }] } } };
      };
      try {
        // 已發過（下一步有 issue 連結）：只補狀態，不重發
        const had = next.match(ISSUE_RE)?.[0];
        if (had) {
          // 人把 issue 網址貼到「下一步」（例：自己先發了、或認了疑似重複）→ 開關沒開也補成已發（只寫 Notion）；--dry-run 不寫
          const write = !process.argv.includes('--dry-run');
          if (write) await api('PATCH', `/v1/pages/${p.id}`, swap(had));
          console.log(`[bug_issue] 跳過「${title}」：已有 issue ${had}${write ? '（狀態補成已發 issue）' : ''}`);
          continue;
        }
        // GitHub 上已有同標題（上一輪開了但 Notion 沒寫成）→ 用那張
        const ititle = issueTitle(p);
        // 11-27：人發的時候常順手改標題（#713 加了引號空格）→ 去掉空白／標點再比；不用 --search（片語搜尋對不到改過的）
        recent ??= gh(['issue', 'list', '--repo', GH_REPO, '--state', 'all', '--json', 'number,title,url,state', '--limit', '200']);
        let url = '';
        if (recent.status === 0) { try { url = JSON.parse(recent.out || '[]').find((x) => sameTitle(x.title, ititle))?.url || ''; } catch { /* 讀不懂就照開 */ } }
        // 人從辦公室「去 GitHub 發」自己按了 Submit（11-25）：開關沒開也把 Notion 補成已發——只讀 GitHub、只寫 Notion，不開 issue。--dry-run 照舊不寫
        if (url && !ENABLED && !process.argv.includes('--dry-run')) {
          await api('PATCH', `/v1/pages/${p.id}`, swap(url));
          console.log(`[bug_issue] GitHub 已有（人工發的）：「${title}」${url}（Notion 改已發 issue）`);
          continue;
        }
        // 先擋：疑似重複、沒截圖 → 不發，原因寫在「下一步」最前面（同一個原因只寫一次）。下一步寫「照發」就不擋
        const note = async (msg) => {
          const key = msg.slice(0, msg.indexOf('：') + 1);
          if (!DRY && !next.includes(key)) await api('PATCH', `/v1/pages/${p.id}`, { properties: { 下一步: { rich_text: [{ text: { content: `${msg}${next ? `｜${next}` : ''}`.slice(0, 2000) } }] } } });
          console.log(`[bug_issue] 先不發「${title}」：${msg}`);
        };
        const override = OVERRIDE_RE.test(next);
        if (!url && !override && recent.status === 0) {
          let list = []; try { list = JSON.parse(recent.out || '[]'); } catch { /* 讀不懂就不擋 */ }
          const dup = maybeDup(list, p);
          if (dup.length) { await note(`${NOTE_DUP}${dup.slice(0, 5).map((x) => x.url).join('、')}（是同一張就把網址貼在下一步；不是就在下一步寫「照發」）`); continue; }
        }
        const extra = await bodyOf(p.id);
        if (!url && !override && !extra.images.length) { await note(`${NOTE_SHOT}先補紅框截圖（scripts/annotate_shot.mjs＋bug_tracker.mjs shots）再發；不用截圖就在下一步寫「照發」`); continue; }
        if (DRY) { console.log(`[bug_issue] 會發：「${ititle}」${url ? `（GitHub 已有 ${url}，只改 Notion）` : ''}（截圖 ${extra.images.length} 張${extra.images.length ? '，會放進內文' : ''}）\n${issueBody(p, extra, extra.images.length ? extra.images.map((_, i) => `<截圖${i + 1}>`) : 'none').replace(/^/gm, '    ')}`); continue; }
        if (url) {
          await api('PATCH', `/v1/pages/${p.id}`, swap(url));
          console.log(`[bug_issue] GitHub 已有同標題：「${title}」${url}（Notion 補寫，不重開、不重傳圖）`);
          continue;
        }
        // 有圖：先確認瀏覽器登入（決定內文先寫「上傳中」還是寫「自動上傳失敗」）
        if (extra.images.length && loggedIn === null) {
          try { ctx = await openBrowser(true); loggedIn = await checkLogin(ctx); } catch (e) { console.error(`[bug_issue] 瀏覽器開不起來：${e.message}`); loggedIn = false; }
        }
        const willUpload = extra.images.length > 0 && loggedIn === true;
        const tmp = path.join(os.tmpdir(), `bug_issue_${p.id}.md`);
        fs.writeFileSync(tmp, issueBody(p, extra, willUpload ? 'uploading' : extra.images.length ? 'notion' : 'none'), 'utf8');
        const r = gh(['issue', 'create', '--repo', GH_REPO, '--title', ititle, '--body-file', tmp]);
        fs.rmSync(tmp, { force: true });
        url = r.out.match(ISSUE_RE)?.[0] || '';
        if (r.status !== 0 || !url) { console.error(`[bug_issue] 「${title}」開 issue 失敗（Notion 沒改）：${r.out.slice(0, 300)}`); bad++; continue; }
        let shotNote = extra.images.length ? '' : '（沒有截圖）';
        if (extra.images.length && !willUpload) {
          shotNote = '（GitHub 登入過期，截圖沒傳，內文寫自動上傳失敗）';
          if (!asked) { console.log(`[bug_issue] 問題卡：${askLogin(url)}`); asked = true; }
        }
        if (willUpload) {
          let dl = null;
          try {
            dl = await downloadImages(p.id, extra.images);
            const up = await uploadShots(ctx, url, dl.files);
            if (up.ok && up.images.length) {
              // 圖片標記放進 issue 內文的「截圖」段；改內文失敗才退回成一則留言（圖還是看得到）
              const bf = path.join(os.tmpdir(), `bug_issue_${p.id}_shots.md`);
              fs.writeFileSync(bf, issueBody(p, extra, up.images), 'utf8');
              const ed = gh(['issue', 'edit', url, '--body-file', bf]);
              fs.rmSync(bf, { force: true });
              if (ed.status === 0) shotNote = `（截圖 ${up.images.length} 張已放進內文）`;
              else {
                gh(['issue', 'comment', url, '--body', ['截圖：', '', ...up.images].join('\n')]);
                shotNote = `（改內文失敗，截圖 ${up.images.length} 張改成留言：${ed.out.slice(0, 80)}）`;
              }
            } else if (up.ok) {
              shotNote = '（GitHub 沒回圖片網址，截圖沒放進去）';
              gh(['issue', 'edit', url, '--body-file', writeTmp(p.id, issueBody(p, extra, 'notion'))]);
            } else {
              loggedIn = false;
              shotNote = '（上傳時登入過期，截圖沒傳）';
              gh(['issue', 'edit', url, '--body-file', writeTmp(p.id, issueBody(p, extra, 'notion'))]);
              if (!asked) { console.log(`[bug_issue] 問題卡：${askLogin(url)}`); asked = true; }
            }
          } catch (e) {
            shotNote = `（截圖上傳失敗：${e.message.split('\n')[0].slice(0, 120)}）`;
            gh(['issue', 'edit', url, '--body-file', writeTmp(p.id, issueBody(p, extra, 'notion'))]);
          } finally {
            if (dl) fs.rmSync(dl.dir, { recursive: true, force: true }); // 傳完（或失敗）都刪暫存原圖
          }
        }
        await api('PATCH', `/v1/pages/${p.id}`, swap(url));
        console.log(`[bug_issue] 已發：「${title}」${url}${shotNote}`);
      } catch (e) {
        console.error(`[bug_issue] 「${title}」出錯：${e.message}`);
        bad++;
      }
    }
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
  if (bad) process.exitCode = 1;
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`[bug_issue] ${e?.stack || e}`); process.exitCode = 1; });
}
