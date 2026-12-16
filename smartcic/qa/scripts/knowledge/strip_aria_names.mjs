#!/usr/bin/env node
// 一次性清理（12-16 使用者：不要再多一個備用名字要維護）：頁面物件視窗欄位有 label（kind 有值）的，拿掉 role／ariaName。
// 填視窗 有 label 的只用 label 找（pom/lib/ListPage.ts），gen_pom 也不再記（scripts/pom-gen/gen_pom.mjs）；這支清掉以前記的。
// 沒有 label、只有 role 的欄位（只能靠 role 找）不動。經 page_store 寫（知識庫那台會 commit、重產頁面物件）。
//   node scripts/knowledge/strip_aria_names.mjs [--dry-run]
import { metaPages } from '../lib/page_meta.mjs';
import { 讀頁面, 寫頁面區塊 } from '../lib/page_store.mjs';

const DRY = process.argv.includes('--dry-run');

/** 頁面物件 → 清好的頁面物件、拿掉幾欄 */
export function 清備用名字(pom) {
  const out = structuredClone(pom);
  let n = 0;
  for (const d of Object.values(out?.dialogs || {})) for (const f of d.fields || []) {
    if (!f.kind || (!f.role && !f.ariaName)) continue;
    delete f.role; delete f.ariaName; n++;
  }
  return { pom: out, n };
}

if (import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const updates = []; let total = 0;
  for (const p of metaPages()) {
    const meta = 讀頁面(p.url)?.meta;
    if (!meta?.頁面物件) continue;
    const { pom, n } = 清備用名字(meta.頁面物件);
    if (!n) continue;
    total += n;
    console.log(`${meta.頁名}：${n} 欄`);
    updates.push({ url: p.url, 區塊: { 頁面物件: pom } });
  }
  console.log(`共 ${updates.length} 頁、${total} 欄`);
  if (!DRY && updates.length) {
    const w = 寫頁面區塊(updates, { 原因: '頁面物件：有 label 的欄位拿掉備用名字（role／ariaName）' });
    console.log(`寫了 ${w.改了.length} 頁；知識庫 commit：${w.commit || '（本機不是知識庫，沒有 commit）'}`);
  }
}
