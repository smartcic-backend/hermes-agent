/**
 * 找出哪些頁面是「列表頁」、可以批次跑 gen_pom 產生頁面模型
 *
 * 判斷完全看已經有的紀錄，不連系統、不猜：
 *   - state/filter-discovery/*.jsonl：人工錄製腳本執行時被動記下的操作與 API 請求
 *   - 系統知識/索引.md：網址 → 頁名
 * 分類：
 *   A 可產模型   GET 分頁式列表 API（請求帶 page＋size），而且錄製時至少一個篩選欄位對得到 API 參數
 *   B 列表但缺參數 GET 分頁式列表 API，但錄製沒用過篩選（gen_pom 產得出來，但後端篩選測試沒東西可測）
 *   P POST 查詢   篩選條件放在請求內容（body）的 filter_syntax 裡；gen_pom 從錄製紀錄抽「條件樣板」，ListApi 送 POST
 *   W 一次載入全部 GET 整個集合、不帶分頁參數：分頁和篩選是前端自己做的，後端沒有篩選可測（屬於前端測試）
 *                  ※ 下拉選單的資料來源也長這樣，已排除常見的（authcoreapi、-enum、export），仍可能誤判
 *   C 沒看到列表 API（圖表、設定頁…）
 *   D 沒有錄製紀錄
 * A＋B＋P 進批次清單。
 * 「欄位 → 參數」的判斷跟 gen_pom.mjs loadRecorded() 同一套規則（填的值出現在緊接著的查詢參數裡）。
 *
 * 輸出：pom/_batch_pages.tsv（A＋B，給 scripts/pom-gen/run_gen_pom_batch.sh 用）、pom/review/_列表頁分類.md（給人看）
 * 用法：node scripts/pom-gen/classify_list_pages.mjs [模組，預設 資產管理]
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, paths } from '../lib/paths.mjs';

const MODULE = process.argv[2] || '資產管理';
const routeOf = (url) => {
  try {
    const u = new URL(url);
    return `${u.pathname.replace(/\/$/, '')}${u.hash.split('?')[0]}`;
  } catch {
    return '';
  }
};

// 索引：頁名 ↔ 網址
const pages = [];
let moduleCode = null;
for (const line of fs.readFileSync(path.join(ROOT, '系統知識', '索引.md'), 'utf8').split('\n')) {
  const h = /^## (.+?)（`([^`]+)`）/.exec(line);
  if (h) moduleCode = h[1] === MODULE ? h[2] : null;
  const m = /^\| ([^|]+?) \| `(#[^`]+)` \|/.exec(line);
  if (m && moduleCode) pages.push({ name: m[1].trim(), page: `/${moduleCode}/${m[2]}` });
}
if (!pages.length) throw new Error(`索引裡找不到模組「${MODULE}」`);

// 錄製紀錄依頁面分組（排除 AI 產的測試）
const byRoute = {};
const dir = paths.state('filter-discovery');
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) {
  for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const ev = JSON.parse(line);
      if (/^tests\/(?:_agents_trial|specs)\//.test(ev.spec || '')) continue;
      (byRoute[routeOf(ev.url)] ||= []).push(ev);
    } catch {}
  }
}

const rows = [];
for (const p of pages) {
  const events = byRoute[routeOf(`http://x${p.page}`)] || [];
  const paged = new Set();
  const whole = new Set();
  const params = {};
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'api') {
      const q = new URLSearchParams(ev.query || '');
      if (q.has('page') && q.has('size')) paged.add(`${ev.method || 'GET'} ${ev.path}`);
      // 不帶分頁參數、直接 GET 整個集合（網址以 / 結尾、沒有 id）＝一次載入全部，前端自己分頁／篩選
      // 排除下拉選單的資料來源（使用者清單、權限、原因選項）和圖表的匯出 API，那些不是這頁的表格
      else if (
        (ev.method || 'GET') === 'GET' &&
        /\/[a-z-]+\/$/.test(ev.path || '') &&
        !(ev.query || '').replace(/^\?/, '') &&
        !/^\/authcoreapi\/|-enum\/$|export\/$/.test(ev.path)
      )
        whole.add(ev.path);
    }
    if (ev.type === 'fill' && ev.label && ev.value) {
      const v = ev.value.replace(/\(.*\)$/, '').trim();
      for (let j = i + 1; j < Math.min(events.length, i + 12); j++) {
        const a = events[j];
        if (a.type !== 'api') continue;
        for (const [k, val] of new URLSearchParams(a.query || '')) {
          if (val && (val === v || val.trim() === v || (val.length >= 3 && v.includes(val)))) params[k] = a.path;
        }
        break;
      }
    }
  }
  const filterParams = Object.keys(params).filter((k) => !/^(page|size)$/.test(k));
  const getPaged = [...paged].filter((x) => x.startsWith('GET '));
  const cls = !events.length
    ? 'D'
    : getPaged.length
      ? filterParams.length ? 'A' : 'B'
      : paged.size ? 'P' : whole.size ? 'W' : 'C';
  rows.push({ ...p, cls, paged: [...paged, ...[...whole].map((x) => `GET ${x}（不分頁）`)], filterParams, specs: [...new Set(events.map((e) => e.spec))] });
}

const order = { A: 0, B: 1, P: 2, W: 3, C: 4, D: 5 };
rows.sort((a, b) => order[a.cls] - order[b.cls] || a.name.localeCompare(b.name));
// P（POST 查詢）2026-10-05 起 gen_pom／ListApi 支援了（條件樣板），一起進批次
const batch = rows.filter((r) => r.cls === 'A' || r.cls === 'B' || r.cls === 'P');
fs.writeFileSync(path.join(ROOT, 'pom', '_batch_pages.tsv'), batch.map((r) => `${r.page}\t${r.name}`).join('\n') + '\n', 'utf8');

const label = {
  A: 'A 可產模型（GET 分頁列表，篩選對得到參數）',
  B: 'B GET 分頁列表，但錄製沒用過篩選（模型產得出來，篩選測試沒東西可測）',
  P: 'P POST 查詢（篩選條件在請求內容的 filter_syntax 裡；gen_pom 抽條件樣板、ListApi 送 POST）',
  W: 'W 一次載入全部、前端自己分頁／篩選（後端沒有篩選可測，屬於前端測試）',
  C: 'C 沒看到列表 API（圖表、設定頁…）',
  D: 'D 沒有錄製紀錄',
};
const md = [
  `# ${MODULE}：哪些頁是列表頁`,
  '',
  `> 由 \`scripts/pom-gen/classify_list_pages.mjs\` 依錄製紀錄（state/filter-discovery）機械判斷（${new Date().toISOString().slice(0, 10)}）。A＋B 寫進 \`pom/_batch_pages.tsv\` 給批次 gen_pom 用。`,
  '',
  ...Object.keys(label).map((c) => `- ${label[c]}：${rows.filter((r) => r.cls === c).length} 頁`),
  '',
  '| 分類 | 頁名 | 網址 | 列表 API | 對得到參數的篩選 |',
  '|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.cls} | ${r.name} | \`${r.page}\` | ${r.paged.map((x) => `\`${x}\``).join('<br>') || '—'} | ${r.filterParams.map((x) => `\`${x}\``).join(' ') || '—'} |`),
  '',
];
fs.writeFileSync(path.join(ROOT, 'pom', 'review', '_列表頁分類.md'), md.join('\n'), 'utf8');
console.log(Object.keys(label).map((c) => `${label[c]}：${rows.filter((r) => r.cls === c).length}`).join('\n'));
console.log(`寫入 pom/_batch_pages.tsv（${batch.length} 頁）、pom/review/_列表頁分類.md`);
