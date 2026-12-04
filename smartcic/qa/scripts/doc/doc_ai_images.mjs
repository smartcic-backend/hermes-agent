// 比對文件（全 AI 判斷，11-24）用：整理一份操作說明給 AI 看——抓文件裡的圖、小圖示拼成一張「圖示表」、文字裡的圖換成 [文件圖NN]。
// 張數壓低（使用者：不要丟一堆給 AI）：按鈕圖示、局部小截圖（寬 ≤ 450、高 ≤ 300）合成一張「圖示表」；大截圖最多 --max 張（預設 12），多的不送、在 doc.md 註明。
// 用法：node scripts/doc/doc_ai_images.mjs --doc=<文件.md> --out=<資料夾> [--max=12]
//   輸出 <資料夾>/doc.md（文字，圖換成 [文件圖NN]）、文件圖NN.png、文件圖示表.png、images.json { images: [{ label, file, heading }], dropped: [...] }
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const DOC = arg('doc'), OUT = arg('out'), MAX = Number(arg('max') || 12), SMALL_W = 450, SMALL_H = 300;
if (!DOC || !OUT) { console.error('用法：node scripts/doc/doc_ai_images.mjs --doc=<文件.md> --out=<資料夾> [--max=12]'); process.exit(2); }
fs.rmSync(OUT, { recursive: true, force: true });
const raw = path.join(OUT, '_raw');
const r = spawnSync(process.execPath, ['scripts/doc/fetch_manual_images.mjs', DOC, raw], { encoding: 'utf8', windowsHide: true });
if (r.status) { console.error(`抓文件圖片失敗：${(r.stderr || r.stdout).trim().slice(0, 300)}`); process.exit(1); }
const list = JSON.parse(fs.readFileSync(path.join(raw, 'images.json'), 'utf8')).images;

// PNG／JPEG 長寬（只讀檔頭）
function size(f) {
  const b = fs.readFileSync(f);
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  for (let i = 2; i < b.length - 9;) { const m = b[i + 1], len = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; }
  return [9999, 9999];
}
const label = (seq) => `文件圖${String(seq).padStart(2, '0')}`;
const icons = [], big = [], dropped = [];
for (const x of list.filter((x) => x.file && !x.duplicate)) {
  const f = path.join(raw, x.file); const [w, h] = size(f);
  const it = { seq: x.seq, label: label(x.seq), heading: x.heading, f, w, h };
  if (w <= SMALL_W && h <= SMALL_H) icons.push(it); else if (big.length < MAX) big.push(it); else dropped.push(it);
}
const images = [];
for (const it of big) { const file = `${it.label}.png`; fs.copyFileSync(it.f, path.join(OUT, file)); images.push({ label: it.label, file, heading: it.heading }); }
if (icons.length) {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 200 } });
  const cells = icons.map((it) => `<div><img src="data:image/png;base64,${fs.readFileSync(it.f).toString('base64')}"><span>${it.label}｜${it.heading}</span></div>`).join('');
  await p.setContent(`<body style="margin:8px;font:13px sans-serif;background:#fff"><style>div{display:inline-flex;flex-direction:column;align-items:flex-start;gap:4px;margin:4px;padding:4px;border:1px solid #ccc;vertical-align:top}img{max-width:450px}</style>${cells}</body>`);
  await p.screenshot({ path: path.join(OUT, '文件圖示表.png'), fullPage: true }); await b.close();
  images.push({ label: '文件圖示表', file: '文件圖示表.png', heading: `按鈕圖示與局部小截圖 ${icons.length} 張：${icons.map((i) => i.label).join('、')}` });
}
// 文字：圖換成 [文件圖NN]（在圖示表／沒送的另外註明）
const where = new Map([...icons.map((i) => [i.seq, '（在文件圖示表）']), ...dropped.map((i) => [i.seq, '（太多張沒送）'])]);
const srcSeq = new Map(); list.forEach((x) => { if (!srcSeq.has(x.src)) srcSeq.set(x.src, x.seq); });
const text = fs.readFileSync(DOC, 'utf8').replace(/!\[[^\]]*\]\((\/esmanageapi\/media\/[^)\s]+)\)/g, (_, src) => { const s = srcSeq.get(src); return s ? `[${label(s)}${where.get(s) || ''}]` : '[圖]'; });
fs.writeFileSync(path.join(OUT, 'doc.md'), text + (dropped.length ? `\n\n（另有 ${dropped.length} 張大圖沒送：${dropped.map((d) => d.label).join('、')}）\n` : ''), 'utf8');
fs.writeFileSync(path.join(OUT, 'images.json'), JSON.stringify({ doc: DOC, images, dropped: dropped.map((d) => d.label) }, null, 1));
fs.rmSync(raw, { recursive: true, force: true });
console.log(`文件圖 ${images.length} 張（大圖 ${big.length}、圖示表 ${icons.length ? 1 : 0} 張含 ${icons.length} 個、沒送 ${dropped.length}）→ ${OUT}`);
