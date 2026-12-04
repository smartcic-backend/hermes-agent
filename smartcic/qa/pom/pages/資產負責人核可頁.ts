// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/資產負責人核可.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 資產負責人核可設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/userIpChange/approve",
  "listApi": "/assetsmanagerapi/assetsmanager/ip-admin-swap/",
  "statusParam": "SwapStatus",
  "tabs": {
    "變更申請": "apply",
    "變更完成": "approve",
    "變更退回": "cancel"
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
    "變更申請": {
      "審核": "icon-stamp"
    },
    "變更完成": {
      "檢視": "el-icon-view"
    },
    "變更退回": {
      "檢視": "el-icon-view"
    }
  },
  "pageButtons": [
    "匯出"
  ],
  "dialogs": {
    "資產一級維運變更申請": {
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
          "name": "同步寄出email",
          "role": "checkbox",
          "ariaName": "同步寄出email"
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "確認核可",
        "退回"
      ]
    },
    "提醒｜確認核可": {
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
    "資產一級維運變更表單-<單號>": {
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
    "查看資產一級維運變更申請": {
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
          "required": true,
          "role": "textbox",
          "ariaName": "* 核可說明 ："
        },
        {
          "name": "退回原因",
          "kind": "textarea",
          "required": true,
          "role": "textbox",
          "ariaName": "* 退回原因 ："
        }
      ],
      "buttons": [
        "",
        "",
        "取消"
      ]
    }
  }
};

export type 資產負責人核可分頁 = "變更申請" | "變更完成" | "變更退回";
export type 資產負責人核可文字欄位 = "申請序號" | "申請說明" | "查詢申請IP，請輸入完整IP" | "退回說明";
export type 資產負責人核可下拉欄位 = "申請人員" | "核准人員";
export type 資產負責人核可列操作 = "審核" | "檢視";
export type 資產負責人核可視窗 = "資產一級維運變更申請" | "提醒｜確認核可" | "資產一級維運變更表單-<單號>" | "提醒｜退回" | "查看資產一級維運變更申請";
export type 資產負責人核可頁面按鈕 = "匯出";

export class 資產負責人核可頁 extends ListPage {
  constructor(page: Page) {
    super(page, 資產負責人核可設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 資產負責人核可分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 資產負責人核可文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 資產負責人核可下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 資產負責人核可下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 資產負責人核可列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 資產負責人核可視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 資產負責人核可視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 資產負責人核可頁面按鈕) { return super.按頁面按鈕(名稱); }
}
