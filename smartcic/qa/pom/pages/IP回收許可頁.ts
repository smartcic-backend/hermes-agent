// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IP回收許可.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IP回收許可設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/userIpRevoke/approve",
  "listApi": "/assetsmanagerapi/assetsmanager/ip-revoke/",
  "statusParam": "RevokeStatus",
  "tabs": {
    "回收申請": "apply",
    "回收完成": "approve",
    "申請退回": "cancel"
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
    "回收申請": {
      "審核": "icon-stamp"
    },
    "回收完成": {
      "檢視": "el-icon-view"
    },
    "申請退回": {
      "檢視": "el-icon-view"
    }
  },
  "pageButtons": [
    "匯出"
  ],
  "dialogs": {
    "回收IP申請": {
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
          "name": "同步寄出email",
          "role": "checkbox",
          "ariaName": "同步寄出email"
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
        "取消",
        "確認回收",
        "退回"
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
    "IP回收申請-<單號>": {
      "fields": [],
      "buttons": []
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
        "退回"
      ]
    },
    "提醒｜確認回收": {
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
    }
  }
};

export type IP回收許可分頁 = "回收申請" | "回收完成" | "申請退回";
export type IP回收許可文字欄位 = "申請序號" | "申請說明" | "查詢申請IP，請輸入完整IP" | "退回說明";
export type IP回收許可下拉欄位 = "申請人員" | "是否預回收" | "核准人員";
export type IP回收許可列操作 = "審核" | "檢視";
export type IP回收許可視窗 = "回收IP申請" | "提醒｜退回" | "IP回收申請-<單號>" | "查看IP回收表單" | "提醒｜確認回收";
export type IP回收許可頁面按鈕 = "匯出";

export class IP回收許可頁 extends ListPage {
  constructor(page: Page) {
    super(page, IP回收許可設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IP回收許可分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IP回收許可文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IP回收許可下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IP回收許可下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IP回收許可列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IP回收許可視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IP回收許可視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IP回收許可頁面按鈕) { return super.按頁面按鈕(名稱); }
}
