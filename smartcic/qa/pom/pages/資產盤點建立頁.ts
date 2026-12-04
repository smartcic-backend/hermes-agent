// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/資產盤點建立.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 資產盤點建立設定: ListPageConfig = {
  "path": "/assetsmanager/#/confirmRequest",
  "listApi": null,
  "statusParam": null,
  "tabs": {},
  "filterOpener": null,
  "textFields": {},
  "selectFields": {},
  "rowActions": {
    "本頁": {
      "寄送明細": "el-icon-message",
      "複製": "el-icon-document-copy",
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete"
    }
  },
  "pageButtons": [
    "無法確認原因編輯",
    "新增"
  ],
  "dialogs": {
    "無法確認原因管理": {
      "fields": [
        {
          "name": "不可為空白",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "不可為空白"
        },
        {
          "name": "不可為空白",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "不可為空白",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "不可為空白",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "不可為空白",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "不可為空白",
          "kind": "text",
          "unlabeled": true
        }
      ],
      "buttons": [
        "刪除",
        ""
      ]
    },
    "（無標題）｜刪除": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "新增資產盤點": {
      "fields": [
        {
          "name": "盤點事件",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 盤點事件 ："
        },
        {
          "name": "描述",
          "kind": "text",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "盤點期間",
          "kind": "date",
          "required": true,
          "inputs": 2,
          "role": "combobox",
          "ariaName": "* 盤點期間 ："
        },
        {
          "name": "盤點通知",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 盤點通知 ："
        },
        {
          "name": "盤點次數",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 盤點次數 ："
        },
        {
          "name": "標題",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 標題 ："
        },
        {
          "name": "內文",
          "kind": "radio",
          "required": true
        },
        {
          "name": "副本通知",
          "kind": "select",
          "role": "combobox",
          "ariaName": "副本通知 ："
        },
        {
          "name": "是否啟動",
          "kind": "switch",
          "role": "switch",
          "ariaName": "是否啟動 ："
        },
        {
          "name": "排程通知",
          "kind": "switch"
        },
        {
          "name": "盤點到期日",
          "role": "combobox",
          "ariaName": "盤點到期日"
        },
        {
          "name": "編輯",
          "role": "radio",
          "ariaName": "編輯"
        },
        {
          "name": "雙欄",
          "role": "radio",
          "ariaName": "雙欄"
        },
        {
          "name": "預覽",
          "role": "radio",
          "ariaName": "預覽"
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
        "儲存"
      ]
    },
    "提醒｜el-icon-close": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "將此次盤點明細資料，透過Email寄送，未指定收件者，系統將會寄送給目前登入者帳": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "編輯資產盤點": {
      "fields": [
        {
          "name": "盤點事件",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 盤點事件 ："
        },
        {
          "name": "描述",
          "kind": "text",
          "role": "textbox",
          "ariaName": "描述 ："
        },
        {
          "name": "盤點期間",
          "kind": "date",
          "required": true,
          "inputs": 2,
          "role": "combobox",
          "ariaName": "* 盤點期間 ："
        },
        {
          "name": "盤點通知",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 盤點通知 ："
        },
        {
          "name": "盤點次數",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 盤點次數 ："
        },
        {
          "name": "標題",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 標題 ："
        },
        {
          "name": "內文",
          "kind": "radio",
          "required": true
        },
        {
          "name": "副本通知",
          "kind": "select",
          "role": "combobox",
          "ariaName": "副本通知 ："
        },
        {
          "name": "是否啟動",
          "kind": "switch",
          "role": "switch",
          "ariaName": "是否啟動 ："
        },
        {
          "name": "排程通知",
          "kind": "switch"
        },
        {
          "name": "盤點到期日",
          "role": "combobox",
          "ariaName": "盤點到期日"
        },
        {
          "name": "編輯",
          "role": "radio",
          "ariaName": "編輯"
        },
        {
          "name": "雙欄",
          "role": "radio",
          "ariaName": "雙欄"
        },
        {
          "name": "預覽",
          "role": "radio",
          "ariaName": "預覽"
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
        "儲存"
      ]
    },
    "注意｜刪除": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    }
  }
};

export type 資產盤點建立分頁 = never;
export type 資產盤點建立文字欄位 = never;
export type 資產盤點建立下拉欄位 = never;
export type 資產盤點建立列操作 = "寄送明細" | "複製" | "編輯" | "刪除";
export type 資產盤點建立視窗 = "無法確認原因管理" | "（無標題）｜刪除" | "新增資產盤點" | "提醒｜el-icon-close" | "將此次盤點明細資料，透過Email寄送，未指定收件者，系統將會寄送給目前登入者帳" | "編輯資產盤點" | "注意｜刪除";
export type 資產盤點建立頁面按鈕 = "無法確認原因編輯" | "新增";

export class 資產盤點建立頁 extends ListPage {
  constructor(page: Page) {
    super(page, 資產盤點建立設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 資產盤點建立分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 資產盤點建立文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 資產盤點建立下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 資產盤點建立下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 資產盤點建立列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 資產盤點建立視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 資產盤點建立視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 資產盤點建立頁面按鈕) { return super.按頁面按鈕(名稱); }
}
