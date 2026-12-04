// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/機房地點管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 機房地點管理設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/DataCenter",
  "listApi": null,
  "statusParam": null,
  "tabs": {},
  "filterOpener": null,
  "textFields": {},
  "selectFields": {},
  "rowActions": {
    "本頁": {
      "複製": "el-icon-document-copy",
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete"
    }
  },
  "pageButtons": [
    "新增"
  ],
  "keywordPlaceholder": "關鍵字",
  "dialogs": {
    "新增機房位置": {
      "fields": [
        {
          "name": "代號",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 代號 ："
        },
        {
          "name": "名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 名稱 ："
        },
        {
          "name": "地點",
          "kind": "text",
          "role": "textbox",
          "ariaName": "地點 ："
        },
        {
          "name": "描述",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "模組檔案上傳",
          "kind": "upload"
        }
      ],
      "buttons": [
        "",
        "",
        " 將檔案拖到此處，或點擊上傳",
        "取消",
        "儲存"
      ]
    },
    "編輯機房位置": {
      "fields": [
        {
          "name": "代號",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 代號 ："
        },
        {
          "name": "名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 名稱 ："
        },
        {
          "name": "地點",
          "kind": "text",
          "role": "textbox",
          "ariaName": "地點 ："
        },
        {
          "name": "描述",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "模組檔案上傳",
          "kind": "upload"
        }
      ],
      "buttons": [
        "",
        "",
        " 將檔案拖到此處，或點擊上傳",
        "取消",
        "儲存"
      ]
    },
    "提醒｜刪除": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "提醒｜刪除已選": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    }
  }
};

export type 機房地點管理分頁 = never;
export type 機房地點管理文字欄位 = never;
export type 機房地點管理下拉欄位 = never;
export type 機房地點管理列操作 = "複製" | "編輯" | "刪除";
export type 機房地點管理視窗 = "新增機房位置" | "編輯機房位置" | "提醒｜刪除" | "提醒｜刪除已選";
export type 機房地點管理頁面按鈕 = "新增";

export class 機房地點管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 機房地點管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 機房地點管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 機房地點管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 機房地點管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 機房地點管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 機房地點管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 機房地點管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 機房地點管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 機房地點管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
