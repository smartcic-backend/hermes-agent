// 資產管理的種子申請單：應該有哪幾張、怎麼在 .89 上認出來。只寫在這裡，補種子、檢查、測試都讀這份。
//
// 不記單號：單子的現況只有受測系統知道，自己另外記一份，換一台跑或被別人動過就過期（12-24：本機補了新單，.112 照舊單號找不到、重建又被擋）。
// 認法只有一條：狀態對、說明文字完全一樣、最早建的那張。說明文字寫著它該在的狀態，被核可／抽單走的不會認錯；
// 探索「重新申請」複製出來的文字一樣但比較晚建。
// 寫成 .cjs：Playwright 的 .ts 也要用。
'use strict';
const TAG = 'QA-SEED';
const AM = '/assetsmanagerapi/assetsmanager/';

const 單 = (名稱, 欄, 頁, 狀態們, 例外 = {}) => ({
  名稱, 頁, 狀態欄: `${欄}Status`, 說明欄: `${欄}Reason`, 單號欄: `${欄}Code`,
  說明: Object.fromEntries(狀態們.map((st) => [st, 例外[st] || `${TAG} ${名稱}-${st}`])),
});
const 種子單 = {
  // 已配發＝「指派」那一步系統自動產生的單，不另外核可一張：核可會多配出一顆 IP
  'ip-apply': 單('配發', 'Apply', '/assetsManager/userIpAllotment/apply', ['approve', 'allotment', 'draw', 'cancel'], { approve: `${TAG} 指派` }),
  'ip-revoke': 單('回收', 'Revoke', '/assetsManager/userIpRevoke/apply', ['apply', 'approve', 'draw', 'cancel']),
  'ip-admin-swap': 單('變更', 'Swap', '/assetsManager/userIpChange/apply', ['apply', 'approve', 'draw', 'cancel']),
};

/** 列表 API → 是哪一種種子單；不是這三種回 undefined */
const 種類of = (listApi = '') => Object.keys(種子單).find((k) => String(listApi).replace(/\/$/, '').endsWith(`/${k}`));

/** 查這張種子用的參數。說明一定要帶：單子有幾千張，只看前幾百張會漏掉舊的種子 */
function 查詢(種類, 狀態) {
  const K = 種子單[種類];
  return { [K.狀態欄]: 狀態, [`${K.說明欄}__icontains`]: K.說明[狀態] };
}

/** 從查到的列挑出種子那張；沒有回 null */
function 挑(rows, 種類, 狀態) {
  const K = 種子單[種類];
  return rows.filter((d) => d[K.狀態欄] === 狀態 && d[K.說明欄] === K.說明[狀態]).sort((a, b) => a.id - b.id)[0] ?? null;
}

/** 到受測系統找這張種子。get(網址, 頁) 要回列，讀不到要丟錯（當成「沒有」會重複建） */
const 找種子單 = async (get, 種類, 狀態) => 挑(await get(`${AM}${種類}/?${new URLSearchParams({ ...查詢(種類, 狀態), page: 1, size: 500 })}`, 種子單[種類].頁), 種類, 狀態);

module.exports = { 種子單, 種類of, 查詢, 挑, 找種子單 };
