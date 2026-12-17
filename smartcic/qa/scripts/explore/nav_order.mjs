// 讀受測系統上方的模組切換選單＋每個模組左邊導覽列，寫進頁面 metadata 的「選單順序」「選單狀態」（外掛 scripts/page_blocks/選單順序.mjs）。
// 辦公室打開「要測哪幾頁」時在背景跑（scripts/office/office.mjs catalog，30 分鐘最多一次）；下拉照這個順序排（11-18 使用者）。
// 12-16 選單以 .89 為準：選單上有、metadata 沒有的頁建一份（只有模組、頁名、網址，標「新頁面」，探索後補齊）；
// metadata 有、選單上沒有的標「選單沒有」（不刪；12-17 使用者：選單常常在變，不開問題卡問人，又出現在選單上就自動清掉）。
// 12-17 模組也以系統為準（模組清單就是 metadata）：模組切換選單上有、metadata 沒有的模組建首頁（標「新頁面」），接著讀它的左邊選單建頁；
//   範圍外的（config/explore_exclude.txt 整個模組 exclude，例：TGIPWEB管理者、文件中心）不建。
//   node scripts/explore/nav_order.mjs [--module=vms,fwaudit]
// 12-17 起不開瀏覽器：登入後打選單 API（scripts/explore/menu_api.mjs），模組、每個模組的左邊選單一次拿到，2 秒左右（以前一個一個模組打開讀，約一分鐘）。
import fs from 'node:fs';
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
