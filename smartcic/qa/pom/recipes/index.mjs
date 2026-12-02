/**
 * 前置資料配方登記表：頁面路徑 → { setup, enter, cleanup }
 *
 * 有些功能要先有特定資料才會出現（例如盤點期限沒到才有「確認」按鈕），探索器和測試自己點不出來。
 * 配方的步驟是業務知識，來源一律是人（系統知識/業務規則/<模組>.md），不要自己推測後加進來。
 *
 *   setup(page, { baseUrl })  建前置資料，回傳之後要用的 ctx（只做一次）
 *   enter(page, ctx)          每次重新載入這一頁之後要做的事（例如選自己建的盤點）
 *   cleanup(page, ctx)        刪掉自己建的資料，best-effort，失敗回傳原因字串
 */
import * as 資產盤點 from './資產盤點.mjs';
import * as IP配發 from './IP配發.mjs';
import * as 掃描排程 from './掃描排程.mjs';
import * as IPAM_v6 from './IPAM_v6.mjs';

export const PAGE_RECIPES = {
  // 步驟來源：系統知識/業務流程/資產管理.md F01（送配發申請 → 配發許可審核），API 測試 01_配發 已驗證
  '/assetsmanager/#/assetsManager/userIpAllotment/approve': {
    name: '送一張兩筆明細的配發申請',
    setup: IP配發.setup,
    enter: IP配發.enter,
    cleanup: IP配發.cleanup,
  },
  // 使用者 11-04：探索只刪自己建的排程（真排程是重置帶進來的，種子不會建）
  '/assetsmanager/#/scan/snmpscan': {
    name: '自建停用的 SNMP 排程',
    setup: 掃描排程.setupSnmp,
    enter: 掃描排程.enter,
    cleanup: 掃描排程.cleanup,
  },
  '/assetsmanager/#/scan/ScanTask': {
    name: '自建停用的 Nmap 排程',
    setup: 掃描排程.setupNmap,
    enter: 掃描排程.enter,
    cleanup: 掃描排程.cleanup,
  },
  '/assetsmanager/#/confirmCheck': {
    name: '自建期限未到的盤點',
    setup: 資產盤點.setup,
    enter: 資產盤點.enterConfirmCheck,
    cleanup: 資產盤點.cleanup,
  },
  // 使用者 11-05：列表空的頁釋回沒測到；步驟 11-05 用 _probe_ipv6_recipe.mjs 手動以 API 做到底
  '/ipamFixed/#/allocate/v6': {
    name: '自建一筆 IPv6 /64 固網配發',
    setup: IPAM_v6.setupFixed,
    enter: IPAM_v6.enter,
    cleanup: IPAM_v6.cleanup,
  },
  '/ipamMobile/#/mobileAllocate/v6': {
    name: '自建一筆 IPv6 行網直接配發',
    setup: IPAM_v6.setupMobile,
    enter: IPAM_v6.enter,
    cleanup: IPAM_v6.cleanup,
  },
};
