// 頁面清單直接讀頁面 metadata（系統知識/頁面/<模組>/<頁名>.json，build_metadata.mjs 產）。
// 12-11 取代 系統知識/索引.md：索引是另一份清單、會過時；要「有哪些頁、哪個模組、網址」一律讀這裡。
//   metaPages({ root }) → [{ module, name, url, code, layout, order, menu, explored, file }]（menu＝選單狀態；explored＝探索過、有「畫面」）（order＝.89 左邊選單由上到下第幾個，nav_order.mjs 寫），code＝網址第一段（assetsmanager、ipamFixed…）
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';
import { memo } from './read_cache.mjs';

// dir：別的 metadata 資料夾（build_metadata --out）；預設 <root>/系統知識/頁面
// 讀全部頁要 1～2 秒（容器），同一程序 60 秒內共用（lib/read_cache.mjs）；寫 metadata 的 page_store 會 forget('metaPages')。
// 回傳的陣列是共用的：呼叫端不要改它
export function metaPages({ root = ROOT, dir = path.join(root, '系統知識', '頁面') } = {}) {
  return memo('metaPages', dir, () => readMetaPages(dir));
}
function readMetaPages(dir) {
  const out = [];
  let mods = [];
  try { mods = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return out; }
  for (const m of mods) {
    for (const f of fs.readdirSync(path.join(dir, m)).filter((x) => x.endsWith('.json'))) {
      let j;
      try { j = JSON.parse(fs.readFileSync(path.join(dir, m, f), 'utf8')); } catch { continue; }
      if (!j.網址) continue;
      out.push({ module: j.模組 || m, name: j.頁名 || f.replace(/\.json$/, ''), url: j.網址, code: j.網址.split('/')[1], layout: j.版型 || '', order: Number.isInteger(j.選單順序) ? j.選單順序 : null, menu: j.選單狀態 || '', explored: !!j.畫面, file: path.join(dir, m, f) });
    }
  }
  return out;
}
