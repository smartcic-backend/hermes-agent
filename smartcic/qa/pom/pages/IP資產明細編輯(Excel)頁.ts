// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IP資產明細編輯(Excel).md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IP資產明細編輯_Excel_設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsexcel",
  "listApi": "/assetsmanagerapi/assetsmanager/network-ip-status/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "IP": "ip__icontains",
    "Hostname": "applydetail__Hostname",
    "系統名稱": "applydetail__FunctionName",
    "系統用途": "applydetail__FunctionDescript"
  },
  "selectFields": {
    "一級維運": "firstipuserlink__username__username__icontains",
    "二級維運": "secondipuserlink__username__username__icontains"
  },
  "rowActions": {}
};

export type IP資產明細編輯_Excel_分頁 = never;
export type IP資產明細編輯_Excel_文字欄位 = "IP" | "Hostname" | "系統名稱" | "系統用途";
export type IP資產明細編輯_Excel_下拉欄位 = "一級維運" | "二級維運";
export type IP資產明細編輯_Excel_列操作 = never;
export type IP資產明細編輯_Excel_視窗 = never;
export type IP資產明細編輯_Excel_頁面按鈕 = never;

export class IP資產明細編輯_Excel_頁 extends ListPage {
  constructor(page: Page) {
    super(page, IP資產明細編輯_Excel_設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IP資產明細編輯_Excel_分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IP資產明細編輯_Excel_文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IP資產明細編輯_Excel_下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IP資產明細編輯_Excel_下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IP資產明細編輯_Excel_列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IP資產明細編輯_Excel_視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IP資產明細編輯_Excel_視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IP資產明細編輯_Excel_頁面按鈕) { return super.按頁面按鈕(名稱); }
}
