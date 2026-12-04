// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IP配發許可.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IP配發許可設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/userIpAllotment/approve",
  "listApi": "/assetsmanagerapi/assetsmanager/ip-apply/",
  "statusParam": "ApplyStatus",
  "tabs": {
    "配發申請": "allotment",
    "配發完成": "approve",
    "配發退回": "cancel"
  },
  "filterOpener": ".AdvanceFilter button.el-button.is-text",
  "textFields": {
    "申請序號": "ApplyCode__icontains",
    "申請說明": "ApplyReason__icontains",
    "退回說明": "CancelReason__icontains",
    "SW Port申請原因": "detail__SwitchPortDesc__icontains",
    "SW Port管理者說明": "detail__SwitchPortAdminDesc__icontains"
  },
  "selectFields": {
    "申請人員": "ApplyName__icontains",
    "配發人員": "AllocateName__icontains"
  },
  "rowActions": {
    "配發申請": {
      "審核": "icon-stamp"
    },
    "配發完成": {
      "檢視": "el-icon-view"
    },
    "配發退回": {
      "檢視": "el-icon-view"
    }
  },
  "pageButtons": [
    "匯出"
  ],
  "dialogs": {
    "IP配發申請": {
      "fields": [
        {
          "name": "申請人員",
          "kind": "text",
          "role": "textbox",
          "ariaName": "申請人員 ："
        },
        {
          "name": "申請說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "申請說明 ："
        },
        {
          "name": "檔案上傳",
          "kind": "other"
        },
        {
          "name": "圖片上傳",
          "kind": "other"
        },
        {
          "name": "請輸入關鍵字",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請輸入關鍵字"
        },
        {
          "name": "Select all rows",
          "role": "checkbox",
          "ariaName": "Select all rows"
        },
        {
          "name": "Select this row",
          "role": "checkbox",
          "ariaName": "Select this row"
        },
        {
          "name": "同步寄出email",
          "role": "checkbox",
          "ariaName": "同步寄出email"
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "下一步",
        " 整批配發",
        "",
        "1~2列 / 共2列",
        "上一步",
        "確認配發",
        "退回",
        "1~0列 / 共0列",
        "清除已選的配發內容",
        "清除全部配發內容"
      ]
    },
    "（無標題）｜整批配發": {
      "fields": [
        {
          "name": "搜尋網段",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "搜尋網段"
        },
        {
          "name": "顯示配發使用狀態",
          "role": "checkbox",
          "ariaName": "顯示配發使用狀態"
        }
      ],
      "buttons": [
        "取消",
        "確定"
      ]
    },
    "（無標題）｜el-icon-position": {
      "fields": [
        {
          "name": "搜尋網段",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "搜尋網段"
        },
        {
          "name": "顯示配發使用狀態",
          "role": "checkbox",
          "ariaName": "顯示配發使用狀態"
        }
      ],
      "buttons": [
        "取消",
        "確定"
      ]
    },
    "提醒｜清除已選的配發內容": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "提醒｜確認配發": {
      "fields": [
        {
          "name": "核可說明",
          "kind": "textarea",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "核可說明"
        }
      ],
      "buttons": [
        "取消",
        "核可"
      ]
    },
    "ip申請核可-<單號>": {
      "fields": [],
      "buttons": [
        "關閉",
        "下載 PDF",
        "寄送email"
      ]
    },
    "提醒｜退回": {
      "fields": [
        {
          "name": "請說明退回原因(此項必填)",
          "kind": "textarea",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請說明退回原因(此項必填)"
        }
      ],
      "buttons": [
        "取消",
        "退回"
      ]
    },
    "查看IP配發申請": {
      "fields": [
        {
          "name": "申請人員",
          "kind": "text",
          "role": "textbox",
          "ariaName": "申請人員 ："
        },
        {
          "name": "申請說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "申請說明 ："
        },
        {
          "name": "檔案上傳",
          "kind": "other"
        },
        {
          "name": "圖片上傳",
          "kind": "other"
        },
        {
          "name": "請輸入關鍵字",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請輸入關鍵字"
        },
        {
          "name": "Select all rows",
          "role": "checkbox",
          "ariaName": "Select all rows"
        },
        {
          "name": "Select this row",
          "role": "checkbox",
          "ariaName": "Select this row"
        },
        {
          "name": "退回原因",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "退回原因 ："
        },
        {
          "name": "核可說明",
          "role": "textbox",
          "ariaName": "核可說明 ："
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "下一步",
        "清除全部配發內容",
        "",
        "1~2列 / 共2列",
        "上一步",
        "1~0列 / 共0列",
        "1~1列 / 共1列"
      ]
    },
    "提醒｜清除全部配發內容": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    }
  }
};

export type IP配發許可分頁 = "配發申請" | "配發完成" | "配發退回";
export type IP配發許可文字欄位 = "申請序號" | "申請說明" | "退回說明" | "SW Port申請原因" | "SW Port管理者說明";
export type IP配發許可下拉欄位 = "申請人員" | "配發人員";
export type IP配發許可列操作 = "審核" | "檢視";
export type IP配發許可視窗 = "IP配發申請" | "（無標題）｜整批配發" | "（無標題）｜el-icon-position" | "提醒｜清除已選的配發內容" | "提醒｜確認配發" | "ip申請核可-<單號>" | "提醒｜退回" | "查看IP配發申請" | "提醒｜清除全部配發內容";
export type IP配發許可頁面按鈕 = "匯出";

export class IP配發許可頁 extends ListPage {
  constructor(page: Page) {
    super(page, IP配發許可設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IP配發許可分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IP配發許可文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IP配發許可下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IP配發許可下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IP配發許可列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IP配發許可視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IP配發許可視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IP配發許可頁面按鈕) { return super.按頁面按鈕(名稱); }
}
