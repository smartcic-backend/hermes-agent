// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/資產負責人變更.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 資產負責人變更設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/userIpChange/apply",
  "listApi": "/assetsmanagerapi/assetsmanager/ip-admin-swap/",
  "statusParam": "SwapStatus",
  "tabs": {
    "申請中": "apply",
    "已變更": "approve",
    "已抽單": "draw",
    "已退回": "cancel"
  },
  "filterOpener": ".AdvanceFilter button.el-button.is-text",
  "textFields": {
    "申請序號": "SwapCode__icontains",
    "申請說明": "SwapReason__icontains",
    "查詢申請IP，請輸入完整IP": null,
    "退回說明": "CancelReason__icontains"
  },
  "selectFields": {
    "申請人員": "ApplyBy__icontains",
    "核准人員": "ApproveBy__icontains"
  },
  "rowActions": {
    "申請中": {
      "編輯": "el-icon-edit",
      "抽單": "icon-recycle",
      "PDF": "el-icon-download"
    },
    "已變更": {
      "檢視": "el-icon-view"
    },
    "已抽單": {
      "重新申請": "el-icon-document-copy",
      "檢視": "el-icon-view"
    },
    "已退回": {
      "重新申請": "el-icon-document-copy",
      "檢視": "el-icon-view"
    }
  },
  "pageButtons": [
    "匯出",
    "新增"
  ],
  "dialogs": {
    "新增資產一級維運變更表單": {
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
          "required": true,
          "role": "textbox",
          "ariaName": "* 申請說明 ："
        },
        {
          "name": "請輸入 IP 關鍵字",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請輸入 IP 關鍵字"
        },
        {
          "name": "搜尋Hostname",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "搜尋Hostname"
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請選擇"
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "只顯示己變更",
          "role": "checkbox",
          "ariaName": "只顯示己變更"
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
        "送出申請"
      ]
    },
    "查看資產一級維運變更表單": {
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
          "required": true,
          "role": "textbox",
          "ariaName": "* 申請說明 ："
        },
        {
          "name": "核可說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "核可說明 ："
        },
        {
          "name": "退回原因",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "退回原因 ："
        }
      ],
      "buttons": [
        "",
        "",
        "取消"
      ]
    },
    "（無標題）｜複製": {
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
          "required": true,
          "role": "textbox",
          "ariaName": "* 申請說明 ："
        },
        {
          "name": "請輸入 IP 關鍵字",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請輸入 IP 關鍵字"
        },
        {
          "name": "搜尋Hostname",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "搜尋Hostname"
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請選擇"
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true
        },
        {
          "name": "只顯示己變更",
          "role": "checkbox",
          "ariaName": "只顯示己變更"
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
        "送出申請"
      ]
    },
    "資產一級維運變更表單-<單號>": {
      "fields": [],
      "buttons": [
        "關閉",
        "下載 PDF",
        "寄送email"
      ]
    },
    "編輯資產一級維運變更表單": {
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
          "required": true,
          "role": "textbox",
          "ariaName": "* 申請說明 ："
        },
        {
          "name": "請輸入 IP 關鍵字",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請輸入 IP 關鍵字"
        },
        {
          "name": "搜尋Hostname",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "搜尋Hostname"
        },
        {
          "name": "同步寄出email",
          "role": "checkbox",
          "ariaName": "同步寄出email"
        },
        {
          "name": "請選擇",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請選擇"
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "送出申請"
      ]
    },
    "提醒｜回收": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "提醒｜編輯": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    }
  }
};

export type 資產負責人變更分頁 = "申請中" | "已變更" | "已抽單" | "已退回";
export type 資產負責人變更文字欄位 = "申請序號" | "申請說明" | "查詢申請IP，請輸入完整IP" | "退回說明";
export type 資產負責人變更下拉欄位 = "申請人員" | "核准人員";
export type 資產負責人變更列操作 = "編輯" | "抽單" | "PDF" | "檢視" | "重新申請";
export type 資產負責人變更視窗 = "新增資產一級維運變更表單" | "查看資產一級維運變更表單" | "（無標題）｜複製" | "資產一級維運變更表單-<單號>" | "編輯資產一級維運變更表單" | "提醒｜回收" | "提醒｜編輯";
export type 資產負責人變更頁面按鈕 = "匯出" | "新增";

export class 資產負責人變更頁 extends ListPage {
  constructor(page: Page) {
    super(page, 資產負責人變更設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 資產負責人變更分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 資產負責人變更文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 資產負責人變更下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 資產負責人變更下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 資產負責人變更列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 資產負責人變更視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 資產負責人變更視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 資產負責人變更頁面按鈕) { return super.按頁面按鈕(名稱); }
}
