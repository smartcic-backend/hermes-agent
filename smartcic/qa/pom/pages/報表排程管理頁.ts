// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/報表排程管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 報表排程管理設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/IpStatusFilterTask",
  "listApi": null,
  "statusParam": null,
  "tabs": {},
  "filterOpener": null,
  "textFields": {},
  "selectFields": {},
  "rowActions": {
    "本頁": {
      "紀錄": "icon-log",
      "暫停": "el-icon-video-pause",
      "複製": "el-icon-document-copy",
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete",
      "啟動": "el-icon-video-play"
    }
  },
  "keywordPlaceholder": "關鍵字",
  "dialogs": {
    "新增報表排程": {
      "fields": [
        {
          "name": "名稱",
          "kind": "text",
          "role": "textbox",
          "ariaName": "名稱 ："
        },
        {
          "name": "描述",
          "kind": "text",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "是否啟動",
          "kind": "switch",
          "role": "switch",
          "ariaName": "是否啟動 ："
        },
        {
          "name": "排程",
          "kind": "select"
        },
        {
          "name": "收件者",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 收件者 ："
        },
        {
          "name": "副本",
          "kind": "select",
          "role": "combobox",
          "ariaName": "副本 ："
        },
        {
          "name": "密件",
          "kind": "select",
          "role": "combobox",
          "ariaName": "密件 ："
        },
        {
          "name": "主旨",
          "kind": "text",
          "role": "textbox",
          "ariaName": "主旨 ："
        }
      ],
      "buttons": [
        "",
        "",
        "關閉此標籤",
        "取消",
        "儲存"
      ]
    },
    "編輯報表排程": {
      "fields": [
        {
          "name": "名稱",
          "kind": "text",
          "role": "textbox",
          "ariaName": "名稱 ："
        },
        {
          "name": "描述",
          "kind": "text",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "是否啟動",
          "kind": "switch",
          "role": "switch",
          "ariaName": "是否啟動 ："
        },
        {
          "name": "排程",
          "kind": "select"
        },
        {
          "name": "收件者",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 收件者 ："
        },
        {
          "name": "副本",
          "kind": "select",
          "role": "combobox",
          "ariaName": "副本 ："
        },
        {
          "name": "密件",
          "kind": "select",
          "role": "combobox",
          "ariaName": "密件 ："
        },
        {
          "name": "主旨",
          "kind": "text",
          "role": "textbox",
          "ariaName": "主旨 ："
        }
      ],
      "buttons": [
        "",
        "",
        "關閉此標籤",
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

export type 報表排程管理分頁 = never;
export type 報表排程管理文字欄位 = never;
export type 報表排程管理下拉欄位 = never;
export type 報表排程管理列操作 = "紀錄" | "暫停" | "複製" | "編輯" | "刪除" | "啟動";
export type 報表排程管理視窗 = "新增報表排程" | "編輯報表排程" | "提醒｜刪除" | "提醒｜刪除已選";
export type 報表排程管理頁面按鈕 = never;

export class 報表排程管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 報表排程管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 報表排程管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 報表排程管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 報表排程管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 報表排程管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 報表排程管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 報表排程管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 報表排程管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 報表排程管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
