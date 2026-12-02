// 讀受測系統每個模組左邊導覽列的頁面順序，存成 state/nav_order.json（{ 模組代碼: ['#/頁', ...] }）。
// 辦公室「要測哪幾頁」下拉照這個順序排（scripts/flow/catalog.mjs；11-18 使用者：要照畫面導覽列順序）。
//   node scripts/nav_order.mjs [--module=vms,fwaudit]
// 用 playwright/.auth/agents-admin.json 的登入狀態（過期先跑一次 agents-trial 的 auth.setup）；只讀畫面，不點任何東西。
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { MODULE_CODE } from './module_pages.mjs';

dotenv.config({ quiet: true });
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'state', 'nav_order.json');
const base = (process.env.TEST_BASE_URL || 'http://10.11.233.89/').replace(/\/?$/, '/');
const only = (process.argv.find((a) => a.startsWith('--module=')) || '').slice(9).split(',').filter(Boolean);
const codes = only.length ? only : [...new Set([...Object.values(MODULE_CODE), 'basicsetting'])];

let rec = {};
try { rec = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { /* 第一次 */ }
const b = await chromium.launch();
const c = await b.newContext({ storageState: path.join(ROOT, 'playwright', '.auth', 'agents-admin.json') });
const p = await c.newPage();
for (const code of codes) {
  try {
    await p.goto(`${base}${code}/#/`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('a[href^="#/"]', { timeout: 20000 });
    await p.waitForTimeout(1500);
    // 導覽列的連結照 DOM 順序＝畫面上由上到下（子選單收合時連結也在 DOM 裡）
    const hrefs = await p.$$eval('a[href^="#/"]', (els) => [...new Set(els.map((e) => e.getAttribute('href').split('?')[0]).filter((h) => h.length > 2))]);
    if (hrefs.length) rec[code] = hrefs;
    console.log(`${code}：${hrefs.length} 頁`);
  } catch (e) { console.log(`${code}：讀不到（${e.message.split('\n')[0]}），保留舊的`); }
}
await b.close();
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(rec, null, 2));
console.log(`→ ${path.relative(ROOT, OUT)}`);
