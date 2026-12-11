// 探索填必填時下拉／搜尋框要填什麼（12-11 取代 config/explore_form_values.json：規則是程式邏輯，不是人手維護的對照表）。
// 由來：11-04 IP配發申請 明細的一級維運／作業系統／機房位置選第一個選項加不進去，明細 0 筆「送出申請」就一直是灰的；
// 值取自跑得過的業務流程（資產管理 F01_IP配發.flow.spec.ts）。deep_explore.mjs 的 fillRequired、pickIpTiles 用。
export const SEED_TAG = 'QA-SEED'; // 種子程式建的資料都帶這個（scripts/seed/*）

// 欄位特徵 → 值。回傳 null＝沒規則，照原本的「種子用過的選項，沒有就選第一個」。
export function formValue(label, { username } = {}) {
  const k = String(label || '').replace(/[：:*\s]/g, '');
  if (!k) return null;
  // 人員欄位（一級維運、設計人員、負責人…）：選登入的測試帳號，選別人後面的簽核流程會卡在別人身上
  if (/(維運|人員|負責人)$/.test(k)) return username || null;
  // 設備類型：選實體設備，明細才會帶 SwitchPort，配發許可各頁籤才有「配發回覆」「內容」按鈕（seed_asset.mjs 11-17）
  if (k === '設備類型') return '實體設備';
  // 搜尋網段（IP 方塊樹）：seed_asset.mjs 建的「API測試網段」192.0.2.0（文件專用網段）
  if (k === '搜尋網段') return '192.0.2.0';
  // 其他下拉：有種子建的選項就選種子（作業系統 QA-SEED-Windows、機房位置 QA-SEED-機房A…），種子資料各頁都對得上
  return SEED_TAG;
}
