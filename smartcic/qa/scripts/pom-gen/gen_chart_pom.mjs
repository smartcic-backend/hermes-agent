/**
 * 圖表型頁面的 Page Object 產生器（對應 pom/lib/ChartPage.ts；列表頁用 gen_pom.mjs）
 *
 * 不呼叫 AI 模型，也不猜：實際打開頁面看有什麼，只為「真的看到的東西」產生設定和冒煙測試。
 *   - 下拉：.el-form-item 標籤底下有 el-select／el-cascader 的（選擇作業系統、選擇部門、資產盤點）
 *   - 一進來沒有圖表、又有下拉 → 先選第一個選項再看（作業系統部門分析、部門作業系統分析要先選）
 *   - 資料 API：圖表畫出來前打的 dep-stats/…（排除 -export）或 agg-query
 *   - 層級（部門查閱）：有「集團」按鈕才算可以往下鑽
 *   - 圖表功能選單：有 .highcharts-contextbutton 才測
 *   - 下載按鈕：文字是「下載…」的按鈕（寄送郵件、郵件通知設定會寫入／寄信，不測）
 *
 * 輸入：pom/_chart_pages.tsv（網址<TAB>頁名[<TAB>期間]）
 *   期間＝進頁面後要先選的期間選項文字（例如「第1季(1Q)」），人提供的前提，產生器不猜
 *   （2026-10-13 弱點管理 › 資產弱點Dashboard：預設本季無資料，使用者說要先點第一季）
 * 輸出：pom/models/charts/<頁名>.json、pom/pages/<頁名>頁.ts、tests/specs/_pom_smoke/<頁名>.smoke.spec.ts
 *   （模型放 charts/ 子資料夾：後端篩選測試讀 pom/models/*.json，圖表頁不該被當成列表頁）
 * 用法：node scripts/pom-gen/gen_chart_pom.mjs [--only=頁名]
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { loadEnv } from '../lib/env.mjs';
import { ROOT } from '../lib/paths.mjs';

loadEnv();
const BASE = (process.env.TEST_BASE_URL || '').replace(/\/$/, '');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const list = fs
  .readFileSync(path.join(ROOT, 'pom', '_chart_pages.tsv'), 'utf8')
  // PowerShell 的 Out-File -Encoding utf8 會在檔頭加 BOM，第一頁的網址就變成「%EF%BB%BF/assetsmanager/…」，
  // 打開的是空白頁（2026-10-05 踩到）。讀檔時去掉。
  .replace(new RegExp('^' + String.fromCharCode(0xfeff)), '')
  .split(/\r?\n/)
  .filter(Boolean)
  .map((l) => l.split('\t'))
  .filter(([, n]) => !ONLY || n === ONLY);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await page.goto(`${BASE}/login`);
await page.getByRole('textbox', { name: /Account|帳號/i }).fill(process.env.TEST_USERNAME || '');
await page.getByRole('textbox', { name: /Password|密碼/i }).fill(process.env.TEST_PASSWORD || '');
await page.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).first().click();
await page.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit', timeout: 30000 });
await page.waitForTimeout(4000);

const fileSafe = (s) => s.replace(/[\\/:*?"<>|]/g, '_');
const ident = (s) => s.replace(/[^\p{L}\p{N}_$]/gu, '_');
const q = (s) => JSON.stringify(s);

for (const [route, name, period] of list) {
  const apis = [];
  const onResp = (r) => {
    const t = r.request().resourceType();
    const p = new URL(r.url()).pathname;
    if ((t === 'xhr' || t === 'fetch') && /dep-stats\/|agg-query\//.test(p) && !/-export\//.test(p)) apis.push(p);
  };
  page.on('response', onResp);
  await page.goto(`${BASE}${route}`);
  await page.waitForTimeout(6000);
  if (period) {
    await page.locator('.TimeRange_value').filter({ visible: true }).first().click();
    await page.locator('.el-radio').filter({ visible: true }).filter({ hasText: period }).first().click();
    await page.waitForTimeout(6000);
    await page.keyboard.press('Escape');
  }
  const selects = await page.evaluate(() =>
    [...document.querySelectorAll('.el-form-item')]
      .filter((f) => f.getBoundingClientRect().width > 0 && f.querySelector('.el-select, .el-cascader') && !f.closest('aside, header, .el-dialog'))
      .map((f) => (f.querySelector('.el-form-item__label')?.textContent || '').trim())
      .filter(Boolean),
  );
  const charts0 = await page.locator('.highcharts-container').filter({ visible: true }).count();
  let needSelect = false;
  if (!charts0 && selects.length) {
    needSelect = true;
    const sel = page.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: selects[0] }) }).locator('.el-select, .el-cascader').first();
    await sel.click();
    await page.locator('.el-select-dropdown__item, .el-cascader-node').filter({ visible: true }).first().click();
    await page.waitForTimeout(6000);
  }
  page.off('response', onResp);
  const info = await page.evaluate(() => {
    const vis = (e) => e.getBoundingClientRect().width > 0;
    const charts = [...document.querySelectorAll('.highcharts-container')].filter(vis);
    return {
      charts: charts.length,
      contextMenu: charts.some((c) => c.querySelector('.highcharts-contextbutton')),
      // 有 X 軸的圖才有分類、能縮放（圓餅圖沒有；各項表單分析前 3 張是圓餅圖）
      bar: charts.some((c) => c.querySelector('.highcharts-xaxis-labels') && c.querySelector('.highcharts-plot-background')),
      drill: [...document.querySelectorAll('button')].some((b) => vis(b) && b.textContent.trim() === '集團'),
      downloads: [...new Set([...document.querySelectorAll('button')].filter((b) => vis(b) && !b.closest('aside, header')).map((b) => b.textContent.trim()).filter((t) => /^下載/.test(t)))],
    };
  });
  const dataApi = [...new Set(apis)].sort((a, b) => Number(/agg-query/.test(a)) - Number(/agg-query/.test(b)))[0] || null;
  const model = { name, page: route, generatedAt: new Date().toISOString(), dataApi, selects, needSelect, ...(period ? { period } : {}), ...info };

  const base = fileSafe(name);
  const ID = ident(name);
  fs.mkdirSync(path.join(ROOT, 'pom', 'models', 'charts'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'pom', 'models', 'charts', `${base}.json`), JSON.stringify(model, null, 2), 'utf8');

  const cfg = { path: route, ...(dataApi ? { dataApi } : {}), ...(selects.length ? { selects } : {}), ...(info.downloads.length ? { downloads: info.downloads } : {}), ...(needSelect ? { needSelect } : {}), ...(period ? { period } : {}) };
  fs.writeFileSync(
    path.join(ROOT, 'pom', 'pages', `${base}頁.ts`),
    `// 由 scripts/pom-gen/gen_chart_pom.mjs 產生（${model.generatedAt.slice(0, 10)}）。要改請改產生器再重產，不要手改這個檔。
// 實際打開頁面看到的：圖表 ${info.charts} 張、${period ? `要先選期間「${period}」才有圖表、` : ''}${needSelect ? '要先選下拉才有圖表、' : ''}${info.drill ? '可以點長條往下鑽（有「集團」層級）、' : ''}${info.contextMenu ? '有圖表功能選單、' : ''}下拉 ${selects.length} 個、下載按鈕 ${info.downloads.length} 個。
import type { Page } from '@playwright/test';
import { ChartPage, type ChartPageConfig } from '../../lib/ChartPage';

export const ${ID}設定: ChartPageConfig = ${JSON.stringify(cfg, null, 2)};

export class ${ID}頁 extends ChartPage {
  constructor(page: Page) {
    super(page, ${ID}設定);
  }
}
`,
    'utf8',
  );

  const steps = [];
  if (selects.length)
    steps.push(`    await test.step(${q(`下拉「${selects[0]}」：讀選項、換選一個`)}, async () => {
      const opts = await p.讀取下拉選項(${q(selects[0])});
      expect(opts.length).toBeGreaterThan(0);
      // 選一個跟目前不同的，才真的會重畫圖表
      const cur = await p.目前選擇(${q(selects[0])});
      await p.選擇(${q(selects[0])}, opts.find((o) => o !== cur) ?? opts[0]);
      expect(await p.圖表數()).toBeGreaterThan(0);
    });`);
  if (info.charts)
    steps.push(`    await test.step(${q(info.bar ? '讀圖表：張數、長條圖的分類' : '讀圖表：張數')}, async () => {
      expect(await p.圖表數()).toBeGreaterThan(0);${info.bar ? `
      expect((await p.讀取長條圖()).categories.length).toBeGreaterThan(0);` : ''}
    });`);
  if (info.drill)
    steps.push(`    await test.step('部門查閱：點長條往下一層、再回到集團', async () => {
      const before = await p.讀取層級();
      await p.點長條(await p.最高長條的分類());
      expect((await p.讀取層級()).length).toBeGreaterThan(before.length);
      await p.回到層級('集團');
      expect(await p.讀取層級()).toEqual(before);
    });`);
  if (info.bar)
    steps.push(`    await test.step('圖表縮放：拖曳後出現「回復原本大小」、按了恢復', async () => {
      await p.縮放();
      await expect(p.回復按鈕()).toBeVisible();
      await p.回復原本大小();
      await expect(p.回復按鈕()).toBeHidden();
    });`);
  if (info.contextMenu)
    steps.push(`    await test.step('圖表功能選單：打得開、有選項', async () => {
      expect((await p.打開圖表選單()).length).toBeGreaterThan(0);
      await p.關閉圖表選單();
    });`);
  const dl = info.downloads.map((b) => `    await test.step(${q(b)}, async () => {
      const d = await p.下載(${q(b)});
      expect(d.suggestedFilename()).not.toBe('');
    });`);
  fs.writeFileSync(
    path.join(ROOT, 'tests', 'specs', '_pom_smoke', `${base}.smoke.spec.ts`),
    `// 由 scripts/pom-gen/gen_chart_pom.mjs 產生：${ID}頁 的冒煙測試，每個唯讀操作實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「操作做得到、讀得到值」，不檢查數字對錯。寄送郵件／郵件通知設定會寄信或改設定，不測。
import { test, expect } from '@playwright/test';
import { ${ID}頁 } from '../../../../pom/pages/${base}頁';

test.describe('${ID}頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('圖表操作', async ({ page }) => {
    const p = new ${ID}頁(page);
    await p.開啟();
${steps.join('\n')}
  });
${dl.length ? `
  test('下載', async ({ page }) => {
    const p = new ${ID}頁(page);
    await p.開啟();
${dl.join('\n')}
  });
` : ''}});
`,
    'utf8',
  );
  console.log(`✅ ${name}：圖表 ${info.charts}、資料 API ${dataApi || '（沒看到）'}、下拉 [${selects.join('、')}]${needSelect ? '（要先選）' : ''}、層級 ${info.drill ? '有' : '無'}、選單 ${info.contextMenu ? '有' : '無'}、下載 [${info.downloads.join('、')}]`);
}
await browser.close();
