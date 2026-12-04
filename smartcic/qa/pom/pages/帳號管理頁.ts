// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-20）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 無、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/帳號管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 帳號管理設定: ListPageConfig = {
  "path": "/basicsetting/#/membermanager",
  "listApi": null,
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "關鍵字": null
  },
  "selectFields": {
    "角色": null,
    "帳號類型": null
  },
  "rowActions": {
    "本頁": {
      "複製": "el-icon-document-copy",
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete"
    }
  },
  "pageButtons": [
    "帳號匯入",
    "帳號匯出",
    "新增"
  ],
  "keywordPlaceholder": "搜尋關鍵字"
};

export type 帳號管理分頁 = never;
export type 帳號管理文字欄位 = "關鍵字";
export type 帳號管理下拉欄位 = "角色" | "帳號類型";
export type 帳號管理列操作 = "複製" | "編輯" | "刪除";
export type 帳號管理視窗 = never;
export type 帳號管理頁面按鈕 = "帳號匯入" | "帳號匯出" | "新增";

export class 帳號管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 帳號管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 帳號管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 帳號管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 帳號管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 帳號管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 帳號管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 帳號管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 帳號管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 帳號管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
