// 管理員維護表：新增/調整一個頁面的 API 監控設定只要在這裡改，不用碰任何
// 已錄製或未來要錄製的測試腳本本身。實際套用邏輯見 tests/fixtures.ts 的
// page fixture（response 事件監聽那一段）。
//
// urlPattern 用 .includes() 比對 response.url()，不是完整 regex——API 路徑常帶
// 查詢字串／動態 ID／分頁參數，包含比對比精確 regex 更不容易因為參數變動失效。

export type ApiMapping = {
  /** 只用於錯誤訊息裡辨識是哪個頁面，跟比對邏輯無關，取好懂的名字即可。 */
  key: string;
  /** 拿來比對 response.url() 是否屬於這個頁面的 API（.includes()）。 */
  urlPattern: string;
  /** API 回應 JSON 裡「資料陣列」欄位路徑，巢狀用 . 分隔，例如 'result.list'。 */
  dataField: string;
  /**
   * API 回應 JSON 裡「總筆數」欄位路徑；沒填就退回用 dataField 陣列長度當總數。
   * 有填的話，除了顯示在錯誤訊息裡，也會拿來跟畫面上「共 N 列/共 N 筆」文字比對
   * （見 tests/fixtures.ts 的 checkTotalText）——這組比對跟 rowSelector 那組「畫面渲染
   * 列數 vs 這批 API 筆數」是不同的兩件事，不要搞混：有分頁時渲染列數本來就會比總筆數少。
   */
  totalField?: string;
  /**
   * 畫面單頁顯示上限。目前 checkRowCount／checkTotalText 都沒有讀這個欄位，純粹是
   * 紀錄用（填了方便日後回頭核對這頁分頁設定），不影響任何比對結果。
   */
  pageSize: number;
  /**
   * （選填）畫面上「一列資料」的 Playwright selector。有填才會做「畫面實際列數
   * vs API 筆數」的自動比對；沒填的話這筆只做 API 健康檢查（狀態碼、JSON 格式），
   * 不比對筆數。
   *
   * 務必用穩定的語意選擇器（getByRole 對應字串、或帶 data-testid 的 CSS），
   * 不要用 CLAUDE.md 已知的坑 3 提到的那種動態編號 class（如 .el-table_14_column_91）
   * ——那類 class 每次渲染都不同，拿來當比對依據只會讓這裡自己變成新的 flaky 來源。
   */
  rowSelector?: string;
};

/**
 * 判斷一個 response 是不是「業務資料 API」，原本只認 /esmanageapi/ 這一個前綴，
 * 但實測發現這套系統其實是好幾個獨立後端掛在同一個網域下、各自用不同前綴
 * （目前已實測確認的：esmanageapi 平台共用/選單權限、authcoreapi 帳號權限、
 * assetsmanagerapi 資產管理、fwauditapi FW規則檢視），只認 /esmanageapi/ 會讓
 * 其他模組自己的業務 API 完全不在監控範圍內、白白漏掉一大半。這裡改成「網址
 * path 的第一段是不是以 api 結尾」的通用判斷，不用每挖到一個新模組就手動加一條
 * 前綴字串——跟 scripts/selector-rules.json 那份「規則檔會隨時間長大」的精神相反，
 * 這裡刻意選一個不用長大的判斷方式。
 */
export function isBusinessApiUrl(url: string): boolean {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return false;
  }
  const firstSegment = pathname.split('/').filter(Boolean)[0] || '';
  return /api$/i.test(firstSegment);
}

/**
 * 業務 API 底下，但不是資料查詢用途的路徑，監控時要排除，不然會被誤判成
 * 「回應不是 JSON」的錯誤。目前已知的一種：文件中心引用的靜態圖片走
 * /esmanageapi/media/...，之後如果發現其他非資料類路徑（例如檔案下載、
 * SSE 長連線）也應該加進來。
 */
export const API_URL_IGNORE_PATTERNS = [
  '/esmanageapi/media/',
  // 已知問題（業務規則 IPAM.md #15）：行網配發表單一打開就用 /16 預覽 UE 切分，Private Pool 比 /16 小時回 404。
  // 使用者 2026-10-15 決定先放行，讓行網配發測試能跑完、截文件畫面；開發修好後移除這一行。
  '/ipamapi/ipam/mappings/private-ip-preview-split/',
  // 2026-11-25 實測：.89 的 module-license/licensed/ 每個頁面載入都回 404（curl 也是），與測試內容無關，
  // 會讓所有 _api／_flow 測試在收尾被「API 監控」判失敗。環境修好後移除這一行。
  '/authcoreapi/module-license/licensed/',
];

/**
 * 偵測到 401 時要不要立刻強制關閉分頁（讓測試馬上因為「頁面已關閉」而中止，
 * 避免後續一連串沒有意義、誤導人的失敗訊息）。
 *
 * 預設關閉：這支 fixture 是全專案共用檔案，第一次上線建議先用「記錄＋在
 * teardown 統一丟出清楚錯誤」的溫和模式觀察一陣子，確認不會誤判、抓到的
 * 401 都是真的異常，再考慮打開這個開關換成立即中止。
 */
export const ABORT_ON_SESSION_EXPIRED = false;

/**
 * 是否啟用整套 API 監控（401/403/404/500 偵測 + 筆數比對）。預設開啟；
 * 如果上線後發現某個時段大量誤判，不用改程式碼，直接在 .env 加一行
 * API_MONITOR_ENABLED=false 就能整套關掉，跟專案其他設定一樣統一走 .env。
 */
export const API_MONITOR_ENABLED_DEFAULT = true;

/**
 * 目前只有 FW規則檢視模組這 4 筆是實測核對過的（各自附註實測日期／方式）。
 * 其他模組還沒補 mapping，只會吃到 isBusinessApiUrl() 那層 401/403/404/500
 * 健康檢查，沒有筆數比對。要補新頁面，一律先用瀏覽器 DevTools 的 Network 分頁
 * 核對過真實回應格式，再照下面已有的格式加一筆——不要用猜的，猜錯的 mapping
 * 比沒有 mapping 更危險。
 */
export const API_MAPPINGS: ApiMapping[] = [
  // 2026-08-18 實測：用瀏覽器打 FW規則檢視 -> 協辦單管理 -> 篩選（表單主旨=ip、
  // 申請者=王）確認過真實回應格式，回應是
  // { page: { size, totalPages, totalResources }, results: [...] }，
  // 篩到 17 筆時畫面 .el-table__row 剛好也是 17 列，數字對得起來。
  {
    key: 'FW規則檢視 - 協辦單管理',
    urlPattern: '/fwauditapi/application-form/formdata/',
    dataField: 'results',
    totalField: 'page.totalResources',
    pageSize: 30,
    rowSelector: '.el-table__row',
  },

  // 以下三筆同樣是 2026-08-18 實測核對過的。
  // （附註：同一次測試也看過「防火牆管理頁」的 smartcenter API，那是完全不同的
  // 另一支 API——沒有 page/results 包裝的裸陣列，只有 2 筆固定代理設定，不會隨
  // 資料量變動，價值不高，故意沒幫它加 mapping，這份設定表裡沒有它。）

  {
    // 同一個 fwauditevent API 在「防火牆稽核啟動」「防火牆Rule盤點」頁面
    // 也會用不同 query string 打（?sync_status=true 等），但那些回應是裸陣列、
    // 沒有 page.totalResources，getByPath 會回傳 undefined，checkRowCount／
    // checkTotalText 都會自動跳過不比對、不會誤判，所以共用同一個 urlPattern 沒關係。
    key: 'FW規則檢視 - 防火牆Rule同步',
    urlPattern: '/fwauditapi/cpfw/fwauditevent/',
    dataField: 'results',
    totalField: 'page.totalResources',
    pageSize: 30,
    rowSelector: '.el-table__row',
  },
  {
    key: 'FW規則檢視 - 防火牆稽核啟動',
    urlPattern: '/fwauditapi/celery/fwauditstart-scheduler/',
    dataField: 'results',
    totalField: 'page.totalResources',
    pageSize: 30,
    rowSelector: '.el-table__row',
  },
  {
    key: 'FW規則檢視 - 防火牆Rule盤點',
    urlPattern: '/fwauditapi/cpfw/fwauditconfirm/',
    dataField: 'results',
    totalField: 'page.totalResources',
    pageSize: 30,
    rowSelector: '.el-table__row',
  },
];
