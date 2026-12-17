// .89 左邊選單（scripts/explore/nav_order.mjs 寫，辦公室打開選單時在背景跑）。不產檔。
//   選單順序＝由上到下第幾個（page_meta 的 order 讀，下拉、清單照這個排）；模組首頁（/<代碼>/#/）記的是上方模組切換選單由左到右第幾個（lib/modules.mjs 照它排模組，12-17）
//   選單狀態＝'新頁面'（選單上有、還沒探索：nav_order 建的只有模組、頁名、網址）／'選單沒有'（metadata 有、.89 選單上已經沒有，開卡問人）
//            ／'已拿掉'、'確認還在'（人回答過，scripts/explore/nav_answer.mjs 寫）；正常＝沒有這塊
export default { 區塊: ['選單順序', '選單狀態'] };
