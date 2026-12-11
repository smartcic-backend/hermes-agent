// 模組鎖的範圍（環境鎖 scripts/jobs/env_lock.mjs、探索平行分組 scripts/explore/explore_rules.mjs 共用）：
// 同一把鎖＝會互相改到資料、不能同時寫。IPAM 固網、行網共用同一批 IPAM 資料（TWNIC Pool、配發，2026-10-22 使用者確認）→ 同一把。
export const scopeKey = (s) => (!s ? '' : /^ipam/i.test(s) ? 'ipam' : s.replace(/[^\w-]/g, '_'));
