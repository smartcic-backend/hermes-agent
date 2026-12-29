// 受測系統少了資料表（部署時沒建）：從後端錯誤頁認出是哪一張。種子、測試都用這支，不要各自寫比對。
// 寫成 .cjs：Playwright 的 .ts 也要用。
'use strict';
const 缺的表 = (status, text = '') => (status === 500 ? String(text).match(/relation (?:&quot;|")([^"&]+)(?:&quot;|") does not exist/)?.[1] : undefined);
module.exports = { 缺的表 };
