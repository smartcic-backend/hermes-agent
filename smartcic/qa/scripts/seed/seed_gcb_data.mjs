// 資產組態與風險（gcb）的種子資料（12-11 從 seed_gcb.mjs 拆出來：種子程式建它，探索的「種子答案」照它算筆數，同一份）。
export const TAG = 'QA-SEED';

// ───────── 種子資料定義 ─────────
// GCB 項目：範本要選「類型＋產品＋GCB 項目」，空環境三樣都沒有，先建一個測試用產品和兩個項目
export const INDEX = { gcb_type: '作業系統', gcb_type_code: '01', product_name: `${TAG} 測試作業系統`, product_code: '901', gcb_count: 2 };
export const ITEMS = [
  // twgcb_id 最多 20 字（後端 400，10-28 實測），所以用 QA- 不用 QA-SEED-
  { twgcb_id: 'QA-TWGCB-01-901-0001', policy_name: `${TAG} 密碼最小長度`, category: '帳戶原則', gcb_value: '12' },
  { twgcb_id: 'QA-TWGCB-01-901-0002', policy_name: `${TAG} 停用來賓帳戶`, category: '本機原則', gcb_value: '已停用' },
].map((x) => ({ ...x, gpo_name: `${TAG} GPO`, description: `${TAG} 種子項目`, configuration_method: '', notes: TAG, gcb_type: INDEX.gcb_type, product_name: INDEX.product_name, gpo_path: '' }));
export const TEMPLATES = [
  { name: `${TAG} 組態範本`, gcb_type_code: INDEX.gcb_type_code, product_name: [INDEX.product_name], gcb_ids: ITEMS.map((x) => x.twgcb_id), gcb_names: ITEMS.map((x) => x.policy_name), description: `${TAG} 啟用中的範本`, is_active: true },
  { name: `${TAG} 停用範本`, gcb_type_code: INDEX.gcb_type_code, product_name: [INDEX.product_name], gcb_ids: [ITEMS[0].twgcb_id], gcb_names: [ITEMS[0].policy_name], description: `${TAG} 停用的範本`, is_active: false },
];
// 機關 OID 用 QA 開頭，不會撞到真的統編
export const ORGS = [
  { org_oid: 'QA-SEED-OID-001', org_name: `${TAG} 測試機關甲`, group_name: `${TAG} 資產群組A` },
  { org_oid: 'QA-SEED-OID-002', org_name: `${TAG} 測試機關乙`, group_name: `${TAG} 資產群組B` },
];
export const SCHEDULES = [
  { task_type: 'gcb_compare', title: `${TAG} 範本比對排程`, description: `${TAG} 停用，不會執行`, status: 'disabled', schedule_type: 'crontab', crontab_display: '0 3 * * *', task_email_enabled: false, task_email_to: [] },
  { task_type: 'cpe_online_update', title: `${TAG} CPE 更新排程`, description: `${TAG} 停用，不會執行`, status: 'disabled', schedule_type: 'interval', interval_every: 1, interval_period: 'days', task_email_enabled: false, task_email_to: [] },
];
// 未授權軟體：樣式用不可能出現的軟體名，不會命中真的資產
export const ENTRIES = [
  { name: `${TAG} 遠端工具（關鍵字）`, match_type: 'keyword', pattern: 'qa-seed-not-a-real-software', severity: 'high', category: 'remote_control', description: TAG, notes: TAG, source: 'manual', reference: '', is_active: true },
  { name: `${TAG} 停用規則（正則）`, match_type: 'regex', pattern: '^qa-seed-regex-\\d+$', severity: 'low', category: 'p2p', description: TAG, notes: TAG, source: 'manual', reference: '', is_active: false },
];
export const NOTIFY = [
  { name: `${TAG} 嚴重違規通報`, severity: 'critical', to_owner: false, cc_manager: false, cc_mails: [], bcc_mails: [], subject: `${TAG} 主旨`, body: `${TAG} 內文`, is_active: false },
];

// 種子答案（探索即測試 ③）：deep_explore 開頁後搜 keyword，列表總筆數要剛好等於 count；itemSel＝種子不在表格時數這種元素
export const SEED_ANSWERS = [
  { page: '/gcb/#/templateManage', keyword: TAG, count: TEMPLATES.length, from: 'seed_gcb TEMPLATES（組態範本、停用範本）' },
  { page: '/gcb/#/orgManage', keyword: TAG, count: ORGS.length, from: 'seed_gcb ORGS（測試機關甲、乙）', itemSel: '.el-scrollbar__view > .box' },
  { page: '/gcb/#/gcbSchedule', keyword: TAG, count: SCHEDULES.length, from: 'seed_gcb SCHEDULES（範本比對、CPE 更新）' },
  { page: '/gcb/#/unauthorizedSoftwarePolicy', keyword: TAG, count: ENTRIES.length, from: 'seed_gcb ENTRIES（關鍵字、正則）' },
  { page: '/gcb/#/alermSet', keyword: TAG, count: NOTIFY.length, from: 'seed_gcb NOTIFY' },
];
