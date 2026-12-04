/**
 * 全系統 ARIA 無障礙元素樹爬蟲 (ARIA Crawler)
 *
 * 用途：
 * 針對目標系統（預設 http://10.11.233.89）登入後，走訪 state-map 所記錄的所有頁面路由，
 * 並在爬行過程中動態發掘新連結與 iframe，完整擷取每個頁面的 ARIA 無障礙結構樹（ARIA Snapshot）
 * 與結構化互動控制元件字典（textbox、combobox、button、checkbox、link 等）。
 *
 * 輸出位置：
 * - state/aria-snapshots/*.yaml   : 各頁面的原始 ARIA 結構樹 (Playwright YAML 格式)
 * - state/aria-snapshots/*.json   : 各頁面的結構化控制項字典 (含建議 getByRole Selector)
 * - state/aria-dict.json          : 全系統聚合字典（供 AI 秒查任何頁面元素）
 * - state/aria-snapshots/index.json: 爬取總覽與統計報表
 */

import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from './lib/env.mjs';
loadEnv();

const ROOT_DIR = process.cwd();
const STATE_MAP_DIR = path.join(ROOT_DIR, 'state-map');
const OUT_DIR = path.join(ROOT_DIR, 'state', 'aria-snapshots');
const MASTER_DICT_PATH = path.join(ROOT_DIR, 'state', 'aria-dict.json');

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=')[1] : fallback;
};

const BASE_URL = (getArg('base', process.env.TEST_BASE_URL) || 'http://10.11.233.89').replace(/\/$/, '');
const USERNAME = getArg('user', process.env.TEST_USERNAME || 'admin');
const PASSWORD = getArg('pass', process.env.TEST_PASSWORD || '');
if (!PASSWORD) { console.error('缺 TEST_PASSWORD：寫在 .env（不進 git）或加 --pass=…'); process.exit(2); }
const HEADLESS = !args.includes('--headed');
const MAX_PAGES = Number(getArg('limit', 200));

fs.mkdirSync(OUT_DIR, { recursive: true });

// 從既有的 state-map 蒐集所有已知種子路由
function collectSeedUrls() {
  const urls = new Set();
  try {
    if (fs.existsSync(STATE_MAP_DIR)) {
      const files = fs.readdirSync(STATE_MAP_DIR).filter((f) => f.endsWith('.json'));
      for (const file of files) {
        try {
          const raw = fs.readFileSync(path.join(STATE_MAP_DIR, file), 'utf8');
          const data = JSON.parse(raw);
          for (const node of data.nodes || []) {
            if (node.url && node.url !== 'UNKNOWN_ZONE') {
              try {
                const u = new URL(node.url);
                // 把舊 IP (10.11.233.86) 自動轉換成目標 BASE_URL
                const normalized = `${BASE_URL}${u.pathname}${u.hash || ''}`;
                urls.add(normalized);
              } catch {}
            }
          }
        } catch {}
      }
    }
  } catch (err) {
    console.warn('[種子] 讀取 state-map 失敗:', err.message);
  }

  // 補上常見入口
  urls.add(`${BASE_URL}/login`);
  urls.add(`${BASE_URL}/assetsmanager/#/userdashboard`);
  urls.add(`${BASE_URL}/assetsmanager/#/`);
  urls.add(`${BASE_URL}/fwaudit/#/`);

  return Array.from(urls);
}

// 產生檔案安全名稱
function safeFileName(urlStr) {
  try {
    const u = new URL(urlStr);
    const mod = u.pathname.split('/').filter(Boolean)[0] || 'root';
    const hash = (u.hash || '').replace(/^#\/?/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const pathPart = u.pathname.replace(/^\//, '').replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${mod}__${hash || pathPart || 'index'}`;
  } catch {
    return 'unknown_page';
  }
}

// 登入程序
async function login(page) {
  console.log(`[登入] 前往 ${BASE_URL}/login ...`);
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(500);

  try {
    await page.getByRole('textbox', { name: /Account|帳號/i }).fill(USERNAME, { timeout: 8000 });
    await page.getByRole('textbox', { name: /Password|密碼/i }).fill(PASSWORD, { timeout: 8000 });
    await page.getByRole('button', { name: /Login|登入/i }).click();

    await page.waitForURL((u) => !String(u).includes('/login'), { timeout: 25000 });
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await page.waitForTimeout(1000);

    if (page.url().includes('/login')) {
      throw new Error(`仍停留在 ${page.url()}，請檢查帳號密碼`);
    }
    console.log(`[登入] 成功！目前著陸頁：${page.url()}`);
    return true;
  } catch (err) {
    console.error(`[登入] 失敗: ${err.message}`);
    return false;
  }
}

// 萃取可互動元件結構字典
async function extractInteractiveElements(page) {
  try {
    return await page.evaluate(() => {
      const items = [];
      const seen = new Set();

      // 挑選所有有語意互動價值的元素
      const selector = 'button, input, select, textarea, [role="button"], [role="link"], [role="textbox"], [role="combobox"], [role="checkbox"], [role="radio"], [role="tab"], [role="menuitem"], a';
      const els = document.querySelectorAll(selector);

      for (const el of els) {
        const rect = el.getBoundingClientRect();
        // 忽略完全隱藏的元件
        if (rect.width === 0 && rect.height === 0) continue;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;

        const tag = el.tagName.toLowerCase();
        const role = el.getAttribute('role') || (
          tag === 'button' ? 'button' :
          tag === 'input' ? (el.type === 'checkbox' ? 'checkbox' : el.type === 'radio' ? 'radio' : 'textbox') :
          tag === 'select' ? 'combobox' :
          tag === 'textarea' ? 'textbox' :
          tag === 'a' ? 'link' : ''
        );

        let name = el.getAttribute('aria-label') || el.innerText || el.textContent || '';
        name = name.trim().replace(/\s+/g, ' ');
        if (!name && el.getAttribute('placeholder')) {
          name = el.getAttribute('placeholder').trim();
        }
        if (!name && el.getAttribute('title')) {
          name = el.getAttribute('title').trim();
        }

        const placeholder = el.getAttribute('placeholder') || '';
        const disabled = el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';

        // 避免重複
        const key = `${role}:${name}:${placeholder}:${rect.top.toFixed(0)}`;
        if (seen.has(key)) continue;
        seen.add(key);

        let suggestedSelector = '';
        if (role && name && name.length <= 40) {
          suggestedSelector = `page.getByRole('${role}', { name: ${JSON.stringify(name)} })`;
        } else if (placeholder) {
          suggestedSelector = `page.getByPlaceholder(${JSON.stringify(placeholder)})`;
        } else if (name && tag === 'button') {
          suggestedSelector = `page.getByRole('button', { name: ${JSON.stringify(name.slice(0, 30))} })`;
        } else if (name && tag === 'a') {
          suggestedSelector = `page.getByRole('link', { name: ${JSON.stringify(name.slice(0, 30))} })`;
        }

        items.push({
          role: role || tag,
          name: name.slice(0, 60),
          tag,
          placeholder: placeholder.slice(0, 60),
          disabled,
          suggestedSelector,
        });
      }
      return items;
    });
  } catch (err) {
    return [];
  }
}

// 主執行流程
async function runCrawler() {
  console.log(`====================================================`);
  console.log(`🚀 開始全系統 ARIA 無障礙結構爬蟲`);
  console.log(`🌐 目標主機: ${BASE_URL}`);
  console.log(`👤 登入帳號: ${USERNAME}`);
  console.log(`📂 輸出目錄: ${OUT_DIR}`);
  console.log(`====================================================\n`);

  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();

  // 1. 先登入
  const loginOk = await login(page);
  if (!loginOk) {
    await browser.close();
    process.exit(1);
  }

  // 2. 準備佇列
  const seedList = collectSeedUrls();
  const queue = [...seedList];
  const visited = new Set();
  const masterDict = {};
  const pageSummaryList = [];

  console.log(`[種子] 載入 ${queue.length} 個種子路由開始爬取...\n`);

  let processedCount = 0;

  while (queue.length > 0 && processedCount < MAX_PAGES) {
    const rawUrl = queue.shift();
    if (!rawUrl) continue;

    // 正規化 URL
    let url;
    try {
      const u = new URL(rawUrl);
      url = `${BASE_URL}${u.pathname}${u.hash || ''}`;
    } catch {
      continue;
    }

    if (visited.has(url)) continue;
    visited.add(url);
    processedCount++;

    const prefix = `[${processedCount}/${queue.length + processedCount}]`;
    console.log(`${prefix} 正在爬取: ${url}`);

    try {
      // 導覽至該頁
      const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch((e) => {
        console.warn(`  ⚠️ 導航逾時，嘗試繼續讀取 DOM: ${e.message.split('\n')[0]}`);
      });

      // 檢查是否被踢回登入頁
      if (page.url().includes('/login') && !url.includes('/login')) {
        console.log(`  🔄 被導向登入頁，重新進行身分驗證...`);
        await login(page);
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      }

      await page.waitForTimeout(1200);

      // 1. 取得完整 Playwright ARIA Snapshot (YAML 格式)
      let ariaSnapshotYaml = '';
      try {
        ariaSnapshotYaml = await page.locator('body').ariaSnapshot({ timeout: 5000 });
      } catch (e) {
        ariaSnapshotYaml = `# 擷取失敗: ${e.message}`;
      }

      // 2. 取得結構化互動元件
      const elements = await extractInteractiveElements(page);

      // 3. 檢查是否有 iframe 並擷取 iframe ARIA
      const frameSnapshots = [];
      for (const frame of page.frames()) {
        if (frame === page.mainFrame()) continue;
        try {
          const fYaml = await frame.locator('body').ariaSnapshot({ timeout: 3000 }).catch(() => '');
          if (fYaml && fYaml.trim().length > 20) {
            frameSnapshots.push({
              url: frame.url(),
              name: frame.name(),
              snapshot: fYaml,
            });
          }
        } catch {}
      }

      // 4. 動態探索新連結（若有在當前頁面發現同網域的 hash 路由）
      try {
        const foundLinks = await page.evaluate((bUrl) => {
          const res = [];
          document.querySelectorAll('a[href], [role="link"], .el-menu-item').forEach((el) => {
            const href = el.getAttribute('href') || '';
            if (href.startsWith('#/')) {
              const cur = window.location.pathname;
              res.push(`${window.location.origin}${cur}${href}`);
            }
          });
          return res;
        }, BASE_URL);

        for (const fl of foundLinks) {
          if (!visited.has(fl) && !queue.includes(fl)) {
            queue.push(fl);
          }
        }
      } catch {}

      // 5. 儲存單頁結果
      const fileBase = safeFileName(url);
      const yamlPath = path.join(OUT_DIR, `${fileBase}.yaml`);
      const jsonPath = path.join(OUT_DIR, `${fileBase}.json`);

      fs.writeFileSync(yamlPath, ariaSnapshotYaml, 'utf8');

      const pageRecord = {
        url,
        actualUrl: page.url(),
        fileName: fileBase,
        crawledAt: new Date().toISOString(),
        elementCount: elements.length,
        frameCopies: frameSnapshots.length,
        elements,
        frameSnapshots,
      };
      fs.writeFileSync(jsonPath, JSON.stringify(pageRecord, null, 2), 'utf8');

      // 累計到全域字典
      masterDict[url] = {
        url,
        fileName: fileBase,
        elementCount: elements.length,
        ariaSnapshotYaml,
        elements,
      };

      pageSummaryList.push({
        url,
        fileBase,
        elements: elements.length,
        buttons: elements.filter((e) => e.role === 'button').length,
        inputs: elements.filter((e) => e.role === 'textbox' || e.role === 'combobox').length,
      });

      console.log(`  ✅ 成功擷取！互動元件數: ${elements.length} | YAML 大小: ${ariaSnapshotYaml.length} 字元`);
    } catch (err) {
      console.error(`  ❌ 爬取錯誤: ${err.message}`);
    }
  }

  // 寫入聚合總表與字典
  console.log(`\n====================================================`);
  console.log(`📦 正在彙整全系統 ARIA 字典...`);

  fs.writeFileSync(MASTER_DICT_PATH, JSON.stringify(masterDict, null, 2), 'utf8');

  const summaryIndex = {
    targetBaseUrl: BASE_URL,
    totalCrawledPages: pageSummaryList.length,
    generatedAt: new Date().toISOString(),
    pages: pageSummaryList,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify(summaryIndex, null, 2), 'utf8');

  await browser.close();

  console.log(`✨ 完成！共擷取 ${pageSummaryList.length} 個頁面 ARIA 樹。`);
  console.log(`📁 單頁檔案: ${OUT_DIR}`);
  console.log(`📖 聚合字典: ${MASTER_DICT_PATH}`);
  console.log(`====================================================\n`);
}

runCrawler().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
