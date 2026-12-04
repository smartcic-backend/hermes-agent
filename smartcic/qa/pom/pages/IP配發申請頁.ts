// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 3 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IP配發申請.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IP配發申請設定: ListPageConfig = {
  "path": "/assetsmanager/#/assetsManager/userIpAllotment/apply",
  "listApi": "/assetsmanagerapi/assetsmanager/ip-apply/",
  "statusParam": "ApplyStatus",
  "tabs": {
    "申請中": "allotment",
    "已配發": "approve",
    "已抽單": "draw",
    "已退回": "cancel"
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
    "申請中": {
      "編輯": "el-icon-edit",
      "抽單": "icon-recycle",
      "PDF": "el-icon-download"
    },
    "已配發": {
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
    "新增IP配發申請表": {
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
          "kind": "upload"
        },
        {
          "name": "圖片上傳",
          "kind": "upload"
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
          "name": "同步寄出email",
          "role": "checkbox",
          "ariaName": "同步寄出email"
        },
        {
          "name": "Select this row",
          "role": "checkbox",
          "ariaName": "Select this row"
        }
      ],
      "buttons": [
        "",
        "",
        " 將檔案拖到此處，或點擊上傳",
        " 將圖片拖到此處，或點擊上傳",
        "取消",
        "下一步",
        "匯入",
        " 新增",
        "上一步",
        "送出申請",
        "",
        "",
        "",
        " 刪除已選"
      ]
    },
    "（無標題）｜新增": {
      "fields": [
        {
          "name": "一級維運",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 一級維運"
        },
        {
          "name": "二級維運",
          "kind": "select",
          "role": "combobox",
          "ariaName": "二級維運"
        },
        {
          "name": "設計人員",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 設計人員"
        },
        {
          "name": "Hostname",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* Hostname"
        },
        {
          "name": "作業系統",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 作業系統"
        },
        {
          "name": "系統名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 系統名稱"
        },
        {
          "name": "機房位置",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 機房位置"
        },
        {
          "name": "設備類型",
          "kind": "radio",
          "required": true
        },
        {
          "name": "IP",
          "kind": "switch",
          "role": "switch",
          "ariaName": "IP"
        },
        {
          "name": "SwitchPort",
          "kind": "switch",
          "role": "switch",
          "ariaName": "SwitchPort"
        },
        {
          "name": "系統用途",
          "kind": "textarea",
          "required": true,
          "role": "textbox",
          "ariaName": "* 系統用途"
        },
        {
          "name": "說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "說明"
        },
        {
          "name": "實體設備",
          "role": "radio",
          "ariaName": "實體設備"
        },
        {
          "name": "虛擬機",
          "role": "radio",
          "ariaName": "虛擬機"
        },
        {
          "name": "Switch Port使用說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "Switch Port使用說明"
        }
      ],
      "buttons": [
        "取消",
        "網段申請",
        "新增多筆",
        "新增單筆"
      ]
    },
    "IP配發申請表單-<單號>": {
      "fields": [],
      "buttons": [
        "關閉",
        "下載 PDF",
        "寄送email"
      ]
    },
    "編輯IP配發申請表": {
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
          "kind": "upload"
        },
        {
          "name": "圖片上傳",
          "kind": "upload"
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
        " 將檔案拖到此處，或點擊上傳",
        " 將圖片拖到此處，或點擊上傳",
        "取消",
        "下一步",
        "匯入",
        " 新增",
        "",
        "",
        "",
        "上一步",
        "送出申請",
        " 刪除已選"
      ]
    },
    "提醒｜刪除已選": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "（無標題）｜複製": {
      "fields": [
        {
          "name": "一級維運",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 一級維運"
        },
        {
          "name": "二級維運",
          "kind": "select",
          "role": "combobox",
          "ariaName": "二級維運"
        },
        {
          "name": "設計人員",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 設計人員"
        },
        {
          "name": "Hostname",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* Hostname"
        },
        {
          "name": "作業系統",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 作業系統"
        },
        {
          "name": "系統名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 系統名稱"
        },
        {
          "name": "機房位置",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 機房位置"
        },
        {
          "name": "設備類型",
          "kind": "radio",
          "required": true
        },
        {
          "name": "IP",
          "kind": "switch",
          "role": "switch",
          "ariaName": "IP"
        },
        {
          "name": "SwitchPort",
          "kind": "switch",
          "role": "switch",
          "ariaName": "SwitchPort"
        },
        {
          "name": "系統用途",
          "kind": "textarea",
          "required": true,
          "role": "textbox",
          "ariaName": "* 系統用途"
        },
        {
          "name": "說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "說明"
        },
        {
          "name": "實體設備",
          "role": "radio",
          "ariaName": "實體設備"
        },
        {
          "name": "虛擬機",
          "role": "radio",
          "ariaName": "虛擬機"
        },
        {
          "name": "Switch Port使用說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "Switch Port使用說明"
        }
      ],
      "buttons": [
        "取消",
        "網段申請",
        "新增多筆",
        "新增單筆"
      ]
    },
    "（無標題）｜編輯": {
      "fields": [
        {
          "name": "一級維運",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 一級維運"
        },
        {
          "name": "二級維運",
          "kind": "select",
          "role": "combobox",
          "ariaName": "二級維運"
        },
        {
          "name": "設計人員",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 設計人員"
        },
        {
          "name": "Hostname",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* Hostname"
        },
        {
          "name": "作業系統",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 作業系統"
        },
        {
          "name": "系統名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 系統名稱"
        },
        {
          "name": "機房位置",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 機房位置"
        },
        {
          "name": "設備類型",
          "kind": "radio",
          "required": true
        },
        {
          "name": "IP",
          "kind": "switch",
          "role": "switch",
          "ariaName": "IP"
        },
        {
          "name": "SwitchPort",
          "kind": "switch",
          "role": "switch",
          "ariaName": "SwitchPort"
        },
        {
          "name": "系統用途",
          "kind": "textarea",
          "required": true,
          "role": "textbox",
          "ariaName": "* 系統用途"
        },
        {
          "name": "說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "說明"
        },
        {
          "name": "實體設備",
          "role": "radio",
          "ariaName": "實體設備"
        },
        {
          "name": "虛擬機",
          "role": "radio",
          "ariaName": "虛擬機"
        },
        {
          "name": "Switch Port使用說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "Switch Port使用說明"
        }
      ],
      "buttons": [
        "取消",
        "網段申請",
        "確定"
      ]
    },
    "提醒｜回收": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "查看IP配發申請表": {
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
        "上一步"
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

export type IP配發申請分頁 = "申請中" | "已配發" | "已抽單" | "已退回";
export type IP配發申請文字欄位 = "申請序號" | "申請說明" | "退回說明" | "SW Port申請原因" | "SW Port管理者說明";
export type IP配發申請下拉欄位 = "申請人員" | "配發人員";
export type IP配發申請列操作 = "編輯" | "抽單" | "PDF" | "檢視" | "重新申請";
export type IP配發申請視窗 = "新增IP配發申請表" | "（無標題）｜新增" | "IP配發申請表單-<單號>" | "編輯IP配發申請表" | "提醒｜刪除已選" | "（無標題）｜複製" | "（無標題）｜編輯" | "提醒｜回收" | "查看IP配發申請表" | "提醒｜編輯";
export type IP配發申請頁面按鈕 = "匯出" | "新增";

export class IP配發申請頁 extends ListPage {
  constructor(page: Page) {
    super(page, IP配發申請設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IP配發申請分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IP配發申請文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IP配發申請下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IP配發申請下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IP配發申請列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IP配發申請視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IP配發申請視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IP配發申請頁面按鈕) { return super.按頁面按鈕(名稱); }
}
