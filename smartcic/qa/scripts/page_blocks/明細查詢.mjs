// 點表格格子打開的明細視窗，前端打的查詢（12-16 起；篩選實測 tests/specs/_probe/篩選對應.spec.ts 記、gen_filter_specs.mjs 寫）。不產檔：篩選後端版直接讀 metadata。
//   明細查詢＝{ <視窗>: { 開啟欄, 請求: { 請求內容，不含 filter_syntax、page、size }, 條件: 'filter_syntax 樣板', 每頁筆數? } }
//   條件樣板裡的 {欄} 換成點的那一列的同名欄（資產CPE查詢 資產清單詳細資訊：agent_fk__software__softwarematch_id = {agent_fk__software__softwarematch_id}）。
//   用途：列表回應沒有的篩選欄位（資產CPE查詢 一列是一個軟體，IP／Hostname／作業系統在明細裡），後端版篩完逐列查明細驗。
export default { 區塊: ['明細查詢'] };
