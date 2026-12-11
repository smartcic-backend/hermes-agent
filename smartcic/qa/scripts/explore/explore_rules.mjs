// 探索「點進去送出」（會改資料）的排程規則（12-11 從 config/explore_parallel.txt、explore_pilot.txt 搬進程式：
// 規則是程式邏輯，不是人手維護的設定檔）。scripts/explore/explore.mjs 用。
// 唯讀那幾層（只看、移滑鼠、篩選面板、開了就關）：所有模組都可以同時跑，不看這份。
import { scopeKey } from '../lib/lock_scope.mjs';

// 哪些模組不能同時跑：同一把模組鎖（scripts/lib/lock_scope.mjs）＝同一組。目前只有 IPAM 固網、行網同組。
// 其他模組雖然有些會打到同一個後端（資產組態與風險、弱點管理也會寫 assetsmanagerapi），但寫的是各自的資料，不會互相干擾（2026-10-22 使用者確認）。
export const groupOf = (m) => scopeKey(m) || m;

// 同一個模組裡的頁面順序（2026-10-29）：A 頁開頁要讀的資料、B 頁會刪掉 → A 要先跑，不然 A 的結果會變少（或 0 次）。
// explore.mjs 會自動推（A 唯讀時開頁的 GET 對 B 上次點進去送出的 DELETE／PATCH／PUT），這裡只放第一次跑（還沒有送出紀錄）也要照排的。
export const ORDER_RULES = Object.freeze([
  ...['/fwaudit/#/auditevent', '/fwaudit/#/cpfwManager'].map((after) => ({ first: '/fwaudit/#/cpfwDashboard', after, why: '防火牆Rule同步 會刪稽核事件（fwauditevent）、防火牆管理 會刪防火牆（smartcenter）' })),
  { first: '/fwaudit/#/cpfwconfirm', after: '/fwaudit/#/auditevent', why: '防火牆Rule盤點 開頁讀稽核事件' },
  { first: '/fwaudit/#/cpfwSchedule', after: '/fwaudit/#/auditevent', why: '防火牆稽核啟動 開頁讀稽核事件' },
  { first: '/fwaudit/#/auditevent', after: '/fwaudit/#/cpfwManager', why: '防火牆Rule同步 開頁讀防火牆（smartcenter），防火牆管理 會刪（10-29 第一輪刪了 2 筆）' },
]);

// 一個模組的點進去送出分幾條線（2026-11-03 契約_材料包補強.md B）：有 order 關係的頁放同一條線，其餘平均分；整個模組照舊一把模組鎖。
// gcb：7 頁一條線跑 33 分（11-26），機關總覽管理 會改 org、跟 CPE／KBID／資產風險查詢 自動推成同一條線，其他頁彼此沒有關係。
export const SPLIT = Object.freeze({ assetsmanager: 5, gcb: 3 });

// 試跑代表頁：每個模組點進去送出前先跑這一頁，沒過就停這個模組（PRD_材料包順跑.md；2026-10-28 使用者同意由 AI 挑）。
// checks：filter＝有進篩選面板；date＝篩選面板的日期欄位都有操作到；submit＝有打到寫入 API。一律另外檢查「沒點到匯出」。
// 挑法：要有篩選＋日期＋新增視窗、而且新增送得出去；點太久的頁不要（整條線都在等）。
export const PILOTS = Object.freeze([
  // 11-03 從 IP配發申請 換：IP配發申請 點滿 80 下花 16 分；資產負責人核可 10-30 點 46 下、核可會打寫入 API（POST 201）
  { page: '/assetsmanager/#/assetsManager/userIpChange/approve', checks: ['filter', 'date', 'submit'] },
  { page: '/vms/#/reportManage', checks: ['filter', 'date'] },
  { page: '/basicsetting/#/actionAudit', checks: ['filter', 'date'] },
  { page: '/fwaudit/#/applicationManager', checks: ['filter', 'date', 'submit'] },
  { page: '/vpnaudit/#/tokenmanager', checks: ['filter', 'date', 'submit'] },
  { page: '/ipamFixed/#/allocate', checks: ['filter', 'date', 'submit'] },
  // 10-30 從 行動網路配發 換：行動網路配發 新增要選完 Pool 再按「/28」、點網段卡片才送得出去，探索不會；
  // Private Pool 篩選面板、建立時間、編輯儲存 PATCH 200 都有（它會刪 Private Pool 種子，每頁前補種子會補回）
  { page: '/ipamMobile/#/pool/privatePool', checks: ['filter', 'date', 'submit'] },
  { page: '/gcb/#/templateManage', checks: ['filter', 'date', 'submit'] },
].map((p) => ({ ...p, checks: new Set(p.checks) })));
