// 這次的畫面（整頁 ARIA 快照）跟頁面 metadata 比（12-11：比對對象是知識正本，不是上一次快照）。
// 只比開頁、不點任何東西就看得到的：表格欄位、頁面上的按鈕、頁籤。
//   - 列上的按鈕、視窗：開頁看不到（列表沒資料時更看不到），不在這裡比——列表沒資料不會被當成「按鈕不見」
//   - 欄位名稱、按鈕文字只比結構，資料值（筆數、日期）structure() 已經濾掉
//   import { metaDiff, affectedTests } from './meta_diff.mjs'
//   metaDiff(meta, yaml) → { gone: [{kind,name}], added: [{kind,name}], same: bool }
//   affectedTests(meta, gone, { root }) → 用到不見那些名稱的測試（測試檔或它用的頁面物件裡出現那個字）
import fs from 'node:fs';
import path from 'node:path';
import { structure } from './aria_structure.mjs';
import { ROOT } from './paths.mjs';

// metadata 畫面欄位 → ARIA 結構的種類
const PAIRS = [['表格欄位', '欄位'], ['頁面按鈕', '按鈕'], ['頁籤', '頁籤']];
// 不是頁面結構的（全選勾選框）
const NOISE = /^Select all rows$/;
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

export function metaDiff(meta, yaml) {
  const items = structure(yaml).items;
  const seen = (kind) => new Set([...items.values()].filter((x) => x.kind === kind).map((x) => clean(x.name)));
  const gone = [], added = [];
  for (const [field, kind] of PAIRS) {
    const want = new Set((meta?.畫面?.[field] || []).map(clean).filter((n) => n && !NOISE.test(n)));
    const got = new Set([...seen(kind)].filter((n) => !NOISE.test(n)));
    // 按鈕：畫面上的按鈕比 metadata 的「頁面按鈕」多是常態（分頁、圖示鈕），只看 metadata 有、畫面沒有的
    for (const n of want) if (!got.has(n)) gone.push({ kind: field, name: n });
    if (kind !== '按鈕') for (const n of got) if (!want.has(n)) added.push({ kind: field, name: n });
  }
  return { gone, added, same: !gone.length && !added.length };
}

// 會受影響的測試：metadata 連結的測試裡，測試檔或頁面物件提到不見的那個名稱
export function affectedTests(meta, gone, { root = ROOT } = {}) {
  if (!gone.length) return [];
  const read = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return ''; } };
  const pomText = meta?.連結?.頁面物件 ? read(meta.連結.頁面物件) : '';
  const pomHit = gone.some((g) => pomText.includes(g.name));
  return (meta?.連結?.測試 || []).filter((t) => {
    const src = read(t);
    return gone.some((g) => src.includes(g.name)) || (pomHit && meta.連結.頁面物件 && src.includes(path.basename(meta.連結.頁面物件, '.ts')));
  });
}

export function describeDiff({ gone, added }) {
  const list = (xs) => xs.map((x) => `${x.kind}「${x.name}」`).join('、');
  return [gone.length ? `不見：${list(gone)}` : '', added.length ? `多了：${list(added)}` : ''].filter(Boolean).join('；');
}

