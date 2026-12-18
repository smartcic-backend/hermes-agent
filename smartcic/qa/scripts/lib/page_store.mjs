// 頁面 metadata（系統知識/頁面/<模組>/<頁名>.json）寫入的唯一出入口：只認 scripts/page_blocks/ 外掛宣告過的區塊，
// 寫完 commit 知識庫、build_pom 重產。
//   寫頁面區塊([{ url: '/gcb/#/CPE', 區塊: { 畫面篩選: 設定 } }], { 原因: '畫面版篩選實測：資產CPE查詢' })
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';
import { metaPages } from './page_meta.mjs';
import { forget } from './read_cache.mjs';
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
  // 全部頁讀一次、照網址查（12-17：以前每一筆都重讀全部 metadata，容器掛 Windows 資料夾讀一次 2 秒，nav_order 60 幾筆要兩分鐘）
  const 頁 = new Map(metaPages({ root }).map((p) => [p.url.toLowerCase(), p]));
  const 讀 = (url) => { const hit = 頁.get(String(url).toLowerCase()); return hit ? { ...hit, meta: JSON.parse(fs.readFileSync(hit.file, 'utf8')) } : null; };
  for (const u of updates) {
    const p = 讀(u.url) ?? (u.新頁 && 建頁面(u.url, u.新頁, root));
    if (!p) { r.找不到.push(u.url); continue; }
    const before = JSON.stringify(p.meta);
    for (const [k, v] of Object.entries(u.區塊)) { if (v === undefined) delete p.meta[k]; else p.meta[k] = v; }
    if (JSON.stringify(p.meta) === before) continue;
    fs.writeFileSync(p.file, `${JSON.stringify(p.meta, null, 2)}\n`);
    forget('metaPages', 'catalog');
    頁.set(String(p.url).toLowerCase(), { file: p.file, name: p.name, module: p.module, url: p.url });
    r.改了.push(p.name);
  }
  if (!r.改了.length) return r;
  r.commit = commit(原因, { root });
  r.built = build({ root });
  return r;
}

// 檔名＝頁名；同模組已經有同名的檔、是別的網址的（12-17 .81 實測：標籤管理 換網址 tagmanager → tagsmanage，
//   新頁蓋掉了舊頁探索過的整份 metadata）→ 檔名後面加網址最後一段，不蓋別頁
function 建頁面(url, { 模組, 頁名 }, root) {
  const safe = (s) => s.replace(/[\\/:*?"<>|]/g, '_');
  const dir = path.join(root, '系統知識', '頁面', 模組);
  const 別頁的 = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')).網址 !== url; } catch { return fs.existsSync(f); } };
  let file = path.join(dir, `${safe(頁名)}.json`);
  if (別頁的(file)) file = path.join(dir, `${safe(頁名)}（${safe(url.split('#')[1] || url).replace(/^_+/, '')}）.json`);
  fs.mkdirSync(dir, { recursive: true });
  return { file, name: 頁名, module: 模組, url, meta: { 模組, 頁名, 網址: url } };
}

/** build_metadata 用：不是材料包外掛的區塊從舊檔原樣帶著（頁面物件、畫面篩選、選單順序…，以後新加的外掛也是） */
export function 保留非材料區塊(meta, prev) {
  if (!prev) return meta;
  for (const [k, v] of Object.entries(prev)) if (!外掛of(k)?.材料 && meta[k] === undefined) meta[k] = v;
  return meta;
}
