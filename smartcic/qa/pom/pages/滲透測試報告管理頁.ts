// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-26）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/滲透測試報告管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 滲透測試報告管理設定: ListPageConfig = {
  "path": "/vms/#/reportManage",
  "listApi": "/fwauditapi/pentest/report/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "單號": "code__icontains",
    "Hostname": "hostname__icontains",
    "作業系統": "os__icontains"
  },
  "selectFields": {
    "掃描類型": null,
    "服務檢出": null,
    "弱點檢出": null,
    "申請單位窗口": "report_user_name"
  },
  "rowActions": {
    "本頁": {
      "權限編輯": "el-icon-user-solid",
      "上傳報告": "el-icon-upload2",
      "刪除": "el-icon-delete"
    }
  },
  "pageButtons": [
    "批次新增",
    "新增報告"
  ]
};

export type 滲透測試報告管理分頁 = never;
export type 滲透測試報告管理文字欄位 = "單號" | "Hostname" | "作業系統";
export type 滲透測試報告管理下拉欄位 = "掃描類型" | "服務檢出" | "弱點檢出" | "申請單位窗口";
export type 滲透測試報告管理列操作 = "權限編輯" | "上傳報告" | "刪除";
export type 滲透測試報告管理視窗 = never;
export type 滲透測試報告管理頁面按鈕 = "批次新增" | "新增報告";

export class 滲透測試報告管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 滲透測試報告管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 滲透測試報告管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 滲透測試報告管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 滲透測試報告管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 滲透測試報告管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 滲透測試報告管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 滲透測試報告管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 滲透測試報告管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 滲透測試報告管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
