// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-20）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 無、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/標籤管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 標籤管理設定: ListPageConfig = {
  "path": "/basicsetting/#/tagmanager",
  "listApi": null,
  "statusParam": null,
  "tabs": {},
  "filterOpener": null,
  "textFields": {},
  "selectFields": {},
  "rowActions": {
    "本頁": {
      "複製": "el-icon-document-copy",
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete",
      "el-icon-plus": "el-icon-plus"
    }
  },
  "pageButtons": [
    "新增標籤"
  ]
};

export type 標籤管理分頁 = never;
export type 標籤管理文字欄位 = never;
export type 標籤管理下拉欄位 = never;
export type 標籤管理列操作 = "複製" | "編輯" | "刪除" | "el-icon-plus";
export type 標籤管理視窗 = never;
export type 標籤管理頁面按鈕 = "新增標籤";

export class 標籤管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 標籤管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 標籤管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 標籤管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 標籤管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 標籤管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 標籤管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 標籤管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 標籤管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 標籤管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
