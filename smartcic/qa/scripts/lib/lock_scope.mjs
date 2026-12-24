// 模組鎖的範圍（環境鎖 scripts/jobs/env_lock.mjs、探索平行分組 scripts/explore/explore_rules.mjs 共用）：
// 同一把鎖＝會互相改到資料、不能同時寫。IPAM 固網、行網共用同一批 IPAM 資料（TWNIC Pool、配發，2026-10-22 使用者確認）→ 同一把。
export const scopeKey = (s) => (!s ? '' : /^ipam/i.test(s) ? 'ipam' : s.replace(/[^\w-]/g, '_'));
// 不是模組的鎖只有這幾把，要加就加在這裡（env_lock 只認模組代碼和這份，打錯字會被擋）。
// qa_accounts：補 QA 帳號，每張工單開頭都要補。只動 qa_ 帳號，所以不跟系統設定頁上的測試、探索搶同一把
export const QA_ACCOUNTS = 'qa_accounts';
export const 非模組鎖 = [QA_ACCOUNTS];
