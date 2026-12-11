// 探索即測試 ③ 種子答案（12-11 取代 config/seed_answers.txt）：每個「每頁點進去送出前都會補種子」的模組，
// 筆數由種子資料本身算（改種子資料，答案自動跟著變）。deep_explore.mjs 讀。
import { SEED_ANSWERS as GCB } from './seed_gcb_data.mjs';
import { SEED_ANSWERS as IPAM } from './seed_ipam_data.mjs';

export const SEED_ANSWERS = Object.freeze([...GCB, ...IPAM]);
