// 頁面清單直接讀頁面 metadata（系統知識/頁面/<模組>/<頁名>.json，build_metadata.mjs 產）。
// 12-11 取代 系統知識/索引.md：索引是另一份清單、會過時；要「有哪些頁、哪個模組、網址」一律讀這裡。
//   metaPages({ root }) → [{ module, name, url, code, layout, file }]，code＝網址第一段（assetsmanager、ipamFixed…）
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';

export function metaPages({ root = ROOT } = {}) {
  const dir = path.join(root, '系統知識', '頁面');
  const out = [];
  let mods = [];
  try { mods = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return out; }
  for (const m of mods) {
    for (const f of fs.readdirSync(path.join(dir, m)).filter((x) => x.endsWith('.json'))) {
      let j;
      try { j = JSON.parse(fs.readFileSync(path.join(dir, m, f), 'utf8')); } catch { continue; }
      if (!j.網址) continue;
      out.push({ module: j.模組 || m, name: j.頁名 || f.replace(/\.json$/, ''), url: j.網址, code: j.網址.split('/')[1], layout: j.版型 || '', file: path.join(dir, m, f) });
    }
  }
  return out;
}
