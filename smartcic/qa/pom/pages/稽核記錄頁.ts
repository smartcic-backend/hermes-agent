// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-20）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/稽核記錄.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 稽核記錄設定: ListPageConfig = {
  "path": "/basicsetting/#/audit",
  "listApi": null,
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "來源 IP": null,
    "功能": null,
    "異動內容": null
  },
  "selectFields": {
    "操作動作": null,
    "使用者": null
  },
  "rowActions": {}
};

export type 稽核記錄分頁 = never;
export type 稽核記錄文字欄位 = "來源 IP" | "功能" | "異動內容";
export type 稽核記錄下拉欄位 = "操作動作" | "使用者";
export type 稽核記錄列操作 = never;
export type 稽核記錄視窗 = never;
export type 稽核記錄頁面按鈕 = never;

export class 稽核記錄頁 extends ListPage {
  constructor(page: Page) {
    super(page, 稽核記錄設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 稽核記錄分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 稽核記錄文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 稽核記錄下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 稽核記錄下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 稽核記錄列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 稽核記錄視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 稽核記錄視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 稽核記錄頁面按鈕) { return super.按頁面按鈕(名稱); }
}
