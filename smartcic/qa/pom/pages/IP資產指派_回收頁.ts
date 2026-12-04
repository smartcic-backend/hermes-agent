// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/IP資產指派_回收.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const IP資產指派_回收設定: ListPageConfig = {
  "path": "/assetsmanager/#/twmadmin/illegal",
  "listApi": "/assetsmanagerapi/assetsmanager/assets-inspect-data/agg-query/",
  "listMethod": "POST",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "請輸入 IP": "ip = '%{v}'",
    "請輸入 Hostname": "hostname = '%{v}'",
    "請輸入作業系統": "os = '%{v}'"
  },
  "selectFields": {
    "一級維運": "firstipuserlink__username__username = '%{v}'",
    "二級維運": "secondipuserlink__username__username = '%{v}'"
  },
  "rowActions": {
    "本頁": {
      "清除使用": "icon-clear-use",
      "變更負責人": "el-icon-s-check",
      "回收": "icon-recycle"
    }
  },
  "pageButtons": [
    "匯入資料"
  ],
  "dialogs": {
    "資產指派": {
      "fields": [],
      "buttons": [
        "下載資產指派匯入範本",
        "上傳資產指派資料"
      ]
    },
    "資產變更": {
      "fields": [],
      "buttons": [
        "下載資產變更匯入範本",
        "上傳資產變更資料"
      ]
    },
    "（無標題）｜變更": {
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
          "name": "變更原因",
          "kind": "textarea",
          "required": true,
          "role": "textbox",
          "ariaName": "* 變更原因"
        }
      ],
      "buttons": [
        "取消",
        "送出"
      ]
    },
    "IP": {
      "fields": [
        {
          "name": "id",
          "kind": "other"
        },
        {
          "name": "ip_address",
          "kind": "other"
        },
        {
          "name": "raw",
          "kind": "other"
        },
        {
          "name": "os",
          "kind": "other"
        },
        {
          "name": "hostname",
          "kind": "other"
        },
        {
          "name": "created_at",
          "kind": "other"
        },
        {
          "name": "ip",
          "kind": "other"
        },
        {
          "name": "update_at",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "取消"
      ]
    },
    "提醒｜icon-clear-use": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "提醒｜回收": {
      "fields": [
        {
          "name": "回收原因",
          "kind": "textarea",
          "unlabeled": true
        },
        {
          "name": "此動作會將一級維運/二級維運與相關資料都清除，IP將回復未配發/未使用狀態?",
          "role": "textbox",
          "ariaName": "此動作會將一級維運/二級維運與相關資料都清除，IP將回復未配發/未使用狀態?"
        }
      ],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "（無標題）｜批量變更一級維運": {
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
          "name": "變更原因",
          "kind": "textarea",
          "required": true,
          "role": "textbox",
          "ariaName": "* 變更原因"
        }
      ],
      "buttons": [
        "取消",
        "送出"
      ]
    },
    "提醒｜回收已選": {
      "fields": [
        {
          "name": "回收原因",
          "kind": "textarea",
          "unlabeled": true
        },
        {
          "name": "此動作會將一級維運/二級維運與相關資料都清除，IP將回復未配發/未使用狀態?",
          "role": "textbox",
          "ariaName": "此動作會將一級維運/二級維運與相關資料都清除，IP將回復未配發/未使用狀態?"
        }
      ],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "（無標題）｜icon-clear-use": {
      "fields": [
        {
          "name": "一級維運",
          "role": "combobox",
          "ariaName": "* 一級維運"
        },
        {
          "name": "二級維運",
          "role": "combobox",
          "ariaName": "二級維運"
        },
        {
          "name": "變更原因",
          "role": "textbox",
          "ariaName": "* 變更原因"
        }
      ],
      "buttons": [
        "取消",
        "送出"
      ]
    },
    "（無標題）｜匯入資料 批量變更一級維運 回收已選": {
      "fields": [
        {
          "name": "一級維運",
          "role": "combobox",
          "ariaName": "* 一級維運"
        },
        {
          "name": "二級維運",
          "role": "combobox",
          "ariaName": "二級維運"
        },
        {
          "name": "變更原因",
          "role": "textbox",
          "ariaName": "* 變更原因"
        }
      ],
      "buttons": [
        "取消",
        "送出"
      ]
    }
  }
};

export type IP資產指派_回收分頁 = never;
export type IP資產指派_回收文字欄位 = "請輸入 IP" | "請輸入 Hostname" | "請輸入作業系統";
export type IP資產指派_回收下拉欄位 = "一級維運" | "二級維運";
export type IP資產指派_回收列操作 = "清除使用" | "變更負責人" | "回收";
export type IP資產指派_回收視窗 = "資產指派" | "資產變更" | "（無標題）｜變更" | "IP" | "提醒｜icon-clear-use" | "提醒｜回收" | "（無標題）｜批量變更一級維運" | "提醒｜回收已選" | "（無標題）｜icon-clear-use" | "（無標題）｜匯入資料 批量變更一級維運 回收已選";
export type IP資產指派_回收頁面按鈕 = "匯入資料";

export class IP資產指派_回收頁 extends ListPage {
  constructor(page: Page) {
    super(page, IP資產指派_回收設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: IP資產指派_回收分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: IP資產指派_回收文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: IP資產指派_回收下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: IP資產指派_回收下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: IP資產指派_回收列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: IP資產指派_回收視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: IP資產指派_回收視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: IP資產指派_回收頁面按鈕) { return super.按頁面按鈕(名稱); }
}
