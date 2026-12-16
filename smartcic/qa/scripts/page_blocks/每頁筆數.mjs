// 前端查這頁列表 API 時用的每頁筆數（12-16 從 pom/lib/models.ts pageSizeOf 搬來：以前每次跑測試都翻 state/filter-discovery）。不產檔。
//   每頁筆數＝數字。篩選測試的「第一頁」用它：有些 API 不帶 size 會整張表回傳（network-ip-status 幾十萬筆，2026-10-05 撐爆記憶體）；沒有＝那幾支跳過。
//   寫的人：gen_pom 寫頁面物件時用 每頁筆數of錄製() 一起算。
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../lib/paths.mjs';

/** 錄製紀錄（state/filter-discovery/*.jsonl）裡前端查 listApi 最常帶的 size；找不到回 null */
export function 每頁筆數of錄製(listApi, dir = paths.state('filter-discovery')) {
  if (!listApi || !fs.existsSync(dir)) return null;
  const count = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!line.includes(listApi)) continue;
      let ev;
      try { ev = JSON.parse(line); } catch { continue; } // 寫到一半的最後一行
      const size = ev.path === listApi ? new URLSearchParams(ev.query || '').get('size') : null;
      if (size) count[size] = (count[size] || 0) + 1;
    }
  }
  const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return best ? Number(best[0]) : null;
}

export default { 區塊: ['每頁筆數'] };
