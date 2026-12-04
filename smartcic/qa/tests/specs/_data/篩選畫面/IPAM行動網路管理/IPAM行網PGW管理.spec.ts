// IPAM行動網路管理 › IPAM行網PGW管理：畫面版篩選（每頁獨立）。
// 由 scripts/pom-gen/gen_filter_specs.mjs 依 2026-11-26 在 .89 的實測產生（state/filter_probe/IPAM行網PGW管理.json），可以直接手改；
// 重產（--force）會蓋掉手改，改過的頁不要加 --force。每個頁籤 × 欄位對哪一欄是實際篩過看出來的，表頭對不上會紅、不會悄悄跳過。
// 篩選值執行時挑（後端種子列優先，前端篩選頁用表格的值），只讀、不按會寫入的按鈕。
import { IPAM行網PGW管理設定 as cfg } from '../../../../../pom/pages/IPAM行網PGW管理頁';
import { 篩選頁測試 } from '../_lib';

篩選頁測試("IPAM行網PGW管理（畫面）", cfg, {
  頁籤: {
    // 實測表頭：APN｜配發方式｜AAALoopback｜RADIUS-1｜RADIUS-2｜VAS-AAA｜VAS-UP｜5G Loopback｜5G RADIUS-1｜5G RADIUS-2｜啟用狀態｜功能
    "(本頁)": {
      "AAALoopback": { 種類: "文字", 表格欄: null, 原因: "同名欄「AAALoopback」第一頁沒有可用的值（實測拿「未設定」（表格「5G Loopback」欄（第一個有值的列））篩不到），無法確認對應" },
      "APN": { 種類: "下拉", 表格欄: "APN" },
      "配發方式": { 種類: "下拉", 表格欄: "配發方式" },
      "啟用狀態": { 種類: "下拉", 表格欄: "啟用狀態" },
      "1st RADIUS": { 種類: "下拉", 表格欄: null, 原因: "這個頁籤的表格沒有「1st RADIUS」對應的欄（實測拿別欄的值篩不到，篩選值不在表格上），畫面無法逐列檢查（後端版 篩選.api 有驗）" },
      "2nd RADIUS": { 種類: "下拉", 表格欄: null, 原因: "這個頁籤的表格沒有「2nd RADIUS」對應的欄（實測拿別欄的值篩不到，篩選值不在表格上），畫面無法逐列檢查（後端版 篩選.api 有驗）" },
      "VAS-AAA": { 種類: "下拉", 表格欄: null, 原因: "同名欄「VAS-AAA」第一頁沒有可用的值（實測拿「CHOPRE1/2/3」（下拉選項）篩不到），無法確認對應" },
      "VAS-UP": { 種類: "下拉", 表格欄: null, 原因: "同名欄「VAS-UP」第一頁沒有可用的值（實測拿「CHOPRE1/2/3」（下拉選項）篩不到），無法確認對應" },
    },
  },
  不存在欄位: "AAALoopback",
});
