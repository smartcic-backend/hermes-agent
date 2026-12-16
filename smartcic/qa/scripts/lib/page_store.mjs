// 頁面 metadata（系統知識/頁面/<模組>/<頁名>.json）寫入的唯一出入口：只認 scripts/page_blocks/ 外掛宣告過的區塊，
// 寫完 commit 知識庫、build_pom 重產。
//   寫頁面區塊([{ url: '/gcb/#/CPE', 區塊: { 畫面篩選: 設定 } }], { 原因: '畫面版篩選實測：資產CPE查詢' })
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';
import { metaPages } from './page_meta.mjs';
import { commitKnowledge } from './knowledge_store.mjs';
import { 外掛of } from '../page_blocks/index.mjs';
import { buildPom } from '../pom-gen/build_pom.mjs';

/** 讀一頁：{ file, name, module, url, meta }；沒有回 null */
export function 讀頁面(url, { root = ROOT } = {}) {
  const hit = metaPages({ root }).find((p) => p.url.toLowerCase() === String(url).toLowerCase());
  return hit ? { ...hit, meta: JSON.parse(fs.readFileSync(hit.file, 'utf8')) } : null;
}

/**
 * 改幾頁的幾個區塊（值 undefined＝拿掉這塊），然後 commit 知識庫一次、build_pom 一次。
 * 沒有這頁、有給 新頁: { 模組, 頁名 } 就建一份只有模組、頁名、網址的（.89 選單上新出現的頁，nav_order 寫；探索後 build_metadata 補齊）。
 * 材料包的區塊只有 build_metadata 能寫；例外是人確認「改版」後照新畫面改知識（update_doc），要帶 改版確認: true。回 { 改了: [頁名], 找不到: [url], commit, built }；沒有變動不 commit、不重產。
 * commit／build 可以換（測試用）。
 */
export function 寫頁面區塊(updates, { 原因, root = ROOT, commit = commitKnowledge, build = buildPom, 改版確認 = false } = {}) {
  if (!原因) throw new Error('寫頁面區塊要給原因（知識庫 commit 訊息）');
  for (const u of updates) for (const k of Object.keys(u.區塊)) {
    const x = 外掛of(k);
    if (!x) throw new Error(`metadata 沒有「${k}」這個區塊：先在 scripts/page_blocks/ 加一個外掛`);
    if (x.材料 && !改版確認) throw new Error(`「${k}」是材料包的區塊，只有 build_metadata 能寫`);
  }
  const r = { 改了: [], 找不到: [], commit: '', built: null };
  for (const u of updates) {
    const p = 讀頁面(u.url, { root }) ?? (u.新頁 && 建頁面(u.url, u.新頁, root));
    if (!p) { r.找不到.push(u.url); continue; }
    const before = JSON.stringify(p.meta);
    for (const [k, v] of Object.entries(u.區塊)) { if (v === undefined) delete p.meta[k]; else p.meta[k] = v; }
    if (JSON.stringify(p.meta) === before) continue;
    fs.writeFileSync(p.file, `${JSON.stringify(p.meta, null, 2)}\n`);
    r.改了.push(p.name);
  }
  if (!r.改了.length) return r;
  r.commit = commit(原因, { root });
  r.built = build({ root });
  return r;
}

function 建頁面(url, { 模組, 頁名 }, root) {
  const file = path.join(root, '系統知識', '頁面', 模組, `${頁名.replace(/[\\/:*?"<>|]/g, '_')}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return { file, name: 頁名, module: 模組, url, meta: { 模組, 頁名, 網址: url } };
}

/** build_metadata 用：不是材料包外掛的區塊從舊檔原樣帶著（頁面物件、畫面篩選、選單順序…，以後新加的外掛也是） */
export function 保留非材料區塊(meta, prev) {
  if (!prev) return meta;
  for (const [k, v] of Object.entries(prev)) if (!外掛of(k)?.材料 && meta[k] === undefined) meta[k] = v;
  return meta;
}
