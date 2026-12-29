// 工單自己的瀏覽器（12-24 使用者：AI 要各開各的瀏覽器）：誰要測誰開、測完誰關，AI 只是連進來操作。
// 以前是 Hermes 開一個大家共用：兩張工單同時探索會搶同一個畫面，也看不到即時畫面（Hermes 不知道是哪張工單）。
//
//   const b = await openTicketBrowser(url);   // 開好、登入好、停在 url
//   b.command                                  // 操作這個瀏覽器的指令開頭，後面接 snapshot、click e5…
//   b.dir                                      // 這個瀏覽器的畫面檔放這裡，關掉就刪
//   b.blocked                                  // 被我們擋下的請求（只能看的頁送出）：畫面會像系統壞掉，那不是缺陷
//   b.writes                                   // 到目前為止真的改到資料的請求（['POST /…']），不靠 AI 自己說
//   await b.close();
//
// 名字一次一個、不重複，所以同時開幾個都不用排隊、不用鎖。跟 Hermes 無關：任何能跑指令的 AI 都能用。
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { liveView } from '../lib/live_view.cjs';
import { pageRules } from '../lib/page_rules.mjs';
import { paths } from '../lib/paths.mjs';
import { isWrite } from '../lib/writes.mjs';

const CLI = paths.root('node_modules', '@playwright', 'test', 'cli.js');

// 按鈕、欄位的字新舊版都認（同 tests/specs/auth.setup.ts）
async function login(page, base) {
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: /Account|帳號/i }).fill(process.env.TEST_USERNAME || '');
  await page.getByRole('textbox', { name: /Password|密碼/i }).fill(process.env.TEST_PASSWORD || '');
  await page.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).first().click();
  await page.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit' });
}

// 真的到了那一頁才算開好：沒權限、頁面不存在時會被導走，AI 不知道，會把那個錯誤頁當成要測的頁（判斷同 explore.mjs 的 unreachable）
async function mustArrive(page) {
  const text = await page.evaluate(() => (document.body?.innerText || '').slice(0, 300));
  if (/#\/(404|403|401)|\/login/.test(page.url()) || /找不到這個頁面|沒有權限|無權限|403 Forbidden/.test(text)) throw new Error(`開不到這一頁（頁面不存在，或帳號沒有權限），停在 ${page.url()}`);
}

// 在頁面裡跑：滑鼠最後停在哪就留一個游標。showActions 的游標按完 1 秒就擦掉，AI 隔十幾秒才動一次，看的人幾乎看不到（12-24 使用者）。
// 不接收點擊、aria-hidden，所以不擋操作，AI 讀到的畫面內容也沒有它（它自己截的圖會有）
function keepCursor() {
  if (window !== top) return;
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:26px;height:30px;background:#e11;clip-path:polygon(0 0,0 80%,22% 62%,38% 98%,56% 90%,40% 56%,68% 56%)';
  addEventListener('mousemove', (e) => {
    el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px`;
    if (!el.isConnected) document.documentElement.append(el);
  }, true);
}

// playwright 把「開著哪些瀏覽器」記在快取資料夾（XDG_CACHE_HOME，沒設＝家目錄/.cache）。Hermes 給 AI 的終端機換過家目錄，所以開的人、用的人都明講同一個
const CACHE = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');

// 會改資料的請求：送出當下停在不碰、只能看的頁就擋下。不靠 AI 聽話，它自己點到別頁也一樣擋
function notAllowed(request) {
  if (!isWrite(request)) return false;
  const u = new URL(request.frame().page().url());
  const { skip, readonly } = pageRules(u.pathname + u.hash.split('?')[0]);
  return !!(skip || readonly);
}
const STATIC = /\.(js|css|png|jpe?g|svg|gif|ico|woff2?|ttf|map)$/i; // 不攔靜態檔，開頁才不會變慢

export async function openTicketBrowser(url) {
  const name = `qa-${randomUUID().slice(0, 8)}`;
  // 畫面檔也要各放各的：playwright 預設全放專案的 .playwright-cli/，兩張同時跑時 AI 會拿到別張的畫面（12-24 實測）
  const dir = path.join(os.tmpdir(), name).replace(/\\/g, '/');
  const browser = await chromium.launch();
  const close = async () => { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); };
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    // 辦公室「即時畫面」：這張工單開的頁都算；每次操作畫出游標、框出按了哪裡（停 1 秒給人看，AI 讀到的畫面內容不會有這些）
    context.on('page', (p) => { liveView(p); p.screencast.showActions({ duration: 1000 }).catch(() => {}); });
    await context.addInitScript(keepCursor);
    const page = await context.newPage();
    page.setDefaultTimeout(60e3); // 機器忙的時候登入要一分鐘（12-24 實測：負載 26 時 30 秒不夠）
    await login(page, new URL(url).origin);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); // 有些頁一直在輪詢，等不到就算了
    await mustArrive(page);
    const writes = [], blocked = [];
    const block = (r) => { blocked.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`); return r.abort(); };
    context.on('response', (r) => { if (r.ok() && isWrite(r.request())) writes.push(`${r.request().method()} ${new URL(r.url()).pathname}`); });
    await context.route((u) => !STATIC.test(u.pathname), (r) => (notAllowed(r.request()) ? block(r) : r.continue()));
    await browser.bind(name);
    fs.mkdirSync(dir, { recursive: true });
    await promisify(execFile)(process.execPath, [CLI, 'cli', 'attach', name], { cwd: dir, windowsHide: true, timeout: 30000, env: { ...process.env, XDG_CACHE_HOME: CACHE, PLAYWRIGHT_MCP_OUTPUT_DIR: dir } });
    // 指令包成一個小檔：AI 每次少打一長串，也才能只准它跑這一支（ask_claude.mjs 的 allow）。
    // 先切到自己的資料夾：AI 存檔只寫檔名時落在這裡、關掉一起刪（12-29：Qwen 的截圖掉進專案資料夾）
    fs.writeFileSync(`${dir}/b`, `cd '${dir}' && XDG_CACHE_HOME='${CACHE}' PLAYWRIGHT_MCP_OUTPUT_DIR='${dir}' exec '${process.execPath.replace(/\\/g, '/')}' '${CLI.replace(/\\/g, '/')}' cli -s=${name} "$@"\n`);
    return { command: `sh ${dir}/b`, dir, writes, blocked, close };
  } catch (e) { await close(); throw e; }
}
