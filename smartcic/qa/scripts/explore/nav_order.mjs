// 讀受測系統每個模組左邊導覽列的頁面順序，寫進每頁 metadata 的「選單順序」（系統知識/頁面/<模組>/<頁>.json；12-15 起，以前存 state/nav_order.json）。
// 辦公室「要測哪幾頁」下拉照這個順序排（scripts/flow/catalog.mjs；11-18 使用者：要照畫面導覽列順序）。
//   node scripts/explore/nav_order.mjs [--module=vms,fwaudit]
// 用 playwright/.auth/agents-admin.json 的登入狀態（過期先跑一次 agents-trial 的 auth.setup）；只讀畫面，不點任何東西。
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { MODULE_CODE } from '../round/module_pages.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { commitKnowledge } from '../lib/knowledge_store.mjs';

loadEnv();
const base = (process.env.TEST_BASE_URL || 'http://10.11.233.89/').replace(/\/?$/, '/');
const only = (process.argv.find((a) => a.startsWith('--module=')) || '').slice(9).split(',').filter(Boolean);
const codes = only.length ? only : [...new Set([...Object.values(MODULE_CODE), 'basicsetting'])];

const rec = {};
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
// 寫進 metadata：導覽列有的頁記第幾個；沒在導覽列的頁拿掉舊值（排到後面）；讀不到的模組不動
let changed = 0;
for (const pg of metaPages()) {
  if (!rec[pg.code]) continue;
  const i = rec[pg.code].indexOf(pg.url.slice(pg.code.length + 2).split('?')[0]);
  const j = JSON.parse(fs.readFileSync(pg.file, 'utf8'));
  const want = i < 0 ? undefined : i;
  if (j.選單順序 === want) continue;
  if (want === undefined) delete j.選單順序; else j.選單順序 = want;
  fs.writeFileSync(pg.file, `${JSON.stringify(j, null, 2)}\n`);
  changed++;
}
const sha = changed ? commitKnowledge(`nav_order：更新選單順序 ${Object.keys(rec).join('、')}（${changed} 頁）`) : '';
console.log(`→ 頁面 metadata 選單順序：改了 ${changed} 頁${sha ? `（知識庫 ${sha}）` : ''}`);
