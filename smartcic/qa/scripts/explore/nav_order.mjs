// 讀受測系統上方的模組切換選單＋每個模組左邊導覽列 → 存快照 state/nav_menu.<主機>.json（lib/live_menu.mjs；catalog 列清單時跟 metadata 比）。
// 辦公室打開「要測哪幾頁」時在背景跑（scripts/office/office.mjs，5 分鐘最多一次）；清單照這個順序排。
// 線上有、metadata 沒有＝「新頁面」；metadata 有、線上沒有＝「選單沒有」（畫面灰掉）。12-23 起不寫 metadata、不 commit、不重產頁面物件。
// 範圍外的（config/explore_exclude.txt 整個模組 exclude，例：TGIPWEB管理者、文件中心）不列。
//   node scripts/explore/nav_order.mjs [--module=vms,fwaudit]
// 12-17 起不開瀏覽器：登入後打選單 API（scripts/explore/menu_api.mjs），模組、每個模組的左邊選單一次拿到，2 秒左右（以前一個一個模組打開讀，約一分鐘）。
import fs from 'node:fs';
import { ROOT, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { 環境名, 主機, 讀快照, 存快照, 套快照 } from '../lib/live_menu.mjs';
import { 範圍外模組 } from './module_switcher.mjs';
import { 讀系統選單 } from './menu_api.mjs';
import { 模組們 } from '../lib/modules.mjs';

loadEnv();
const base = (process.env.TEST_BASE_URL || 'http://10.11.233.89/').replace(/\/?$/, '/');
const 環境 = 環境名(base); // 卡片上寫哪台（.89、.81）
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
  fs.writeFileSync(paths.state('nav_sync.json'), JSON.stringify({ at: Date.now(), running: false, ok: false, 主機: 主機(base), 環境, msg: `讀不到 ${環境} 選單（${錯誤}）` }));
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
// 存成快照，不寫 metadata、不重產（12-23 使用者：直接線上讀）。--module 只讀幾個模組時只換那幾個
const 舊 = only.length ? 讀快照() : null;
存快照({ at: Date.now(), 主機: 主機(base), 環境, 切換, rec: { ...(舊?.rec || {}), ...rec } });
const after = 套快照(before);
const 是首頁 = (u) => /^\/[^/]+\/#\/?$/.test(u.split('?')[0]);
const n = (k) => after.filter((x) => x.menu === k).length;
console.log(`→ 跟 metadata 比：新頁面 ${n('新頁面')}、線上沒有 ${n('選單沒有')}`);
fs.writeFileSync(paths.state('nav_sync.json'), JSON.stringify({ at: Date.now(), running: false, ok: true, msg: '', 主機: 主機(base), 環境, 秒: Math.round((Date.now() - t0) / 100) / 10, 新頁面: n('新頁面'), 選單沒有: n('選單沒有'),
  新模組: after.filter((x) => x.menu === '新頁面' && 是首頁(x.url)).length }));
