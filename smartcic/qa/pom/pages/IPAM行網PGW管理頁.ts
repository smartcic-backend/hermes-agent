// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-10-14）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IPAM行網PGW管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IPAM行網PGW管理設定: ListPageConfig = {
  "path": "/ipamMobile/#/pgw",
  "listApi": "/ipamapi/ipam/common-configs/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "AAALoopback": "aaa_loopback__icontains"
  },
  "selectFields": {
    "APN": "apn_name__icontains",
    "配發方式": null,
    "啟用狀態": null,
    "1st RADIUS": "radius_1st__icontains",
    "2nd RADIUS": "radius_2nd__icontains",
    "VAS-AAA": "vas_aaa_name__icontains",
    "VAS-UP": "vas_up_name__icontains"
  },
  "rowActions": {},
  "frontendFilter": true
};

export type IPAM行網PGW管理分頁 = never;
export type IPAM行網PGW管理文字欄位 = "AAALoopback";
export type IPAM行網PGW管理下拉欄位 = "APN" | "配發方式" | "啟用狀態" | "1st RADIUS" | "2nd RADIUS" | "VAS-AAA" | "VAS-UP";
export type IPAM行網PGW管理列操作 = never;

export class IPAM行網PGW管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, IPAM行網PGW管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IPAM行網PGW管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IPAM行網PGW管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IPAM行網PGW管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IPAM行網PGW管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IPAM行網PGW管理列操作) { return super.列操作(含文字, 動作); }
}
