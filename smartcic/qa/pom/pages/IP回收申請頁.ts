// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-12-10）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 無、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IP回收申請.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IP回收申請設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/userIpRevoke/apply",
  "listApi": "/assetsmanagerapi/assetsmanager/ip-revoke/",
  "statusParam": null,
  "tabs": {
    "申請中": null,
    "已核可": null,
    "已抽單": null,
    "已退回": null
  },
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "申請序號": "RevokeCode__icontains",
    "申請說明": "RevokeReason__icontains",
    "查詢申請IP，請輸入完整IP": null,
    "退回說明": "CancelReason__icontains"
  },
  "selectFields": {
    "申請人員": "ApplyBy__icontains",
    "是否預回收": null,
    "核准人員": "ApproveBy__icontains"
  },
  "rowActions": {},
  "pageButtons": [
    "匯出",
    "新增"
  ]
};

export type IP回收申請分頁 = "申請中" | "已核可" | "已抽單" | "已退回";
export type IP回收申請文字欄位 = "申請序號" | "申請說明" | "查詢申請IP，請輸入完整IP" | "退回說明";
export type IP回收申請下拉欄位 = "申請人員" | "是否預回收" | "核准人員";
export type IP回收申請列操作 = never;
export type IP回收申請視窗 = never;
export type IP回收申請頁面按鈕 = "匯出" | "新增";

export class IP回收申請頁 extends ListPage {
  constructor(page: Page) {
    super(page, IP回收申請設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IP回收申請分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IP回收申請文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IP回收申請下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IP回收申請下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IP回收申請列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IP回收申請視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IP回收申請視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IP回收申請頁面按鈕) { return super.按頁面按鈕(名稱); }
}
