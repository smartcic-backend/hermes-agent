// 每頁最後一次的測試結果（12-18 #15：「各模組缺陷」以前只看 Notion 缺陷，沒缺陷就一整片灰格，今天測過的頁也看不出來）。
// 來源：探索即測試每張單寫的結構化結果 <工單>_work/explore_<模組>/結果.json 的 verdicts（explore.mjs 寫，一頁一筆：通過／失敗／沒跑完）。
// 不讀工單結果的文字（那是給人看的）。
//   lastPageResults({ dir }) → { <網址>: { verdict, at, job } }，同一頁取 at 最新的
import fs from 'node:fs';
import path from 'node:path';
import { paths } from './paths.mjs';

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name); } catch { return []; } };

export function lastPageResults({ dir = paths.flows() } = {}) {
  const out = {};
  for (const work of dirs(dir).filter((n) => n.endsWith('_work'))) {
    for (const ex of dirs(path.join(dir, work)).filter((n) => n.startsWith('explore_'))) {
      const r = readJson(path.join(dir, work, ex, '結果.json'));
      for (const v of r?.verdicts || []) {
        if (!v.page || !v.verdict) continue;
        const at = r.at || '';
        if (!out[v.page] || out[v.page].at < at) out[v.page] = { verdict: v.verdict, at, job: work.replace(/_work$/, '') };
      }
    }
  }
  return out;
}
