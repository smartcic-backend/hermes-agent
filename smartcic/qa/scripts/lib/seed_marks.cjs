// 怎麼從資料內容看出是種子：種子腳本建的名稱、網段。新種子用了別的名稱或網段就加在這裡，篩選測試、探測都讀這份。
// 寫成 .cjs：Playwright 的 .ts 也要用。
'use strict';
const 帳號開頭 = 'qa_'; // seed_basicsetting 建的帳號
const 名稱和網段 = [
  'QA-SEED', 'qa-seed', 'QA-IPAM',
  '10.99.1.', '203.0.113.', '198.51.100.', '192.0.2.', '2001:db8', // 資產管理種子網段；其餘是文件專用網段（IPAM、API 測試）
  'CMGA01', 'SRMGA0', 'UPFA01', // IPAM 的 PGW（seed_ipam.mjs PGW_CONFIGS），名稱沒帶 QA 標記
];
const 跳脫 = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const 任一 = (xs) => new RegExp(xs.map(跳脫).join('|'), 'i');

/** 拿去查詢的關鍵字 */
const SEED_MARKS = [...名稱和網段, 帳號開頭];
/** 後端回的一筆 JSON 是不是種子：帳號只認「這筆就是 qa_ 帳號」，別的欄位提到 qa_ 帳號的不算 */
const SEED_RE = 任一([...名稱和網段, `"username":"${帳號開頭}`]);
/** 挑篩選值時優先用哪一列：提到 qa_ 帳號的也算 */
const SEED_ROW_RE = 任一(SEED_MARKS);

module.exports = { SEED_MARKS, SEED_RE, SEED_ROW_RE };
