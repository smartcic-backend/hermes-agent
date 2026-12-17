// 模組清單＝頁面 metadata（12-17 使用者：「這份清單就是 metadata」，不另做名單、各程式不寫死）。
//   一個模組＝系統知識/頁面/ 底下有它的頁；名稱＝頁的「模組」，代碼＝網址第一段（/gcb/#/… → gcb）。
//   模組首頁（/<代碼>/#/）的「選單順序」＝系統上方模組切換選單由左到右第幾個（nav_order.mjs 寫）；沒有的排後面、照名字。
//   換到別台（.81）模組比較多：nav_order 讀選單 API（scripts/explore/menu_api.mjs），沒見過的模組建首頁 metadata，這裡就看得到。
import { ROOT } from './paths.mjs';
import { metaPages } from './page_meta.mjs';

const 首頁 = (url) => /^\/[^/]+\/#\/?$/.test(String(url).split('?')[0]);

// 一次要讀全部頁的 metadata；同一份資料夾 5 秒內共用（測試路徑一段一段對資料夾時會連叫好幾次）
const cache = new Map();
const 讀頁 = (root, dir) => {
  const k = `${root}|${dir || ''}`;
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < 5000) return hit.pages;
  const pages = metaPages({ root, ...(dir ? { dir } : {}) });
  cache.set(k, { at: Date.now(), pages });
  return pages;
};

/** [{ 名稱, 代碼, 順序, 狀態 }]，照模組切換選單排；狀態＝首頁的選單狀態（新頁面／選單沒有／已拿掉…，正常＝''） */
export function 模組們({ root = ROOT, dir, pages = 讀頁(root, dir) } = {}) {
  const by = new Map();
  for (const p of pages) {
    if (!p.code) continue;
    const m = by.get(p.code) || { 名稱: p.module, 代碼: p.code, 順序: null, 狀態: '' };
    if (首頁(p.url)) Object.assign(m, { 名稱: p.module, 順序: p.order, 狀態: p.menu });
    by.set(p.code, m);
  }
  return [...by.values()].sort((a, b) => (a.順序 ?? 9999) - (b.順序 ?? 9999) || a.名稱.localeCompare(b.名稱, 'zh-Hant'));
}

/** { 名稱: 代碼 }（以前寫死在 round/module_pages.mjs 的 MODULE_CODE）；人確認拿掉的模組不算 */
export const 模組代碼表 = (opts) => Object.fromEntries(模組們(opts).filter((m) => m.狀態 !== '已拿掉').map((m) => [m.名稱, m.代碼]));

/** 代碼 → 名稱；metadata 沒有回 '' */
export const 模組名稱of = (代碼, opts) => 模組們(opts).find((m) => m.代碼 === 代碼)?.名稱 || '';

// 測試資料夾（tests/specs/_api|_flow/<資料夾>）跟模組名稱同名；IPAM 固網、行網共用一個 IPAM 資料夾（檔名分固網／行網），鎖用 ipamFixed
export const 測試資料夾of = (名稱) => (/^IPAM/.test(名稱) ? 'IPAM' : 名稱);
export const 代碼of測試資料夾 = (資料夾, opts) => (資料夾 === 'IPAM' || /^IPAM/.test(資料夾) ? 'ipamFixed' : 模組代碼表(opts)[資料夾] || '');
