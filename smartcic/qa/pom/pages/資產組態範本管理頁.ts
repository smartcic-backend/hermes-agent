// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-24）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/資產組態範本管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 資產組態範本管理設定: ListPageConfig = {
  "path": "/gcb/#/templateManage",
  "listApi": "/assetsmanagerapi/gcb/twgcb_query_template/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "範本名稱": "name__icontains",
    "範本描述": "description__icontains",
    "GCB ID": "gcb_ids__icontains",
    "GCB 原則名稱": "gcb_names__icontains"
  },
  "selectFields": {
    "啟用狀態": null,
    "產品類別": "product_name__icontains[]"
  },
  "rowActions": {
    "本頁": {
      "複製": "el-icon-document-copy",
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete"
    }
  },
  "pageButtons": [
    "新增範本"
  ],
  "dialogs": {
    "新增範本": {
      "fields": [
        {
          "name": "範本名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 範本名稱 ："
        },
        {
          "name": "範本啟用狀態",
          "kind": "switch",
          "role": "switch",
          "ariaName": "範本啟用狀態 ："
        },
        {
          "name": "範本說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "範本說明 ："
        },
        {
          "name": "組態基準項目",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 組態基準項目 ："
        },
        {
          "name": "請輸入搜尋內容 ~ 請輸入搜尋內容",
          "kind": "checkbox",
          "required": true,
          "unlabeled": true
        },
        {
          "name": "全選 0/0",
          "role": "checkbox",
          "ariaName": "全選 0/0"
        },
        {
          "name": "請輸入搜尋內容",
          "role": "textbox",
          "ariaName": "請輸入搜尋內容"
        },
        {
          "name": "全選 0/1",
          "role": "checkbox",
          "ariaName": "全選 0/1"
        },
        {
          "name": "QA-SEED 測試作業系統 QA-SEED 停用來賓帳戶",
          "role": "checkbox",
          "ariaName": "QA-SEED 測試作業系統 QA-SEED 停用來賓帳戶"
        },
        {
          "name": "QA-SEED 測試作業系統 QA-SEED 密碼最小長度",
          "role": "checkbox",
          "ariaName": "QA-SEED 測試作業系統 QA-SEED 密碼最小長度"
        },
        {
          "name": "全選 1/1",
          "role": "checkbox",
          "ariaName": "全選 1/1"
        },
        {
          "name": "全選 0/2",
          "role": "checkbox",
          "ariaName": "全選 0/2"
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
    "編輯範本": {
      "fields": [
        {
          "name": "範本名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 範本名稱 ："
        },
        {
          "name": "範本啟用狀態",
          "kind": "switch",
          "role": "switch",
          "ariaName": "範本啟用狀態 ："
        },
        {
          "name": "範本說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "範本說明 ："
        },
        {
          "name": "組態基準項目",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 組態基準項目 ："
        },
        {
          "name": "請輸入搜尋內容 ~ 請輸入搜尋內容",
          "kind": "checkbox",
          "required": true,
          "unlabeled": true
        },
        {
          "name": "全選 0/1",
          "role": "checkbox",
          "ariaName": "全選 0/1"
        },
        {
          "name": "請輸入搜尋內容",
          "role": "textbox",
          "ariaName": "請輸入搜尋內容"
        },
        {
          "name": "QA-SEED 測試作業系統 QA-SEED 停用來賓帳戶",
          "role": "checkbox",
          "ariaName": "QA-SEED 測試作業系統 QA-SEED 停用來賓帳戶"
        },
        {
          "name": "QA-SEED 測試作業系統 QA-SEED 密碼最小長度",
          "role": "checkbox",
          "ariaName": "QA-SEED 測試作業系統 QA-SEED 密碼最小長度"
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

export type 資產組態範本管理分頁 = never;
export type 資產組態範本管理文字欄位 = "範本名稱" | "範本描述" | "GCB ID" | "GCB 原則名稱";
export type 資產組態範本管理下拉欄位 = "啟用狀態" | "產品類別";
export type 資產組態範本管理列操作 = "複製" | "編輯" | "刪除";
export type 資產組態範本管理視窗 = "新增範本" | "編輯範本" | "提醒｜刪除";
export type 資產組態範本管理頁面按鈕 = "新增範本";

export class 資產組態範本管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 資產組態範本管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 資產組態範本管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 資產組態範本管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 資產組態範本管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 資產組態範本管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 資產組態範本管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 資產組態範本管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 資產組態範本管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 資產組態範本管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
