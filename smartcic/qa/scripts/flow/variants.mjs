// 規則名 → 流程（都走 retest.mjs 同一張圖 readJob→seed→runTests→checkKnown→close，只換掉幾步）。新流程在這裡加一列；
// 每一步的中文名在 flow_steps.json。
import { bugRetest } from './batch2.mjs';
import { explore } from './explore_flow.mjs';

export const VARIANTS = { 探索幾頁: explore, 缺陷已修重測: bugRetest };
