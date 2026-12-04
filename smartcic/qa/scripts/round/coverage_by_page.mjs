// 每頁「功能覆蓋」估算（資產管理）：自動探索點得到的動作 vs 人工錄製腳本裡出現過的名稱。
// 只讀檔案，不連受測系統。分母＝探索器點過的動作名稱（path[0]），分子＝這些名稱有出現在該頁錄製腳本的字串裡。
// 限制：用名稱比對（子字串），圖示按鈕（只有圖示沒有文字）無法比對，單獨列出不算分母。
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../lib/paths.mjs';

const idx = fs.readFileSync(paths.knowledge('索引.md'), 'utf8');
const sec = idx.split(/\n## /).find((s) => s.startsWith('資產管理（'));
const rows = sec.split('\n').filter((l) => /^\| .+\| `#/.test(l));
const out = [];
for (const l of rows) {
  const c = l.split('|').map((s) => s.trim());
  const page = c[1];
  const url = c[2].replace(/`/g, '');
  const specs = [...c[4].matchAll(/\]\(\.\.\/(tests\/[^)]+)\)/g)].map((m) => decodeURIComponent(m[1]));
  const slug = ('assetsmanager___' + url.replace(/^#\/?/, '').replace(/\//g, '_'));
  const cand = fs.readdirSync(paths.state('deep-explore')).find((f) => f === slug + '.json');
  let names = [];
  let icon = 0;
  if (cand) {
    const j = JSON.parse(fs.readFileSync(paths.state('deep-explore', cand), 'utf8'));
    const set = new Set();
    for (const s of j.screens || []) {
      const n = (s.path || [])[0];
      if (!n) continue;
      // 列內圖示鈕：腳本裡是用 description（編輯／刪除／複製）找的，這裡對應回文字再比對
      const ICON = { 'el-icon-edit': '編輯', 'el-icon-delete': '刪除', 'el-icon-document-copy': '複製' };
      const im = n.match(/圖示 (el-icon-[a-z-]+)/);
      if (im && ICON[im[1]]) { set.add(ICON[im[1]]); continue; }
      // 其餘圖示鈕與探索器自己的內部標籤沒有文字可比對，不算進分母
      if (/圖示|勾選第一列|Select all rows|rowclick|圖表功能選單|點長條|圖表縮放|^radio:/.test(n)) { icon++; continue; }
      set.add(n.replace(/^(button|link|text|row):\s*/, ''));
    }
    names = [...set];
  }
  const text = specs.map((p) => { try { return fs.readFileSync(paths.root(p), 'utf8'); } catch { return ''; } }).join('\n');
  const strs = [...text.matchAll(/'([^'\n]{1,60})'/g)].map((m) => m[1].replace(/^[\s\uE000-\uF8FF]+/, '').trim());
  const hit = names.filter((n) => strs.some((s) => s && (s.includes(n) || n.includes(s))));
  out.push({ page, specs: specs.length, total: names.length, hit: hit.length, icon, miss: names.filter((n) => !hit.includes(n)) });
}
const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
console.log('| 頁面 | 錄製腳本數 | 探索到的動作 | 腳本碰過 | 比例 | 無法比對(不算) | 沒碰過的動作 |');
console.log('|---|---|---|---|---|---|---|');
for (const r of out) console.log(`| ${r.page} | ${r.specs} | ${r.total} | ${r.hit} | ${pct(r.hit, r.total)} | ${r.icon} | ${r.miss.slice(0, 6).join('、')}${r.miss.length > 6 ? '…' : ''} |`);
const T = out.reduce((a, r) => a + r.total, 0), H = out.reduce((a, r) => a + r.hit, 0);
console.log(`\n合計：探索 ${T} 個動作，腳本碰過 ${H} 個（${pct(H, T)}）；有探索資料的頁 ${out.filter((r) => r.total).length}/${out.length}`);
