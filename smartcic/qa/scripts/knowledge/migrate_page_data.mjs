#!/usr/bin/env node
// .112 上跑一次（12-16）：原本不在 metadata 的頁面資料搬進 metadata（外掛：scripts/page_blocks/需要外部資料、補參數、每頁筆數、畫面篩選）。
//   頁面資料_初始.json＝{ 網址: { 需要外部資料?, 補參數?, 每頁筆數?, 畫面篩選? } }，從 config/seed_external_pages.txt、pom/參數_API文件補.json、
//   本機錄製紀錄（state/filter-discovery）、原本進 git 的 43 支畫面版篩選 spec 轉出來。每頁筆數再用跑的這台的錄製紀錄算一次，算得到的優先（.112 錄得比本機多）。
//   metadata 已經有那一塊的不蓋。經 page_store 寫：commit 知識庫、build_pom 重產。
//   node scripts/knowledge/migrate_page_data.mjs
//   .112 跑過後這支和 json 可以刪。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../lib/paths.mjs';
import { 讀頁面, 寫頁面區塊 } from '../lib/page_store.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { 每頁筆數of錄製 } from '../page_blocks/每頁筆數.mjs';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '頁面資料_初始.json');

/** 每頁筆數用這台的錄製紀錄補：頁面物件的列表 API 算得到就用算的 */
function 加上這台的每頁筆數(data, { root, 筆數of }) {
  const out = structuredClone(data);
  for (const p of metaPages({ root })) {
    const meta = JSON.parse(fs.readFileSync(p.file, 'utf8'));
    const n = 筆數of(meta.頁面物件?.listApi);
    if (n) (out[p.url] ??= {}).每頁筆數 = n;
  }
  return out;
}

/** 回 page_store 的結果，加上 已有（[頁名 › 區塊]：metadata 已經有、沒動的） */
export function migrate({ root = ROOT, data = JSON.parse(fs.readFileSync(DATA, 'utf8')), 筆數of = 每頁筆數of錄製, ...opts } = {}) {
  const 已有 = [];
  const updates = [];
  for (const [url, 區塊們] of Object.entries(加上這台的每頁筆數(data, { root, 筆數of }))) {
    const p = 讀頁面(url, { root });
    const 區塊 = {};
    for (const [k, v] of Object.entries(區塊們)) {
      if (p?.meta[k] !== undefined) 已有.push(`${p.name} › ${k}`);
      else 區塊[k] = v;
    }
    if (Object.keys(區塊).length) updates.push({ url, 區塊 });
  }
  return { ...寫頁面區塊(updates, { 原因: `頁面資料搬進 metadata（${updates.length} 頁）`, root, ...opts }), 已有 };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const r = migrate();
  console.log(`寫進 metadata ${r.改了.length} 頁；已經有的 ${r.已有.length} 塊沒動`);
  if (r.找不到.length) console.log(`⚠ metadata 找不到這些網址（沒搬）：${r.找不到.join('、')}`);
  if (r.改了.length) console.log(`知識庫 commit：${r.commit || '（本機不是知識庫，沒有 commit）'}`);
}
