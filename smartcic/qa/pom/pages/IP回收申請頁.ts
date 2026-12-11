// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 3 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IP回收申請.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IP回收申請設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/userIpRevoke/apply",
  "listApi": "/assetsmanagerapi/assetsmanager/ip-revoke/",
  "statusParam": "RevokeStatus",
  "tabs": {
    "申請中": "apply",
    "已核可": "approve",
    "已抽單": "draw",
    "已退回": "cancel"
  },
  "filterOpener": ".AdvanceFilter button.el-button.is-text",
  "textFields": {
    "申請序號": "RevokeCode__icontains",
    "申請說明": "RevokeReason__icontains",
    "查詢申請IP，請輸入完整IP": null,
    "退回說明": "CancelReason__icontains"
  },
  "selectFields": {
    "申請人員": "ApplyBy__icontains",
    "是否預回收": null,
    "核准人員": "ApproveBy__icontains"
  },
  "rowActions": {
    "申請中": {
      "編輯": "el-icon-edit",
      "抽單": "icon-recycle",
      "PDF": "el-icon-download"
    },
    "已核可": {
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
    "新增IP回收表單": {
      "fields": [
        {
          "name": "申請人員",
          "kind": "text",
          "role": "textbox",
          "ariaName": "申請人員 ："
        },
        {
          "name": "預回收",
          "kind": "switch",
          "role": "switch",
          "ariaName": "預回收 ："
        },
        {
          "name": "申請說明",
          "kind": "textarea",
          "required": true,
          "role": "textbox",
          "ariaName": "* 申請說明 ："
        },
        {
          "name": "選擇回收IP",
          "kind": "text",
          "required": true
        },
        {
          "name": "請輸入 IP",
          "role": "textbox",
          "ariaName": "請輸入 IP"
        },
        {
          "name": "同步寄出email",
          "role": "checkbox",
          "ariaName": "同步寄出email"
        },
        {
          "name": "選擇回收IP ",
          "role": "textbox",
          "ariaName": "* 選擇回收IP  ："
        },
        {
          "name": "預回收時間",
          "kind": "date",
          "role": "combobox",
          "ariaName": "預回收時間 ："
        }
      ],
      "buttons": [
        "",
        "",
        "",
        "取消",
        "確認送出",
        "退回"
      ]
    },
    "編輯IP回收表單": {
      "fields": [
        {
          "name": "申請人員",
          "kind": "text",
          "role": "textbox",
          "ariaName": "申請人員 ："
        },
        {
          "name": "預回收",
          "kind": "switch",
          "role": "switch",
          "ariaName": "預回收 ："
        },
        {
          "name": "預回收時間",
          "kind": "date",
          "role": "combobox",
          "ariaName": "預回收時間 ："
        },
        {
          "name": "申請說明",
          "kind": "textarea",
          "required": true,
          "role": "textbox",
          "ariaName": "* 申請說明 ："
        },
        {
          "name": "選擇回收IP",
          "kind": "text",
          "required": true
        },
        {
          "name": "選擇回收IP ",
          "role": "textbox",
          "ariaName": "* 選擇回收IP  ："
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
        "",
        "取消",
        "確認送出"
      ]
    },
    "IP回收申請-<單號>": {
      "fields": [],
      "buttons": [
        "關閉",
        "下載 PDF",
        "寄送email"
      ]
    },
    "提醒｜回收": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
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
    "查看IP回收表單": {
      "fields": [
        {
          "name": "申請人員",
          "kind": "text",
          "role": "textbox",
          "ariaName": "申請人員 ："
        },
        {
          "name": "預回收",
          "kind": "switch",
          "role": "switch",
          "ariaName": "預回收 ："
        },
        {
          "name": "申請說明",
          "kind": "textarea",
          "required": true,
          "role": "textbox",
          "ariaName": "* 申請說明 ："
        },
        {
          "name": "選擇回收IP",
          "kind": "other",
          "required": true
        },
        {
          "name": "退回原因",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "退回原因 ："
        },
        {
          "name": "核可說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "核可說明 ："
        },
        {
          "name": "預回收時間",
          "role": "combobox",
          "ariaName": "預回收時間 ："
        }
      ],
      "buttons": [
        "",
        "",
        "取消"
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

export type IP回收申請分頁 = "申請中" | "已核可" | "已抽單" | "已退回";
export type IP回收申請文字欄位 = "申請序號" | "申請說明" | "查詢申請IP，請輸入完整IP" | "退回說明";
export type IP回收申請下拉欄位 = "申請人員" | "是否預回收" | "核准人員";
export type IP回收申請列操作 = "編輯" | "抽單" | "PDF" | "檢視" | "重新申請";
export type IP回收申請視窗 = "新增IP回收表單" | "編輯IP回收表單" | "IP回收申請-<單號>" | "提醒｜回收" | "提醒｜退回" | "查看IP回收表單" | "提醒｜編輯";
export type IP回收申請頁面按鈕 = "匯出" | "新增";

export class IP回收申請頁 extends ListPage {
  constructor(page: Page) {
    super(page, IP回收申請設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IP回收申請分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IP回收申請文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IP回收申請下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IP回收申請下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IP回收申請列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IP回收申請視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IP回收申請視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IP回收申請頁面按鈕) { return super.按頁面按鈕(名稱); }
}
