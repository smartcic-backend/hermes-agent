// 截圖標重點：紅框＋箭頭＋短標籤（11-25 使用者：issue 的畫面重點要用截圖紅框、箭頭標出來）。
// 規範見 員工/缺陷員.md「issue 內容規範」：一張圖最多 3 個框、標籤 ≤ 10 字、只框跟問題有關的地方。
//
//   node scripts/annotate_shot.mjs --in=a.png --out=b.png --box="x,y,w,h[,標籤]" [--box=…] [--arrow="x1,y1,x2,y2"]
//   座標是原圖像素（左上 0,0）。標籤畫在框的上方（放不下就放下方）。
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const get = (k) => args.filter((a) => a.startsWith(`--${k}=`)).map((a) => a.slice(k.length + 3));
const [inp] = get('in');
const [out] = get('out');
if (!inp || !out || !fs.existsSync(inp)) { console.error('用法：node scripts/annotate_shot.mjs --in=a.png --out=b.png --box="x,y,w,h,標籤" [--arrow="x1,y1,x2,y2"]'); process.exit(2); }
const boxes = get('box').map((s) => { const [x, y, w, h, ...l] = s.split(','); return { x: +x, y: +y, w: +w, h: +h, label: l.join(',') }; });
const arrows = get('arrow').map((s) => s.split(',').map(Number));
const b64 = fs.readFileSync(inp).toString('base64');
const mime = /\.jpe?g$/i.test(inp) ? 'image/jpeg' : 'image/png';

const br = await chromium.launch();
const p = await br.newPage();
await p.setContent(`<body style="margin:0"><img id="i" src="data:${mime};base64,${b64}"><svg id="s" style="position:absolute;left:0;top:0"></svg></body>`);
const size = await p.evaluate(() => new Promise((ok) => { const i = document.getElementById('i'); const f = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.complete ? f() : (i.onload = f); }));
await p.setViewportSize({ width: size.w, height: size.h });
await p.evaluate(({ boxes, arrows, size }) => {
  const RED = '#E5262B';
  const s = document.getElementById('s');
  s.setAttribute('width', size.w); s.setAttribute('height', size.h);
  let h = `<defs><marker id="m" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${RED}"/></marker></defs>`;
  for (const b of boxes) {
    h += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="4" fill="none" stroke="${RED}" stroke-width="3"/>`;
    if (b.label) {
      const fs = 14, tw = [...b.label].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? fs : fs * 0.6), 0) + 12;
      const ty = b.y - fs - 10 >= 0 ? b.y - fs - 10 : b.y + b.h + 4;
      const tx = Math.min(Math.max(0, b.x), size.w - tw);
      h += `<rect x="${tx}" y="${ty}" width="${tw}" height="${fs + 8}" rx="4" fill="${RED}"/><text x="${tx + 6}" y="${ty + fs + 2}" font-size="${fs}" font-family="Microsoft JhengHei, sans-serif" font-weight="700" fill="#fff">${b.label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
    }
  }
  for (const [x1, y1, x2, y2] of arrows) h += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${RED}" stroke-width="4" marker-end="url(#m)"/>`;
  s.innerHTML = h;
}, { boxes, arrows, size });
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
await p.screenshot({ path: out, clip: { x: 0, y: 0, width: size.w, height: size.h } });
await br.close();
console.log(`已標註：${out}（${boxes.length} 個框、${arrows.length} 個箭頭）`);
