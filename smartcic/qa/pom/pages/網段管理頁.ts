// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/網段管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 網段管理設定: ListPageConfig = {
  "path": "/assetsmanager/#/twmadmin/network",
  "listApi": "/assetsmanagerapi/assetsmanager/network-segment/",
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
    "匯入",
    "匯出網段",
    "新增"
  ],
  "dialogs": {
    "新增network": {
      "fields": [
        {
          "name": "Network Class",
          "kind": "radio"
        },
        {
          "name": "Network",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* Network ："
        },
        {
          "name": "subnet",
          "kind": "select",
          "role": "combobox",
          "ariaName": "subnet ："
        },
        {
          "name": "Gateway",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* Gateway ："
        },
        {
          "name": "機房位置",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 機房位置 ："
        },
        {
          "name": "管理人員",
          "kind": "select",
          "role": "combobox",
          "ariaName": "管理人員 ："
        },
        {
          "name": "保管人員",
          "kind": "select",
          "role": "combobox",
          "ariaName": "保管人員 ："
        },
        {
          "name": "保留IP",
          "kind": "other"
        },
        {
          "name": "說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "說明 ："
        },
        {
          "name": "Any",
          "role": "radio",
          "ariaName": "Any"
        },
        {
          "name": "A",
          "role": "radio",
          "ariaName": "A"
        },
        {
          "name": "B",
          "role": "radio",
          "ariaName": "B"
        },
        {
          "name": "C",
          "role": "radio",
          "ariaName": "C"
        }
      ],
      "buttons": [
        "",
        "",
        "要保留的IP：已選擇 0 個",
        "取消",
        "儲存"
      ]
    },
    "請選擇要保留的IP": {
      "fields": [],
      "buttons": [
        "清除已選",
        "確定"
      ]
    },
    "編輯network": {
      "fields": [
        {
          "name": "Network",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* Network ："
        },
        {
          "name": "subnet",
          "kind": "select",
          "role": "combobox",
          "ariaName": "subnet ："
        },
        {
          "name": "Gateway",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* Gateway ："
        },
        {
          "name": "機房位置",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 機房位置 ："
        },
        {
          "name": "管理人員",
          "kind": "select",
          "role": "combobox",
          "ariaName": "管理人員 ："
        },
        {
          "name": "保管人員",
          "kind": "select",
          "role": "combobox",
          "ariaName": "保管人員 ："
        },
        {
          "name": "說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "說明 ："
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

export type 網段管理分頁 = never;
export type 網段管理文字欄位 = never;
export type 網段管理下拉欄位 = never;
export type 網段管理列操作 = "複製" | "編輯" | "刪除";
export type 網段管理視窗 = "新增network" | "請選擇要保留的IP" | "編輯network" | "提醒｜刪除" | "提醒｜刪除已選";
export type 網段管理頁面按鈕 = "匯入" | "匯出網段" | "新增";

export class 網段管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 網段管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 網段管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 網段管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 網段管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 網段管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 網段管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 網段管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 網段管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 網段管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
