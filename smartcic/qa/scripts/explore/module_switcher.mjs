// 範圍外的模組（12-17）：系統上方模組切換選單上有、但不建 metadata、不探索、不測的（config/explore_exclude.txt 整個模組 exclude）。
// 選單本身從 API 讀：scripts/explore/menu_api.mjs。
import fs from 'node:fs';
import path from 'node:path';

/** config/explore_exclude.txt 裡整個模組範圍外的（「exclude <代碼> 原因」，代碼不含 /）→ Set */
export function 範圍外模組(root) {
  try {
    return new Set(fs.readFileSync(path.join(root, 'config', 'explore_exclude.txt'), 'utf8').split(/\r?\n/)
      .map((l) => l.trim().split(/\s+/)).filter(([k, frag]) => k === 'exclude' && frag && !frag.includes('/')).map(([, frag]) => frag));
  } catch { return new Set(); }
}
