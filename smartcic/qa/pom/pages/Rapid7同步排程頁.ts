// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-26）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/Rapid7同步排程.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const Rapid7同步排程設定: ListPageConfig = {
  "path": "/vms/#/grpcrapid7",
  "listApi": null,
  "statusParam": null,
  "tabs": {},
  "filterOpener": null,
  "textFields": {},
  "selectFields": {},
  "rowActions": {
    "本頁": {
      "紀錄": "icon-log",
      "啟動": "el-icon-video-play",
      "複製": "el-icon-document-copy",
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete",
      "暫停": "el-icon-video-pause"
    }
  },
  "pageButtons": [
    "新增"
  ],
  "dialogs": {
    "新增 rapid7": {
      "fields": [
        {
          "name": "標題",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 標題 ："
        },
        {
          "name": "描述",
          "kind": "text",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "Rapid7 主機",
          "kind": "text",
          "role": "textbox",
          "ariaName": "Rapid7 主機 ："
        },
        {
          "name": "port",
          "kind": "text",
          "role": "spinbutton",
          "ariaName": "port ："
        },
        {
          "name": "API 版本",
          "kind": "text",
          "role": "textbox",
          "ariaName": "API 版本 ："
        },
        {
          "name": "API 帳號",
          "kind": "text",
          "role": "textbox",
          "ariaName": "API 帳號 ："
        },
        {
          "name": "API 密碼",
          "kind": "text",
          "role": "textbox",
          "ariaName": "API 密碼 ："
        },
        {
          "name": "同步條件",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 同步條件 ："
        },
        {
          "name": "是否啟動",
          "kind": "switch",
          "role": "switch",
          "ariaName": "是否啟動 ："
        },
        {
          "name": "排程",
          "kind": "select",
          "required": true
        },
        {
          "name": "排程通知",
          "kind": "switch"
        },
        {
          "name": "保留期限",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 保留期限 ："
        },
        {
          "name": "強制掃描",
          "kind": "switch",
          "role": "switch",
          "ariaName": "強制掃描 ："
        },
        {
          "name": "是否覆寫",
          "kind": "switch",
          "role": "switch",
          "ariaName": "是否覆寫 ："
        },
        {
          "name": "排程通知 ",
          "role": "switch",
          "ariaName": "排程通知  ："
        },
        {
          "name": "收信人",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 收信人 ："
        },
        {
          "name": "執行成功",
          "role": "checkbox",
          "ariaName": "執行成功"
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "儲存",
        "關閉此標籤"
      ]
    },
    "提醒｜el-icon-close": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "編輯 rapid7": {
      "fields": [
        {
          "name": "標題",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 標題 ："
        },
        {
          "name": "描述",
          "kind": "text",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "Rapid7 主機",
          "kind": "text",
          "role": "textbox",
          "ariaName": "Rapid7 主機 ："
        },
        {
          "name": "port",
          "kind": "text",
          "role": "spinbutton",
          "ariaName": "port ："
        },
        {
          "name": "API 版本",
          "kind": "text",
          "role": "textbox",
          "ariaName": "API 版本 ："
        },
        {
          "name": "API 帳號",
          "kind": "text",
          "role": "textbox",
          "ariaName": "API 帳號 ："
        },
        {
          "name": "API 密碼",
          "kind": "text",
          "role": "textbox",
          "ariaName": "API 密碼 ："
        },
        {
          "name": "同步條件",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 同步條件 ："
        },
        {
          "name": "是否啟動",
          "kind": "switch",
          "role": "switch",
          "ariaName": "是否啟動 ："
        },
        {
          "name": "排程",
          "kind": "select",
          "required": true
        },
        {
          "name": "排程通知",
          "kind": "switch"
        },
        {
          "name": "收信人",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 收信人 ："
        },
        {
          "name": "保留期限",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 保留期限 ："
        },
        {
          "name": "強制掃描",
          "kind": "switch",
          "role": "switch",
          "ariaName": "強制掃描 ："
        },
        {
          "name": "是否覆寫",
          "kind": "switch",
          "role": "switch",
          "ariaName": "是否覆寫 ："
        },
        {
          "name": "排程通知 ",
          "role": "switch",
          "ariaName": "排程通知  ："
        },
        {
          "name": "執行成功",
          "role": "checkbox",
          "ariaName": "執行成功"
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
    }
  }
};

export type Rapid7同步排程分頁 = never;
export type Rapid7同步排程文字欄位 = never;
export type Rapid7同步排程下拉欄位 = never;
export type Rapid7同步排程列操作 = "紀錄" | "啟動" | "複製" | "編輯" | "刪除" | "暫停";
export type Rapid7同步排程視窗 = "新增 rapid7" | "提醒｜el-icon-close" | "編輯 rapid7" | "提醒｜刪除";
export type Rapid7同步排程頁面按鈕 = "新增";

export class Rapid7同步排程頁 extends ListPage {
  constructor(page: Page) {
    super(page, Rapid7同步排程設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: Rapid7同步排程分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: Rapid7同步排程文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: Rapid7同步排程下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: Rapid7同步排程下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: Rapid7同步排程列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: Rapid7同步排程視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: Rapid7同步排程視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: Rapid7同步排程頁面按鈕) { return super.按頁面按鈕(名稱); }
}
