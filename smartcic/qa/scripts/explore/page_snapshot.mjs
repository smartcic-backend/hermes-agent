// 每頁拍一張整頁 aria 快照（唯讀：只開頁、等資料載完，不點任何東西），給 diff_pages.mjs 比更版前後。
// 用法：node scripts/explore/page_snapshot.mjs [輸出資料夾，預設 state/page-snapshots/<今天>] [--workers=3] [--only=ipam]
//   --only＝只拍網址含這段文字的頁（不分大小寫），例如新模組先單獨拍
// 頁面清單：scripts/explore/snapshot_pages.mjs（頁面目錄 ∪ explore_pages.txt，扣範圍外模組）。探索排除的危險頁照拍——這裡只開頁不點（11-24）。
// 檔名跟 crawl_all_aria.mjs 一樣（assetsmanager__confirmRequest.yaml），9/29 那份 state/aria-snapshots 可以直接當舊版比。
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { snapshotPages } from './snapshot_pages.mjs';
import { loadEnv } from '../lib/env.mjs';
import { paths } from '../lib/paths.mjs';
loadEnv();

const args = process.argv.slice(2);
const WORKERS = Number(args.find((a) => a.startsWith('--workers='))?.split('=')[1] ?? 3);
const ONLY = (args.find((a) => a.startsWith('--only='))?.split('=')[1] ?? '').toLowerCase();
const OUT = args.find((a) => !a.startsWith('--')) ?? paths.state('page-snapshots', new Date().toLocaleDateString('sv-SE'));
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');

const pages = await snapshotPages(ONLY);

function fileName(p) {
  const u = new URL(B + p);
  const mod = u.pathname.split('/').filter(Boolean)[0] || 'root';
  const hash = (u.hash || '').replace(/^#\/?/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${mod}__${hash || 'index'}`;
}

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const login = await context.newPage();
await login.goto(B + '/login');
await login.getByRole('textbox', { name: /Account|帳號/i }).fill(process.env.TEST_USERNAME);
await login.getByRole('textbox', { name: /Password|密碼/i }).fill(process.env.TEST_PASSWORD);
await login.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).click();
await login.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit' });
await login.close();

const result = [];
const queue = [...pages];
async function worker() {
  const page = await context.newPage();
  for (let p; (p = queue.shift()); ) {
    const t0 = Date.now();
    const errors = [];
    const onResp = (r) => { if (r.status() >= 400 && ['xhr', 'fetch'].includes(r.request().resourceType())) errors.push(`${r.status()} ${r.url().replace(B, '')}`); };
    page.on('response', onResp);
    try {
      await page.goto('about:blank');
      await page.goto(B + p, { timeout: 30000 });
      await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
      await page.locator('.el-loading-mask').filter({ visible: true }).first().waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(1000);
      if (page.url().includes('/login')) throw new Error('被登出');
      const yaml = await page.locator('body').ariaSnapshot({ timeout: 10000 });
      fs.writeFileSync(path.join(OUT, fileName(p) + '.yaml'), yaml, 'utf8');
      result.push({ page: p, file: fileName(p), ok: true, ms: Date.now() - t0, apiErrors: errors });
      console.log(`✅ ${p}（${((Date.now() - t0) / 1000).toFixed(1)}s）${errors.length ? ' API 錯誤：' + errors.join('、') : ''}`);
    } catch (e) {
      result.push({ page: p, file: fileName(p), ok: false, error: String(e.message).split('\n')[0], apiErrors: errors });
      console.log(`❌ ${p}：${String(e.message).split('\n')[0]}`);
    }
    page.off('response', onResp);
  }
  await page.close();
}
await Promise.all(Array.from({ length: WORKERS }, worker));
await browser.close();
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ base: B, at: new Date().toISOString(), pages: result }, null, 2), 'utf8');
console.log(`完成：${result.filter((r) => r.ok).length}／${result.length} 頁 → ${OUT}`);
