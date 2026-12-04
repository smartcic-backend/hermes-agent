// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IP清除使用.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IP清除使用設定: ListPageConfig = {
  "path": "/assetsmanager/#/twmadmin/TwmRevoke",
  "listApi": "/assetsmanagerapi/assetsmanager/assets-inspect-data/agg-query/",
  "listMethod": "POST",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "請輸入 IP": "ip = '%{v}'",
    "請輸入 Hostname": "hostname = '%{v}'",
    "請輸入作業系統": "os = '%{v}'"
  },
  "selectFields": {},
  "rowActions": {
    "本頁": {
      "清除使用": "icon-clear-use"
    }
  },
  "dialogs": {
    "IP": {
      "fields": [
        {
          "name": "id",
          "kind": "other"
        },
        {
          "name": "ip_address",
          "kind": "other"
        },
        {
          "name": "raw",
          "kind": "other"
        },
        {
          "name": "os",
          "kind": "other"
        },
        {
          "name": "hostname",
          "kind": "other"
        },
        {
          "name": "created_at",
          "kind": "other"
        },
        {
          "name": "ip",
          "kind": "other"
        },
        {
          "name": "update_at",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "取消"
      ]
    },
    "提醒｜icon-clear-use": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "提醒｜已選清除使用": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    }
  }
};

export type IP清除使用分頁 = never;
export type IP清除使用文字欄位 = "請輸入 IP" | "請輸入 Hostname" | "請輸入作業系統";
export type IP清除使用下拉欄位 = never;
export type IP清除使用列操作 = "清除使用";
export type IP清除使用視窗 = "IP" | "提醒｜icon-clear-use" | "提醒｜已選清除使用";
export type IP清除使用頁面按鈕 = never;

export class IP清除使用頁 extends ListPage {
  constructor(page: Page) {
    super(page, IP清除使用設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IP清除使用分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IP清除使用文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IP清除使用下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IP清除使用下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IP清除使用列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IP清除使用視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IP清除使用視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IP清除使用頁面按鈕) { return super.按頁面按鈕(名稱); }
}
