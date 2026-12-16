// 讀受測系統每個模組左邊導覽列，寫進頁面 metadata 的「選單順序」「選單狀態」（外掛 scripts/page_blocks/選單順序.mjs）。
// 辦公室打開「要測哪幾頁」時在背景跑（scripts/office/office.mjs catalog，30 分鐘最多一次）；下拉照這個順序排（11-18 使用者）。
// 12-16 選單以 .89 為準：選單上有、metadata 沒有的頁建一份（只有模組、頁名、網址，標「新頁面」，探索後補齊）；
// metadata 有、選單上沒有的標「選單沒有」（不刪，要人確認）。
//   node scripts/explore/nav_order.mjs [--module=vms,fwaudit]
// 用 playwright/.auth/agents-admin.json 的登入狀態（過期先跑一次 agents-trial 的 auth.setup）；只讀畫面，不點任何東西。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { MODULE_CODE } from '../round/module_pages.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { 寫頁面區塊 } from '../lib/page_store.mjs';
import { 選單更新 } from './nav_menu.mjs';

loadEnv();
const base = (process.env.TEST_BASE_URL || 'http://10.11.233.89/').replace(/\/?$/, '/');
const only = (process.argv.find((a) => a.startsWith('--module=')) || '').slice(9).split(',').filter(Boolean);
const 模組of = { ...Object.fromEntries(Object.entries(MODULE_CODE).map(([k, v]) => [v, k])), basicsetting: '系統設定' };
const codes = only.length ? only : Object.keys(模組of);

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
    const links = await p.$$eval('a[href^="#/"]', (els) => els.map((e) => ({ href: e.getAttribute('href').split('?')[0], name: (e.textContent || '').replace(/\s+/g, ' ').trim() })).filter((x) => x.href.length > 2));
    const seen = new Map();
    for (const x of links) if (!seen.has(x.href)) seen.set(x.href, x.name);
    if (seen.size) rec[code] = [...seen].map(([href, name]) => ({ href, name }));
    console.log(`${code}：${seen.size} 頁`);
  } catch (e) { console.log(`${code}：讀不到（${e.message.split('\n')[0]}），保留舊的`); }
}
await b.close();
// 寫進 metadata（經 page_store：沒變的頁跳過；有變才 commit、重產）；讀不到的模組不動
const before = metaPages();
const w = Object.keys(rec).length ? 寫頁面區塊(選單更新(before, rec, 模組of), { 原因: `nav_order：更新選單 ${Object.keys(rec).join('、')}` }) : { 改了: [] };
console.log(`→ 頁面 metadata 選單：改了 ${w.改了.length} 頁${w.commit ? `（知識庫 ${w.commit}）` : ''}`);
// 「選單沒有」的頁開卡問人：每次都送，同一頁還在等回覆的卡不會重開（question_card 照查重鍵 選單沒有:<網址> 擋）
const after = metaPages();
for (const pg of after.filter((x) => x.menu === '選單沒有')) {
  spawnSync(process.execPath, ['scripts/jobs/question_card.mjs', 'open', '--type=判斷', '--who=使用者', `--module=${pg.module}`, `--page=${pg.name}`, `--key=選單沒有:${pg.url}`,
    `--question=${pg.module} › ${pg.name}（${pg.url}）已經不在 .89 左邊選單上。這頁拿掉了、改名了，還是還在？`,
    '--why=辦公室讀 .89 選單時發現的（scripts/explore/nav_order.mjs）。改名的話新網址會以「新頁面」出現在選單上',
    '--blocks=辦公室「要測哪幾頁」清單（這頁照舊列著）', '--options=拿掉了（之後不列、不測）|改名了（舊的不列，測新頁面）|還在（標錯了，照舊）', '--fallback=照舊列著，標「.89 找不到」'], { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 120000 });
}
const n = (k) => after.filter((x) => x.menu === k).length;
const 讀到 = Object.keys(rec).length;
fs.writeFileSync(paths.state('nav_sync.json'), JSON.stringify({ at: Date.now(), running: false, ok: 讀到 === codes.length,
  msg: 讀到 ? (讀到 < codes.length ? `有 ${codes.length - 讀到} 個模組讀不到 .89 選單` : '') : '沒辦法跟 .89 對（登入過期或 .89 連不上）', 新頁面: n('新頁面'), 選單沒有: n('選單沒有') }));
