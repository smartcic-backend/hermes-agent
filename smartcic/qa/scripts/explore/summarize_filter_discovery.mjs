/**
 * 篩選框探查結果彙整
 *
 * 讀 state/filter-discovery/*.jsonl（FILTER_DISCOVERY=1 跑 @search 腳本時，
 * tests/filter-discovery.cjs 被動記下的事件），整理成：
 *   1. 每一頁「怎麼打開篩選框」：觸發按鈕的長相 → 冒出來的容器與欄位
 *   2. 每個篩選欄位對應的 API 參數：拿腳本填進去的值，去找緊接著送出的 API 裡
 *      哪個參數帶了這個值（例如 申請序號 → ApplyCode__icontains）
 *   3. 跨頁面歸納的「開啟方式模式」：同一種按鈕長相出現在幾頁，給爬蟲當通用規則
 *
 * 輸出：state/filter-discovery/summary.json，並在終端機印出摘要。
 * 用法：node scripts/explore/summarize_filter_discovery.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, paths } from '../lib/paths.mjs';

const DIR = paths.state('filter-discovery');
const OUT = path.join(DIR, 'summary.json');

// 網址只留「模組路徑＋hash 路由」，去掉主機（.86/.89 混用）與查詢字串
const pageKey = (url) => {
  try {
    const u = new URL(url);
    return `${u.pathname.replace(/\/$/, '')}${u.hash.split('?')[0]}`;
  } catch {
    return url;
  }
};

// 按鈕的「長相簽名」：不用位置、不用 nth 索引（那正是會變的東西），
// 只用文字／圖示／父層容器 class，這樣同一種設計在不同頁面會得到同一個簽名
const triggerSignature = (t) => {
  const parent = (t.parents || []).find((p) => !/^(div|span)$/.test(p)) || t.parents?.[0] || '';
  const label = t.text || t.ariaLabel || t.title || `(無文字 ${t.icons?.[0] || t.tag})`;
  return `${t.tag}「${label}」 in ${parent}`;
};

// 在一次 API 請求裡找出「哪個參數帶了這個值」。
// 下拉選人名時，選項文字是「wchsieh(謝武丞)」，但 API 只送「wchsieh」，所以兩個方向都比對。
const findParam = (api, value) => {
  if (!value) return null;
  const candidates = [value, value.replace(/\(.*\)$/, '').trim()].filter((v) => v.length >= 2);
  const hit = (s) => candidates.some((v) => s && (s.includes(v) || (s.length >= 3 && v.includes(s))));
  const params = new URLSearchParams(api.query || '');
  for (const [k, v] of params) if (hit(v)) return { where: 'query', param: k, sent: v };
  if (api.body) {
    try {
      const body = JSON.parse(api.body);
      for (const [k, v] of Object.entries(body)) if (typeof v === 'string' && hit(v)) return { where: 'body', param: k, sent: v.slice(0, 120) };
    } catch {
      if (hit(api.body)) return { where: 'body', param: '(raw)', sent: api.body.slice(0, 120) };
    }
  }
  return null;
};

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.jsonl'));
const pages = {};
const patterns = {};
const specsWithoutOpener = [];

for (const f of files) {
  const events = fs.readFileSync(path.join(DIR, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  let sawOpener = false;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const key = pageKey(ev.url);
    const pg = (pages[key] ||= { page: key, specs: new Set(), openers: {}, fields: {}, apis: new Set() });
    pg.specs.add(ev.spec);

    if (ev.type === 'opener') {
      sawOpener = true;
      const sig = triggerSignature(ev.trigger);
      const o = (pg.openers[sig] ||= { signature: sig, trigger: ev.trigger, opened: ev.opened, times: 0 });
      o.times++;
      (patterns[sig] ||= new Set()).add(key);
    } else if (ev.type === 'api') {
      pg.apis.add(`${ev.method} ${ev.path}`);
    } else if (ev.type === 'fill') {
      if (!ev.label && !ev.value) continue;
      const fld = (pg.fields[ev.label || '(無標籤)'] ||= { label: ev.label || '(無標籤)', type: ev.fieldType, container: ev.container?.kind, sampleValues: [], apiParams: {} });
      if (fld.sampleValues.length < 3 && !fld.sampleValues.includes(ev.value)) fld.sampleValues.push(ev.value);
      // 往後找最近幾筆 API，看值被送到哪個參數（填完通常還要按確認，API 會在幾筆事件之後）
      for (let j = i + 1; j < Math.min(events.length, i + 12); j++) {
        if (events[j].type !== 'api') continue;
        const p = findParam(events[j], ev.value);
        if (p) {
          const k = `${events[j].method} ${events[j].path} → ${p.where}.${p.param}`;
          fld.apiParams[k] = p.sent;
          break;
        }
      }
    }
  }
  if (!sawOpener) specsWithoutOpener.push(f);
}

const summary = {
  generatedAt: new Date().toISOString(),
  specCount: files.length,
  pages: Object.values(pages)
    .map((p) => ({ ...p, specs: [...p.specs], apis: [...p.apis], openers: Object.values(p.openers), fields: Object.values(p.fields) }))
    .filter((p) => p.openers.length || p.fields.length),
  openerPatterns: Object.entries(patterns)
    .map(([signature, set]) => ({ signature, pageCount: set.size, pages: [...set] }))
    .sort((a, b) => b.pageCount - a.pageCount),
  specsWithoutOpener,
};
fs.writeFileSync(OUT, JSON.stringify(summary, null, 2), 'utf8');

console.log(`彙整 ${files.length} 支腳本的記錄 → ${path.relative(ROOT, OUT)}\n`);
console.log('=== 開啟篩選框的按鈕模式（依出現頁數排序）===');
for (const p of summary.openerPatterns) console.log(`  [${p.pageCount} 頁] ${p.signature}`);
console.log('\n=== 各頁篩選欄位 → API 參數 ===');
for (const p of summary.pages) {
  console.log(`\n■ ${p.page}`);
  for (const o of p.openers) console.log(`  開啟：${o.signature} → ${o.opened.map((c) => `${c.kind}(${c.fields.length} 欄)`).join(', ')}`);
  for (const f of p.fields) console.log(`  欄位：${f.label} [${f.type}] → ${Object.keys(f.apiParams).join(' | ') || '（沒對到 API 參數）'}`);
}
if (specsWithoutOpener.length) console.log(`\n⚠️ 沒有偵測到「打開篩選框」動作的腳本：\n  ${specsWithoutOpener.join('\n  ')}`);
