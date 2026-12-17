// 讀受測系統上方的模組切換選單＋每個模組左邊導覽列，寫進頁面 metadata 的「選單順序」「選單狀態」（外掛 scripts/page_blocks/選單順序.mjs）。
// 辦公室打開「要測哪幾頁」時在背景跑（scripts/office/office.mjs catalog，30 分鐘最多一次）；下拉照這個順序排（11-18 使用者）。
// 12-16 選單以 .89 為準：選單上有、metadata 沒有的頁建一份（只有模組、頁名、網址，標「新頁面」，探索後補齊）；
// metadata 有、選單上沒有的標「選單沒有」（不刪，要人確認）。
// 12-17 模組也以系統為準（模組清單就是 metadata）：模組切換選單上有、metadata 沒有的模組建首頁（標「新頁面」），接著讀它的左邊選單建頁；
//   範圍外的（config/explore_exclude.txt 整個模組 exclude，例：TGIPWEB管理者、文件中心）不建。
//   node scripts/explore/nav_order.mjs [--module=vms,fwaudit]
// 12-17 起不開瀏覽器：登入後打選單 API（scripts/explore/menu_api.mjs），模組、每個模組的左邊選單一次拿到，2 秒左右（以前一個一個模組打開讀，約一分鐘）。
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { ROOT, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { 寫頁面區塊 } from '../lib/page_store.mjs';
import { 模組更新, 選單更新 } from './nav_menu.mjs';
import { 範圍外模組 } from './module_switcher.mjs';
import { 讀系統選單 } from './menu_api.mjs';
import { 模組們 } from '../lib/modules.mjs';

loadEnv();
const base = (process.env.TEST_BASE_URL || 'http://10.11.233.89/').replace(/\/?$/, '/');
const 環境 = base.match(/\.(\d+)\/?$/)?.[1] ? `.${base.match(/\.(\d+)\/?$/)[1]}` : base; // 卡片上寫哪台（.89、.81）
const only = (process.argv.find((a) => a.startsWith('--module=')) || '').slice(9).split(',').filter(Boolean);
const before = metaPages();
const 已知 = 模組們({ pages: before });
const 範圍外 = 範圍外模組(ROOT);
const t0 = Date.now();

let 選單 = null;
let 錯誤 = '';
try { 選單 = await 讀系統選單({ base, username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD }); } catch (e) { 錯誤 = e.message; }
if (!選單) {
  console.log(`讀不到 ${環境} 選單：${錯誤}`);
  fs.writeFileSync(paths.state('nav_sync.json'), JSON.stringify({ at: Date.now(), running: false, ok: false, msg: `讀不到 ${環境} 選單（${錯誤}）` }));
  process.exit(1);
}
const 切換 = 選單.切換;
console.log(`模組切換選單：${切換.map((x) => x.name + (範圍外.has(x.code) ? '（範圍外）' : '')).join('、')}${選單.沒授權.length ? `；帳號沒授權（不建）：${選單.沒授權.map((x) => x.name).join('、')}` : ''}`);
// 模組名稱：metadata 有的照 metadata，新模組用選單上的名稱
const 模組of = { ...Object.fromEntries(切換.map((x) => [x.code, x.name])), ...Object.fromEntries(已知.map((m) => [m.代碼, m.名稱])) };
const codes = only.length ? only : 切換.map((x) => x.code).filter((x) => !範圍外.has(x));
// 左邊選單沒有頁的模組（戰情中心這種整頁看板）不在 rec 裡＝不動它的頁
const rec = Object.fromEntries(codes.filter((c) => 選單.rec[c]).map((c) => [c, 選單.rec[c]]));
for (const c of codes) console.log(`${模組of[c] || c}（${c}）：${rec[c] ? `${rec[c].length} 頁` : '左邊選單沒有頁'}`);
// 寫進 metadata（經 page_store：沒變的頁跳過；有變才 commit、重產）；讀不到的模組不動。--module 只讀幾個模組時不動模組切換選單那塊（沒讀全部，不能判斷誰不見）
const updates = [...(only.length ? [] : 模組更新(before, 切換, 範圍外)), ...選單更新(before, rec, 模組of)];
const w = updates.length ? 寫頁面區塊(updates, { 原因: `nav_order：更新選單 ${[...(切換.length && !only.length ? ['模組切換選單'] : []), ...Object.keys(rec)].join('、')}` }) : { 改了: [] };
console.log(`→ 頁面 metadata 選單：改了 ${w.改了.length} 頁${w.commit ? `（知識庫 ${w.commit}）` : ''}`);
const after = metaPages();
const 是首頁 = (u) => /^\/[^/]+\/#\/?$/.test(u.split('?')[0]);
const n = (k) => after.filter((x) => x.menu === k).length;
fs.writeFileSync(paths.state('nav_sync.json'), JSON.stringify({ at: Date.now(), running: false, ok: true, msg: '', 環境, 秒: Math.round((Date.now() - t0) / 100) / 10, 新頁面: n('新頁面'), 選單沒有: n('選單沒有'),
  新模組: after.filter((x) => x.menu === '新頁面' && 是首頁(x.url)).length }));
// 「選單沒有」的頁開卡問人（選單結果先寫好、畫面先更新，卡片後面慢慢開：一張要問一次 Notion，18 張十幾秒）：每次都送，同一頁還在等回覆的卡不會重開（question_card 照查重鍵 選單沒有:<網址> 擋）
for (const pg of after.filter((x) => x.menu === '選單沒有')) {
  // 模組首頁＝整個模組不在上方模組切換選單（12-17）
  const q = 是首頁(pg.url)
    ? [`--question=模組「${pg.module}」（${pg.url}）已經不在 ${環境} 上方的模組切換選單上。這個模組拿掉了、改名了，還是還在？`, '--options=拿掉了（整個模組之後不列、不測）|改名了（舊的不列，測新模組）|還在（標錯了，照舊）']
    : [`--question=${pg.module} › ${pg.name}（${pg.url}）已經不在 ${環境} 左邊選單上。這頁拿掉了、改名了，還是還在？`, '--options=拿掉了（之後不列、不測）|改名了（舊的不列，測新頁面）|還在（標錯了，照舊）'];
  spawnSync(process.execPath, ['scripts/jobs/question_card.mjs', 'open', '--type=判斷', '--who=使用者', `--module=${pg.module}`, `--page=${pg.name}`, `--key=選單沒有:${pg.url}`,
    q[0],
    `--why=辦公室讀 ${環境} 選單時發現的（scripts/explore/nav_order.mjs）。改名的話新網址會以「新頁面」出現在選單上`,
    '--blocks=辦公室「要測哪幾頁」清單（這頁照舊列著）', q[1], '--fallback=照舊列著，標「選單上找不到」'], { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 120000 });
}
