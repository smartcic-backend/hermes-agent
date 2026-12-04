// 資產組態與風險 › 資產組態比對查詢：畫面版篩選（每頁獨立）。
// 由 scripts/pom-gen/gen_filter_specs.mjs 依 2026-11-26 在 .89 的實測產生（state/filter_probe/資產組態比對查詢.json），可以直接手改；
// 重產（--force）會蓋掉手改，改過的頁不要加 --force。每個頁籤 × 欄位對哪一欄是實際篩過看出來的，表頭對不上會紅、不會悄悄跳過。
// 篩選值執行時挑（後端種子列優先，前端篩選頁用表格的值），只讀、不按會寫入的按鈕。
import { 資產組態比對查詢設定 as cfg } from '../../../../../pom/pages/資產組態比對查詢頁';
import { 篩選頁測試 } from '../_lib';

篩選頁測試("資產組態比對查詢（畫面）", cfg, {
  頁籤: {
    // 實測表頭：（沒讀到）；實測出錯：TimeoutError: page.waitForResponse: Timeout 120000ms exceeded while waiting for event "response"
    "(本頁)": {

    },
  },
  不存在欄位: "請輸入 IP",
});
