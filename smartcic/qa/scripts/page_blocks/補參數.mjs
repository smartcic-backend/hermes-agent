// 頁面物件沒錄到查詢參數的篩選欄位，人工從 API 文件（/<模組>api/schema/）對應的（11-24 起；12-16 從 pom/參數_API文件補.json 搬來）。不產檔：
//   pom/lib/models.ts 讀頁面物件時只補 param 是 null 的欄位，錄到的永遠優先；gen_filter_specs.mjs 產畫面篩選時也用。
//   補參數＝{ 欄位: { <篩選欄位>: <參數> }, 回應欄位?: { <參數>: <回應裡的欄位> } }
//   回應欄位：參數名跟回應欄位不同名的（11-26 畫面實測：revoke_ip 篩 RevokeIPs、swap_target 篩 SwapDetail__SwapTarget）。
//   對錯由篩選測試驗：參數無效會在「後端沒套用」檢查變紅。
export default { 區塊: ['補參數'] };
