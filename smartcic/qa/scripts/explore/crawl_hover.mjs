// hover 探索（唯讀）：把滑鼠移到「移上去才會出現東西」的地方，記下提示文字、hover 下拉選單的選項。
// 只移動滑鼠：不點擊、不輸入、不按鍵。hover 期間送出的非 GET 請求會列出來（查詢類 POST 也會列，人看一下）。
// 依據：專案管理/契約_hover探索.md
// 用法：node scripts/explore/crawl_hover.mjs [--only=網址片段] [--out=資料夾]（預設 state/hover-snapshots/<今天>）
// 頁面清單、檔名規則同 page_snapshot.mjs，方便更版前後比較。
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from '../lib/env.mjs';
import { paths } from '../lib/paths.mjs';
loadEnv();

const args = process.argv.slice(2);
const ONLY = (args.find((a) => a.startsWith('--only='))?.split('=')[1] ?? '').toLowerCase();
const OUT = args.find((a) => a.startsWith('--out='))?.split('=')[1] ?? paths.state('hover-snapshots', new Date().toLocaleDateString('sv-SE'));
const MAX_PER_PAGE = 60;
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');

const pages = fs.readFileSync('config/explore_pages.txt', 'utf8').split(/\r?\n/)
  .map((l) => l.replace(/^#\s*/, '').split(/\s/)[0])
  .filter((l) => l.startsWith('/') && l.includes('#'))
  .filter((l) => !ONLY || l.toLowerCase().includes(ONLY));
const fileName = (p) => {
  const u = new URL(B + p);
  const mod = u.pathname.split('/').filter(Boolean)[0] || 'root';
  return `${mod}__${(u.hash || '').replace(/^#\/?/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'index'}`;
};

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto(B + '/login');
await page.getByRole('textbox', { name: /Account|帳號/i }).fill(process.env.TEST_USERNAME);
await page.getByRole('textbox', { name: /Password|密碼/i }).fill(process.env.TEST_PASSWORD);
await page.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).click();
await page.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit' });

let hovering = false;
const writes = [];
page.on('request', (r) => { if (hovering && !['GET', 'HEAD', 'OPTIONS'].includes(r.method())) writes.push(`${r.method()} ${r.url().replace(B, '')}`); });

const TIP = '[role="tooltip"]:visible, .el-popper.is-dark:visible, .el-popper.is-light:visible';
const sum = { 頁: 0, 讀到提示: 0, 沒有提示: 0, 下拉選單: 0, hover失敗: 0, 開頁失敗: [] };

for (const p of pages) {
  try {
    await page.goto(B + p);
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(800);
  } catch { sum.開頁失敗.push(p); continue; }

  // 找觸發點：表格只取第一列（同一欄每列一樣），同位置＋同圖示＋同文字只留一個
  const { cands, titles } = await page.evaluate((max) => {
    const root = document.querySelector('.mainContent, .main-content, main') || document.body;
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    // 換頁只換 # 後面、不整頁重載，上一頁的標記可能還在，先清掉免得編號撞到
    document.querySelectorAll('[data-hover-crawl]').forEach((e) => e.removeAttribute('data-hover-crawl'));
    const seen = new Set(); const cands = [];
    for (const e of root.querySelectorAll('.el-tooltip__trigger, .el-dropdown')) {
      if (!vis(e) || cands.length >= max) continue;
      if (e.closest('.el-pagination, [class*="pagination"], [class*="Pagination"]')) continue; // 分頁器的提示是雜訊
      const tr = e.closest('.el-table__body tr');
      let where = '頁面';
      if (tr) {
        if ([...tr.parentElement.children].indexOf(tr) > 0) continue;
        const td = e.closest('td');
        where = `表格第一列第 ${[...tr.children].indexOf(td) + 1} 欄`;
      } else if (e.closest('.el-table__header-wrapper')) where = '表頭';
      const icon = (e.querySelector('i, svg')?.getAttribute('class') || '').trim().slice(0, 80);
      const text = (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      const key = `${where}|${icon}|${text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      e.setAttribute('data-hover-crawl', String(cands.length));
      cands.push({ kind: e.classList.contains('el-dropdown') ? '下拉選單' : '提示框', where, icon, text });
    }
    const titles = [...root.querySelectorAll('[title]')].filter((e) => vis(e) && e.getAttribute('title').trim())
      .map((e) => ({ text: (e.innerText || '').trim().slice(0, 40), title: e.getAttribute('title').trim() }));
    return { cands, titles };
  }, MAX_PER_PAGE);

  hovering = true;
  for (const [i, c] of cands.entries()) {
    const el = page.locator(`[data-hover-crawl="${i}"]`);
    try {
      await el.hover({ timeout: 3000 });
      await page.waitForTimeout(500);
      if (c.kind === '下拉選單') {
        c.items = (await page.locator('.el-dropdown-menu:visible .el-dropdown-menu__item').allInnerTexts()).map((s) => s.trim());
        if (!c.items.length) c.note = '移上去沒展開，可能要點擊才會開（本程式不點）';
        sum.下拉選單++;
      } else {
        c.tooltip = [...new Set((await page.locator(TIP).allInnerTexts()).map((s) => s.trim()).filter(Boolean))].join(' / ');
        c.tooltip ? sum.讀到提示++ : sum.沒有提示++;
      }
    } catch { c.error = 'hover 失敗'; sum.hover失敗++; }
    await page.mouse.move(0, 0);
    await page.locator(TIP).first().waitFor({ state: 'hidden', timeout: 1500 }).catch(() => {});
  }
  await page.waitForTimeout(1000); // 晚一點才送出的請求也要算進 hover 期間
  hovering = false;

  sum.頁++;
  fs.writeFileSync(path.join(OUT, `${fileName(p)}.json`), JSON.stringify({ page: p, hover: cands, title: titles }, null, 2));
  console.log(`${p.padEnd(50)} 觸發點 ${cands.length}、title ${titles.length}`);
}
await browser.close();

console.log(`\n${JSON.stringify(sum)}`);
console.log(writes.length ? `⚠ hover 期間送出的非 GET 請求（${writes.length}）：\n  ${[...new Set(writes)].join('\n  ')}` : '✓ hover 期間沒有送出任何非 GET 請求');
console.log(`輸出：${OUT}`);
