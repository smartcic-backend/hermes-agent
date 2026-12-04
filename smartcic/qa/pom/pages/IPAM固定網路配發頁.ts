// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-10-14）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IPAM固定網路配發.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IPAM固定網路配發設定: ListPageConfig = {
  "path": "/ipamFixed/#/allocate",
  "listApi": "/ipamapi/ipam/public-ip-customer-allocations/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "Email、配對對象或備註": "search"
  },
  "selectFields": {
    "TWNIC Pool": "root_subnet",
    "區域": "region",
    "子類別": "sub_type",
    "業務類型": null
  },
  "rowActions": {}
};

export type IPAM固定網路配發分頁 = never;
export type IPAM固定網路配發文字欄位 = "Email、配對對象或備註";
export type IPAM固定網路配發下拉欄位 = "TWNIC Pool" | "區域" | "子類別" | "業務類型";
export type IPAM固定網路配發列操作 = never;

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
}
