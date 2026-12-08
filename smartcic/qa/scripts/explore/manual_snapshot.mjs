/**
 * 人工帶路快照工具（Manual-Guide Snapshot）
 *
 * 用途：給「只有真人資深業務才知道怎麼點出來」的極端複雜畫面用——deep_explore 這類
 * 自動探索工具猜不到該怎麼操作，就讓人自己開著瀏覽器一步步點過去，點到想要的畫面時，
 * 在瀏覽器 DevTools Console 打一行指令，立刻把當下畫面存成 ARIA 快照。
 *
 * 跟網路上常見「window.playwright.ariaSnapshot()」這種說法不同：ariaSnapshot() 是
 * Playwright Node.js 端 Locator/Page 物件才有的方法，瀏覽器的 JS 環境本來就拿不到，
 * F12 貼上去只會是 ReferenceError。這支工具改用 page.exposeFunction() 讓瀏覽器裡的
 * JS 能「呼叫回」Node 端真正執行 ariaSnapshot()，才是真的能動的做法。
 *
 * 用法（一定要在專案根目錄執行；Git Bash 底下記得加 MSYS_NO_PATHCONV=1）：
 *   node scripts/explore/manual_snapshot.mjs
 *
 * 開啟後：
 *   1. 瀏覽器視窗會自動登入、停在系統首頁，你自己手動點到想要的畫面（彈窗/表單都可以）。
 *   2. 打開 F12 → Console，輸入：  snap('名稱')
 *      （名稱隨意，用來當檔名，例如 snap('主管複合核決')；不給名稱就用時間戳記。）
 *   3. 終端機與瀏覽器都會印出「已儲存」的確認，存到：
 *        state/aria-snapshots/manual/<名稱>.yaml   — 完整 ARIA 結構樹
 *        state/aria-snapshots/manual/<名稱>.png    — 當下畫面截圖，方便事後核對
 *      有偵測到目前最上層的彈窗/面板（div.panel、el-dialog、el-drawer 等）就只拍那個
 *      容器；沒有偵測到就拍整頁 body，兩種情況都會在確認訊息裡說明拍的是哪一種。
 *   4. 可以重複點幾個畫面、各打一次 snap()，全部存完再按 Ctrl+C 結束。
 */

import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from '../lib/env.mjs';
import { paths } from '../lib/paths.mjs';
loadEnv();

const BASE_URL = (process.env.TEST_BASE_URL || '').replace(/\/$/, '');
const USERNAME = process.env.TEST_USERNAME;
const PASSWORD = process.env.TEST_PASSWORD;
if (!BASE_URL || !USERNAME || !PASSWORD) {
  console.error('請先在 .env 設定 TEST_BASE_URL / TEST_USERNAME / TEST_PASSWORD');
  process.exit(1);
}

const OUT_DIR = paths.state('aria-snapshots', 'manual');
fs.mkdirSync(OUT_DIR, { recursive: true });

// 跟 deep_explore.mjs 用同一套容器判斷邏輯，偵測「目前畫面上最上層的彈窗/面板」
const CONTAINER_SEL =
  'div.panel, .el-dialog, .el-drawer, .el-message-box, .el-dropdown-menu, .el-popconfirm, .el-popover, div.inputBox, [class*="Filter"]';
const TOPMOST_CONTAINER_FN = (sel) => {
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
  };
  const candidates = [...document.querySelectorAll(sel)].filter(vis);
  // 沒辦法知道誰的 z-index 最大就直接比對 z-index 數值，取不到就退回「DOM 裡最後一個」
  const z = (e) => Number(getComputedStyle(e).zIndex) || 0;
  candidates.sort((a, b) => z(a) - z(b));
  return candidates[candidates.length - 1] || null;
};

async function login(page) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: /Account|帳號/i }).fill(USERNAME);
  await page.getByRole('textbox', { name: /Password|密碼/i }).fill(PASSWORD);
  await page.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).first().click();
  await page.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit', timeout: 30000 });
}

async function main() {
  const browser = await chromium.launch({ headless: false }); // 一定要有頭：人要親手操作
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const page = await context.newPage();

  // 瀏覽器裡呼叫 window.__manualSnapshot(label)，透過 exposeFunction 轉發回 Node 端，
  // 由 Node 端真正的 Playwright Locator 執行 ariaSnapshot()——這才是瀏覽器 JS 環境
  // 本來就做不到、必須繞一手的地方。
  await page.exposeFunction('__manualSnapshot', async (label) => {
    const name = (label && String(label).trim()) || `snapshot_${Date.now()}`;
    const safeName = name.replace(/[^a-zA-Z0-9_一-鿿-]/g, '_');
    try {
      const container = await page.evaluate(TOPMOST_CONTAINER_FN, CONTAINER_SEL);
      const scope = container ? '[data-manual-snap-target]' : 'body';
      if (container) {
        await page.evaluate((sel) => {
          document.querySelectorAll('[data-manual-snap-target]').forEach((e) => e.removeAttribute('data-manual-snap-target'));
          const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
          const list = [...document.querySelectorAll(sel)].filter(vis);
          const z = (e) => Number(getComputedStyle(e).zIndex) || 0;
          list.sort((a, b) => z(a) - z(b));
          const top = list[list.length - 1];
          if (top) top.setAttribute('data-manual-snap-target', '1');
        }, CONTAINER_SEL);
      }
      const yaml = await page.locator(scope).ariaSnapshot({ timeout: 5000 });
      fs.writeFileSync(path.join(OUT_DIR, `${safeName}.yaml`), yaml, 'utf8');
      await page.screenshot({ path: path.join(OUT_DIR, `${safeName}.png`) }).catch(() => {});
      const where = container ? `偵測到的彈窗/面板（容器樣式：${container.kind || '未知'}）` : '整頁（沒偵測到彈窗/面板，拍的是 body）';
      const msg = `✅ 已儲存「${safeName}」，拍的範圍：${where}\n   state/aria-snapshots/manual/${safeName}.yaml`;
      console.log(msg);
      return { ok: true, message: msg };
    } catch (e) {
      const msg = `❌ 儲存失敗：${e.message}`;
      console.error(msg);
      return { ok: false, message: msg };
    }
  });

  // 在頁面裡掛一個好記的全域函式 snap()，並在 Console 印出用法提示
  await page.addInitScript(() => {
    window.snap = async (label) => {
      const r = await window.__manualSnapshot(label);
      // eslint-disable-next-line no-console
      console.log(r.message);
      return r;
    };
    console.log('%c🖱️ 人工帶路快照工具已就緒：點到想要的畫面後，在這裡輸入 snap(\'名稱\') 並按 Enter', 'color:#2563eb;font-weight:bold');
  });

  console.log('🔎 登入中...');
  await login(page);
  console.log(`✅ 已登入，瀏覽器視窗開著。自己手動點到想要的畫面，打開 F12 Console 輸入 snap('名稱') 存檔。`);
  console.log(`📁 存檔位置：state/aria-snapshots/manual/`);
  console.log('（結束時直接關閉瀏覽器視窗，或在這個終端機按 Ctrl+C）');

  await new Promise((resolve) => {
    browser.on('disconnected', resolve);
  });
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
