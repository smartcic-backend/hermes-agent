// 舊紀錄裡的測試路徑對到現在的檔（12-04；12-02 使用者定：Notion 不改，程式改成「路徑找不到就用測試名稱找」）。
// Notion 缺陷「重測方式」、看板卡片內文、results/rounds 的歷史輪次都記著當時的路徑；測試搬家或改名後（例：12-04
// tests/_agents_trial → tests/specs）舊路徑就找不到。這裡照檔名到 tests/ 底下找：
//   路徑還在 → 原樣
//   找不到 → tests/ 底下同檔名的檔（資料夾也一樣）；不只一個 → 取路徑尾段跟舊路徑最吻合的；還是分不出來 → null（不亂猜）
//   可帶行號（tests/…spec.ts:206）：照留
//
//   import { findTest } from '../lib/test_path.mjs';
//   findTest('tests/_agents_trial/_flow/資產管理/F38_x.flow.spec.ts')  → 'tests/specs/_flow/資產管理/F38_x.flow.spec.ts'
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';

let cache = null;
function allUnderTests(root) {
  if (cache?.root === root) return cache.list;
  const list = [];
  const walk = (rel) => {
    let ents = [];
    try { ents = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const r = `${rel}/${e.name}`;
      list.push(r);
      if (e.isDirectory()) walk(r);
    }
  };
  walk('tests');
  cache = { root, list };
  return list;
}

// 尾段吻合幾層（a/b/c.ts 跟 x/b/c.ts → 2）
const tailMatch = (a, b) => {
  const x = a.split('/').reverse(); const y = b.split('/').reverse();
  let n = 0;
  while (n < x.length && n < y.length && x[n] === y[n]) n++;
  return n;
};

export function findTest(p, { root = ROOT } = {}) {
  if (!p) return null;
  const s = String(p).replace(/\\/g, '/').replace(/^\.\//, '');
  const line = s.match(/:\d+$/)?.[0] || '';
  const rel = line ? s.slice(0, -line.length) : s;
  if (fs.existsSync(path.join(root, rel))) return s;
  const base = rel.split('/').pop();
  const hits = allUnderTests(root).filter((f) => f.split('/').pop() === base);
  if (!hits.length) return null;
  if (hits.length === 1) return hits[0] + line;
  const score = hits.map((f) => [f, tailMatch(f, rel)]).sort((a, b) => b[1] - a[1]);
  return score[0][1] > score[1][1] ? score[0][0] + line : null;
}

export const _resetCache = () => { cache = null; };
