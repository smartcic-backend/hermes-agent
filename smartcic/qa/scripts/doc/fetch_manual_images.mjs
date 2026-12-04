// 下載一份操作說明（.89 文件中心抓下來的 md，state/doc-center-live/<日期>/…）裡引用的圖片，給更版比對用（唯讀 GET，使用者 2026-10-08 同意）。
// 用法：node scripts/doc/fetch_manual_images.mjs <文件.md> <輸出資料夾>
// 檔名＝出現順序＋所在章節（01_主要功能說明.png），同一張圖在文件裡出現兩次只下載一次。
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from '../lib/env.mjs';
loadEnv();
const [doc, out] = process.argv.slice(2);
if (!doc || !out) { console.error('用法：node scripts/doc/fetch_manual_images.mjs <文件.md> <輸出資料夾>'); process.exit(1); }
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
let heading = '開頭';
let n = 0;
const list = [];
for (const line of fs.readFileSync(doc, 'utf8').split(/\r?\n/)) {
  const h = line.match(/^#{1,3} (.+)/);
  if (h) heading = h[1].trim();
  for (const m of line.matchAll(/!\[[^\]]*\]\((\/esmanageapi\/media\/[^)\s]+)\)/g)) {
    const file = `${String(++n).padStart(2, '0')}_${heading.replace(/[\/:*?"<>|\s]/g, '_')}${path.extname(m[1]) || '.png'}`;
    const dup = list.find((x) => x.src === m[1]);
    if (dup) { list.push({ seq: n, heading, src: m[1], file: dup.file, duplicate: true }); continue; }
    const r = await fetch(encodeURI(B + m[1]));
    if (!r.ok) { list.push({ seq: n, heading, src: m[1], error: r.status }); console.log(`❌ ${r.status} ${m[1]}`); continue; }
    fs.writeFileSync(path.join(out, file), Buffer.from(await r.arrayBuffer()));
    list.push({ seq: n, heading, src: m[1], file });
  }
}
fs.writeFileSync(path.join(out, 'images.json'), JSON.stringify({ doc, base: B, at: new Date().toISOString(), images: list }, null, 2), 'utf8');
console.log(`${list.filter((x) => x.file && !x.duplicate).length} 張（重複引用 ${list.filter((x) => x.duplicate).length}、失敗 ${list.filter((x) => x.error).length}）→ ${out}`);
