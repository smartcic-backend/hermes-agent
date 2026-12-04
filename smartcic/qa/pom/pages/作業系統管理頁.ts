// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/作業系統管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 作業系統管理設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/DeviceOs",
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
  "keywordPlaceholder": "請輸入關鍵字",
  "dialogs": {
    "新增作業系統": {
      "fields": [
        {
          "name": "名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 名稱 ："
        },
        {
          "name": "供應商",
          "kind": "text",
          "role": "textbox",
          "ariaName": "供應商 ："
        },
        {
          "name": "類別",
          "kind": "text",
          "role": "textbox",
          "ariaName": "類別 ："
        },
        {
          "name": "描述",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "結束支援",
          "kind": "switch",
          "role": "switch",
          "ariaName": "結束支援 ："
        },
        {
          "name": "結束支援時間",
          "kind": "date",
          "role": "combobox",
          "ariaName": "結束支援時間 ："
        },
        {
          "name": "結束支援說明",
          "kind": "text",
          "role": "textbox",
          "ariaName": "結束支援說明 ："
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "儲存"
      ]
    },
    "編輯作業系統": {
      "fields": [
        {
          "name": "名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 名稱 ："
        },
        {
          "name": "供應商",
          "kind": "text",
          "role": "textbox",
          "ariaName": "供應商 ："
        },
        {
          "name": "類別",
          "kind": "text",
          "role": "textbox",
          "ariaName": "類別 ："
        },
        {
          "name": "描述",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "結束支援",
          "kind": "switch",
          "role": "switch",
          "ariaName": "結束支援 ："
        },
        {
          "name": "結束支援時間",
          "kind": "date",
          "role": "combobox",
          "ariaName": "結束支援時間 ："
        },
        {
          "name": "結束支援說明",
          "kind": "text",
          "role": "textbox",
          "ariaName": "結束支援說明 ："
        }
      ],
      "buttons": [
        "",
        "",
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

export type 作業系統管理分頁 = never;
export type 作業系統管理文字欄位 = never;
export type 作業系統管理下拉欄位 = never;
export type 作業系統管理列操作 = "複製" | "編輯" | "刪除";
export type 作業系統管理視窗 = "新增作業系統" | "編輯作業系統" | "提醒｜刪除" | "提醒｜刪除已選";
export type 作業系統管理頁面按鈕 = "新增";

export class 作業系統管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 作業系統管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 作業系統管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 作業系統管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 作業系統管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 作業系統管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 作業系統管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 作業系統管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 作業系統管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 作業系統管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
