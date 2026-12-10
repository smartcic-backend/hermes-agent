// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-12-09）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 無、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IPAM固定網路配發.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IPAM固定網路配發設定: ListPageConfig = {
  "path": "/ipamFixed/#/allocate",
  "listApi": "/ipamapi/ipam/public-ip-customer-allocations/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": null,
  "textFields": {},
  "selectFields": {},
  "rowActions": {}
};

export type IPAM固定網路配發分頁 = never;
export type IPAM固定網路配發文字欄位 = never;
export type IPAM固定網路配發下拉欄位 = never;
export type IPAM固定網路配發列操作 = never;
export type IPAM固定網路配發視窗 = never;
export type IPAM固定網路配發頁面按鈕 = never;

export class IPAM固定網路配發頁 extends ListPage {
  constructor(page: Page) {
    super(page, IPAM固定網路配發設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IPAM固定網路配發分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IPAM固定網路配發文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IPAM固定網路配發下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IPAM固定網路配發下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IPAM固定網路配發列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IPAM固定網路配發視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IPAM固定網路配發視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IPAM固定網路配發頁面按鈕) { return super.按頁面按鈕(名稱); }
}
