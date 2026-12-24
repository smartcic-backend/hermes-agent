// 範圍外的模組（12-17）：系統上方模組切換選單上有、但不建 metadata、不探索、不測的（config/explore_exclude.txt 整個模組 exclude）。
// 選單本身從 API 讀：scripts/explore/menu_api.mjs。
import { readRules } from '../lib/page_rules.mjs';

/** config/explore_exclude.txt 裡整個模組範圍外的（「exclude <代碼> 原因」，代碼不含 /）→ Set */
export const 範圍外模組 = (root) => new Set(readRules(root).filter((r) => r.kind === 'exclude' && !r.at.includes('/')).map((r) => r.at));
