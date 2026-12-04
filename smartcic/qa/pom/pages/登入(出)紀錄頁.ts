// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-20）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/登入(出)紀錄.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 登入_出_紀錄設定: ListPageConfig = {
  "path": "/basicsetting/#/logrecord",
  "listApi": null,
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "來源 IP": null
  },
  "selectFields": {
    "名稱": null,
    "帳號型態": null,
    "狀態": null,
    "動作": null
  },
  "rowActions": {},
  "pageButtons": [
    "下載 CSV"
  ]
};

export type 登入_出_紀錄分頁 = never;
export type 登入_出_紀錄文字欄位 = "來源 IP";
export type 登入_出_紀錄下拉欄位 = "名稱" | "帳號型態" | "狀態" | "動作";
export type 登入_出_紀錄列操作 = never;
export type 登入_出_紀錄視窗 = never;
export type 登入_出_紀錄頁面按鈕 = "下載 CSV";

export class 登入_出_紀錄頁 extends ListPage {
  constructor(page: Page) {
    super(page, 登入_出_紀錄設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 登入_出_紀錄分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 登入_出_紀錄文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 登入_出_紀錄下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 登入_出_紀錄下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 登入_出_紀錄列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 登入_出_紀錄視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 登入_出_紀錄視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 登入_出_紀錄頁面按鈕) { return super.按頁面按鈕(名稱); }
}
