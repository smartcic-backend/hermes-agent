// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-10-07）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/使用者查詢RAS紀錄.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 使用者查詢RAS紀錄設定: ListPageConfig = {
  "path": "/vpnaudit/#/apiaudit",
  "listApi": "/fwauditapi/vpntoken/apiaudit/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "使用者部門": "user_department_display__icontains"
  },
  "selectFields": {
    "使用者帳號": "username__icontains",
    "使用者名稱": "user_display_name__icontains"
  },
  "rowActions": {}
};

export type 使用者查詢RAS紀錄分頁 = never;
export type 使用者查詢RAS紀錄文字欄位 = "使用者部門";
export type 使用者查詢RAS紀錄下拉欄位 = "使用者帳號" | "使用者名稱";
export type 使用者查詢RAS紀錄列操作 = never;

export class 使用者查詢RAS紀錄頁 extends ListPage {
  constructor(page: Page) {
    super(page, 使用者查詢RAS紀錄設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 使用者查詢RAS紀錄分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 使用者查詢RAS紀錄文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 使用者查詢RAS紀錄下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 使用者查詢RAS紀錄下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 使用者查詢RAS紀錄列操作) { return super.列操作(含文字, 動作); }
}
