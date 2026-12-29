// 這個請求會不會改受測系統的資料（Playwright 的 Request）。預設：不是讀取就算寫入，只放行下面列出來的；
// 不用「路徑裡有某個字」猜（12-24 審查：/vpntoken/ 底下的刪除、/twgcb_query_template/ 的新增都被當成查詢放過）。沒列到的寧可多算。
const NOT_WRITE = [
  /\/auth\/(login|token[\w-]*)\/?$/,      // 登入、換 token
  /\/(agg|software)-query\/?$/,           // 用 POST 查列表
  /\/export\/?$/,                         // 匯出：只產生檔案（12-29：只能看的頁按匯出被擋，AI 回報成「下載失敗」的假缺陷）
];
export function isWrite(request) {
  const method = request.method(), u = new URL(request.url());
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return false;
  return !(method === 'POST' && (NOT_WRITE.some((re) => re.test(u.pathname)) || u.searchParams.has('page'))); // 帶分頁＝查列表（弱點管理 POST ?page=&size=）
}
