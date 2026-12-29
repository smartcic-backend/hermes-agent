// 資產管理的種子：每顆 IP 最後該長怎樣、申請單應該有哪幾張、怎麼在受測系統上認出來。只寫在這裡，補種子、檢查、測試都讀這份。
//
// 申請單不記單號：單子的現況只有受測系統知道，自己另外記一份，換一台跑或被別人動過就過期（12-24：本機補了新單，.112 照舊單號找不到、重建又被擋）。
// 認法只有一條：狀態對、說明文字完全一樣、最早建的那張。說明文字寫著它該在的狀態，被核可／抽單走的不會認錯；
// 探索「重新申請」複製出來的文字一樣但比較晚建。
// 寫成 .cjs：Playwright 的 .ts 也要用。
'use strict';
const TAG = 'QA-SEED';
const AM = '/assetsmanagerapi/assetsmanager/';
const 員工 = 'qa_no_ipam'; // seed_basicsetting 建的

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

/** 每種單的每個狀態用哪一顆 IP 建（配發單不指定 IP） */
const 單的IP = {
  'ip-revoke': { apply: '10.99.1.5', approve: '10.99.1.6', draw: '10.99.1.7', cancel: '10.99.1.11' },
  'ip-admin-swap': { apply: '10.99.1.8', approve: '10.99.1.9', draw: '10.99.1.10', cancel: '10.99.1.12' },
};

/**
 * 種子 IP 該長怎樣：[一級維運, 二級維運]；null＝未配發。10.99.1.0/28 裡沒列的都是未配發。
 * 建單前：核可的單會把 IP 改掉（回收→未配發、變更→換一級），那張單還沒建時 IP 要先是這樣。沒寫＝跟最後一樣
 */
const 種子IP = (管理者) => ({
  '10.99.1.5': { 最後: [管理者, ''] },
  '10.99.1.6': { 最後: null, 建單前: [管理者, ''], 單: ['ip-revoke', 'approve'] },
  '10.99.1.7': { 最後: [管理者, ''] },
  '10.99.1.8': { 最後: [管理者, 員工] },
  '10.99.1.9': { 最後: [員工, 員工], 建單前: [管理者, 員工], 單: ['ip-admin-swap', 'approve'] },
  '10.99.1.10': { 最後: [管理者, 員工] },
  '10.99.1.11': { 最後: [員工, ''] },
  '10.99.1.12': { 最後: [員工, ''] },
  // 畫面測試用（API 測試只拿 192.0.2.100～.249）：匯入「資產變更」要兩個維運人員都有的 IP；Hostname篩選 要找得到 DCN。
  // 192.0.2.250 留給匯入「資產指派」當未配發的 IP，不要配出去
  '192.0.2.251': { 最後: [管理者, 員工], Hostname: 'QA-SEED-DCN-251' },
});

/** 查 IP 現在的樣子：這條 POST 是查詢，不會寫入 */
const IP查詢 = (條件) => ({
  網址: `${AM}assets-inspect-data/agg-query/`, 頁: '/twmadmin/illegal',
  內容: { search_source: 'network-ip-status', filter_syntax: 條件, sort: '', sort_by: 'asc', group_by: '', aggregation_syntax: '', aggregation_operate_columns: '' },
});
/** 查到的列 → 跟 種子IP 同一種寫法：[一級, 二級]；null＝未配發 */
const IP現況 = (row) => (row.allotted ? [row.firstipuserlink__username__username || '', row.secondipuserlink__username__username || ''] : null);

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

module.exports = { 員工, 種子IP, 單的IP, IP查詢, IP現況, 種子單, 種類of, 查詢, 挑, 找種子單 };
