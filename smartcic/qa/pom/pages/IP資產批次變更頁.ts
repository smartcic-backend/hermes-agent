// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IP資產批次變更.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IP資產批次變更設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/multiStatusChange",
  "listApi": "/assetsmanagerapi/assetsmanager/network-ip-status/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text",
  "textFields": {
    "IP": "ip__icontains",
    "Hostname": "applydetail__Hostname__icontains"
  },
  "selectFields": {
    "一級維運": "firstipuserlink__username__username__icontains",
    "二級維運": "secondipuserlink__username__username__icontains"
  },
  "rowActions": {},
  "pageButtons": [
    "全選"
  ],
  "pageRadios": {
    "Hostname／作業系統": {
      "param": null,
      "values": {
        "Hostname": null,
        "作業系統": null
      }
    }
  }
};

export type IP資產批次變更分頁 = never;
export type IP資產批次變更文字欄位 = "IP" | "Hostname";
export type IP資產批次變更下拉欄位 = "一級維運" | "二級維運";
export type IP資產批次變更列操作 = never;
export type IP資產批次變更視窗 = never;
export type IP資產批次變更頁面按鈕 = "全選";
export type IP資產批次變更頁面切換 = "Hostname" | "作業系統";

export class IP資產批次變更頁 extends ListPage {
  constructor(page: Page) {
    super(page, IP資產批次變更設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IP資產批次變更分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IP資產批次變更文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IP資產批次變更下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IP資產批次變更下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IP資產批次變更列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IP資產批次變更視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IP資產批次變更視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IP資產批次變更頁面按鈕) { return super.按頁面按鈕(名稱); }
  override 切換頁面選項(選項: IP資產批次變更頁面切換) { return super.切換頁面選項(選項); }
}
