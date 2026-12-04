// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-12）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IPAM固網變更歷程.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IPAM固網變更歷程設定: ListPageConfig = {
  "path": "/ipamFixed/#/fixedHistory",
  "listApi": "/ipamapi/ipam/lifecycle-history/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "操作對象": "target_display__icontains"
  },
  "selectFields": {
    "操作者": "operator_display_name"
  },
  "rowActions": {},
  "pageRadios": {
    "網段配發／Pool管理": {
      "param": "domain_type",
      "values": {
        "網段配發": "public_ip_allocation",
        "Pool管理": "public_ip_pool"
      }
    }
  },
  "pageSelects": {
    "全部操作類型": {
      "param": "action_type",
      "index": 0
    }
  },
  "keywordPlaceholder": "請輸入欲搜尋的關鍵字"
};

export type IPAM固網變更歷程分頁 = never;
export type IPAM固網變更歷程文字欄位 = "操作對象";
export type IPAM固網變更歷程下拉欄位 = "操作者";
export type IPAM固網變更歷程列操作 = never;
export type IPAM固網變更歷程視窗 = never;
export type IPAM固網變更歷程頁面按鈕 = never;
export type IPAM固網變更歷程頁面切換 = "網段配發" | "Pool管理";
export type IPAM固網變更歷程頁面下拉 = "全部操作類型";

export class IPAM固網變更歷程頁 extends ListPage {
  constructor(page: Page) {
    super(page, IPAM固網變更歷程設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IPAM固網變更歷程分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IPAM固網變更歷程文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IPAM固網變更歷程下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IPAM固網變更歷程下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IPAM固網變更歷程列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IPAM固網變更歷程視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IPAM固網變更歷程視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IPAM固網變更歷程頁面按鈕) { return super.按頁面按鈕(名稱); }
  override 切換頁面選項(選項: IPAM固網變更歷程頁面切換) { return super.切換頁面選項(選項); }
  override 選頁面下拉(名稱: IPAM固網變更歷程頁面下拉, 選項: string) { return super.選頁面下拉(名稱, 選項); }
  override 讀取頁面下拉選項(名稱: IPAM固網變更歷程頁面下拉) { return super.讀取頁面下拉選項(名稱); }
}
