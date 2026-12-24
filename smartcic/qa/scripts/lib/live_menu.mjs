// 線上選單（12-23 使用者：直接線上讀，metadata 只放頁面內容）：有哪些模組、頁面、順序，以受測系統現在的選單為準。
//   nav_order.mjs 讀選單 API → 存快照 state/nav_menu.<主機>.json { at, 主機, 環境, 切換, rec }（一台一份：只存一份的話，.81 切回 .89 還拿 .81 的選單比，該灰的沒灰；12-24）；catalog 列清單時跟 metadata 的頁比一次。
//   以前每次把順序、狀態寫回每一頁的 metadata、commit、重產全部頁面物件：一個檔寫不進去就整個當掉（.112 12-23）。
//   比對規則只有一份：scripts/explore/nav_menu.mjs。人回答過的（已拿掉／確認還在）仍記在 metadata 的「選單狀態」。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, paths } from './paths.mjs';
import { 模組更新, 選單更新 } from '../explore/nav_menu.mjs';
import { 範圍外模組 } from '../explore/module_switcher.mjs';

/** 受測系統 → 顯示用的短名（.89、.81）；不是 IP 就整個網址 */
export function 環境名(url = process.env.TEST_BASE_URL) {
  const base = String(url || 'http://10.11.233.89/').trim().replace(/\/*$/, '/');
  const n = base.match(/\.(\d+)\/$/)?.[1];
  return n ? `.${n}` : base;
}
/** 一台一個檔，用主機名分（環境名只取 IP 最後一段，不同網段會撞） */
export const 主機 = (url = process.env.TEST_BASE_URL) => { try { return new URL(String(url).trim()).host; } catch { return '10.11.233.89'; } };
export const 快照檔 = (root = ROOT, host = 主機()) => path.join(root, path.relative(ROOT, paths.state(`nav_menu.${host.replace(/[^\w.-]+/g, '_')}.json`)));

/** 現在這台受測系統上次讀到的線上選單；這台沒讀過回 null（照 metadata 記的） */
export function 讀快照(root = ROOT) {
  try { const s = JSON.parse(fs.readFileSync(快照檔(root), 'utf8')); return s.切換?.length ? s : null; } catch { return null; }
}

/** 先寫暫存檔再換名：別的程式不會讀到寫一半的 */
export function 存快照(snap, root = ROOT) {
  const f = 快照檔(root, snap.主機);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(`${f}.${process.pid}.tmp`, JSON.stringify(snap));
  fs.renameSync(`${f}.${process.pid}.tmp`, f);
}

/**
 * 把線上選單套到 metadata 的頁上，回新陣列（不改傳進來的）。
 * 線上有、metadata 沒有的頁補一筆 file: ''（還沒有檔，探索後 build_metadata 才建）。
 */
export function 套線上選單(pages, snap, 範圍外 = new Set()) {
  if (!snap) return pages;
  const 名稱of = Object.fromEntries([...snap.切換.map((x) => [x.code, x.name]), ...pages.map((p) => [p.code, p.module])]);
  const rec = Object.fromEntries(Object.entries(snap.rec || {}).filter(([c]) => !範圍外.has(c)));
  const out = pages.map((p) => ({ ...p }));
  const by = new Map(out.map((p) => [p.url.toLowerCase(), p]));
  for (const { url, 新頁, 區塊 } of [...模組更新(pages, snap.切換, 範圍外), ...選單更新(pages, rec, 名稱of)]) {
    const 套 = { order: 區塊.選單順序 ?? null, menu: 區塊.選單狀態 || '' };
    const p = by.get(url.toLowerCase());
    if (p) Object.assign(p, 套);
    else if (新頁) {
      const n = { module: 新頁.模組, name: 新頁.頁名, url, code: url.split('/')[1], layout: '', explored: false, file: '', ...套 };
      out.push(n); by.set(url.toLowerCase(), n);
    }
  }
  // 整個模組線上都沒有：它的頁也都沒有（選單更新 只管讀得到左邊選單的模組）；人回答過的不動
  const 有 = new Set(snap.切換.map((x) => x.code));
  for (const p of out) if (!有.has(p.code) && !範圍外.has(p.code) && !['已拿掉', '確認還在'].includes(p.menu)) Object.assign(p, { order: null, menu: '選單沒有' });
  return out;
}

export const 套快照 = (pages, root = ROOT) => 套線上選單(pages, 讀快照(root), 範圍外模組(root));
