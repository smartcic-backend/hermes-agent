// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-24）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 3 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/協辨單管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 協辨單管理設定: ListPageConfig = {
  "path": "/fwaudit/#/applicationManager",
  "listApi": "/fwauditapi/application-form/formdata/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "表單主旨": "subject__icontains",
    "申請人員": "apply_user__icontains"
  },
  "selectFields": {
    "目前負責人": null,
    "申請者類型": null,
    "符合防火牆規則": null
  },
  "rowActions": {
    "本頁": {
      "複製": "el-icon-document-copy",
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete"
    }
  },
  "pageButtons": [
    "匯入",
    "匯出",
    "新增"
  ],
  "dialogs": {
    "新增協辦單": {
      "fields": [
        {
          "name": "表單編號",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 表單編號 ："
        },
        {
          "name": "表單名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 表單名稱 ："
        },
        {
          "name": "申請人員",
          "kind": "select",
          "role": "combobox",
          "ariaName": "申請人員 ："
        },
        {
          "name": "申請時間",
          "kind": "date",
          "role": "combobox",
          "ariaName": "申請時間 ："
        },
        {
          "name": "申請公司",
          "kind": "text",
          "role": "textbox",
          "ariaName": "申請公司 ："
        },
        {
          "name": "申請部門",
          "kind": "text",
          "role": "textbox",
          "ariaName": "申請部門 ："
        },
        {
          "name": "主旨",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "主旨 ："
        },
        {
          "name": "狀態",
          "kind": "text",
          "role": "textbox",
          "ariaName": "狀態 ："
        },
        {
          "name": "指派/轉件",
          "kind": "text",
          "role": "textbox",
          "ariaName": "指派/轉件 ："
        },
        {
          "name": "指派日期",
          "kind": "date",
          "role": "combobox",
          "ariaName": "指派日期 ："
        },
        {
          "name": "希望完成日",
          "kind": "date",
          "role": "combobox",
          "ariaName": "希望完成日 ："
        },
        {
          "name": "結案日期",
          "kind": "date",
          "role": "combobox",
          "ariaName": "結案日期 ："
        },
        {
          "name": "目前負責人",
          "kind": "select",
          "role": "combobox",
          "ariaName": "目前負責人 ："
        },
        {
          "name": "目前負責人部門",
          "kind": "text",
          "role": "textbox",
          "ariaName": "目前負責人部門 ："
        },
        {
          "name": "備註",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "備註 ："
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "儲存"
      ]
    },
    "編輯協辦單": {
      "fields": [
        {
          "name": "表單編號",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 表單編號 ："
        },
        {
          "name": "表單名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 表單名稱 ："
        },
        {
          "name": "申請人員",
          "kind": "select",
          "role": "combobox",
          "ariaName": "申請人員 ："
        },
        {
          "name": "申請時間",
          "kind": "date",
          "role": "combobox",
          "ariaName": "申請時間 ："
        },
        {
          "name": "申請公司",
          "kind": "text",
          "role": "textbox",
          "ariaName": "申請公司 ："
        },
        {
          "name": "申請部門",
          "kind": "text",
          "role": "textbox",
          "ariaName": "申請部門 ："
        },
        {
          "name": "主旨",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "主旨 ："
        },
        {
          "name": "狀態",
          "kind": "text",
          "role": "textbox",
          "ariaName": "狀態 ："
        },
        {
          "name": "指派/轉件",
          "kind": "text",
          "role": "textbox",
          "ariaName": "指派/轉件 ："
        },
        {
          "name": "指派日期",
          "kind": "date",
          "role": "combobox",
          "ariaName": "指派日期 ："
        },
        {
          "name": "希望完成日",
          "kind": "date",
          "role": "combobox",
          "ariaName": "希望完成日 ："
        },
        {
          "name": "結案日期",
          "kind": "date",
          "role": "combobox",
          "ariaName": "結案日期 ："
        },
        {
          "name": "目前負責人",
          "kind": "select",
          "role": "combobox",
          "ariaName": "目前負責人 ："
        },
        {
          "name": "目前負責人部門",
          "kind": "text",
          "role": "textbox",
          "ariaName": "目前負責人部門 ："
        },
        {
          "name": "申請者/負責人類型",
          "kind": "select",
          "role": "combobox",
          "ariaName": "申請者/負責人類型 ："
        },
        {
          "name": "符合防火牆規則",
          "kind": "switch",
          "role": "switch",
          "ariaName": "符合防火牆規則 ："
        },
        {
          "name": "備註",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "備註 ："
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

export type 協辨單管理分頁 = never;
export type 協辨單管理文字欄位 = "表單主旨" | "申請人員";
export type 協辨單管理下拉欄位 = "目前負責人" | "申請者類型" | "符合防火牆規則";
export type 協辨單管理列操作 = "複製" | "編輯" | "刪除";
export type 協辨單管理視窗 = "新增協辦單" | "編輯協辦單" | "提醒｜刪除" | "提醒｜刪除已選";
export type 協辨單管理頁面按鈕 = "匯入" | "匯出" | "新增";

export class 協辨單管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 協辨單管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 協辨單管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 協辨單管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 協辨單管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 協辨單管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 協辨單管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 協辨單管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 協辨單管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 協辨單管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
