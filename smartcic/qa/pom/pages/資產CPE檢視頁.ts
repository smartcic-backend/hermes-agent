// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-24）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/資產CPE檢視.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 資產CPE檢視設定: ListPageConfig = {
  "path": "/gcb/#/assetsCpe",
  "listApi": "/assetsmanagerapi/assetsmanager/assets-inspect-data/agg-query/",
  "listMethod": "POST",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "資產名稱": "agent_fk__softwarecvefix__name = '%{v}'",
    "資產廠商": "agent_fk__softwarecvefix__vendor = '%{v}'",
    "CPE 2.3": "agent_fk__softwarecvefix__cpe_name = '%{v}'"
  },
  "selectFields": {
    "CVSS風險等級": null
  },
  "rowActions": {
    "本頁": {
      "編輯": "el-icon-edit"
    }
  },
  "pageButtons": [
    "匯出資料",
    "修補紀錄",
    "資料更新狀態"
  ],
  "dialogs": {
    "弱點修補資料匯出-CPE": {
      "fields": [
        {
          "name": "資料匯出格式",
          "role": "combobox",
          "ariaName": "資料匯出格式"
        },
        {
          "name": "僅顯示未修補的資產 CPE",
          "role": "checkbox",
          "ariaName": "僅顯示未修補的資產 CPE"
        },
        {
          "name": "XLSX",
          "role": "radio",
          "ariaName": "XLSX"
        },
        {
          "name": "CSV",
          "role": "radio",
          "ariaName": "CSV"
        }
      ],
      "buttons": [
        "取消",
        "確定匯出"
      ]
    },
    "修補紀錄歷程": {
      "fields": [
        {
          "name": "Select all rows",
          "role": "checkbox",
          "ariaName": "Select all rows"
        }
      ],
      "buttons": [
        "建立修補紀錄歷程",
        "1~0列 / 共0列"
      ]
    },
    "資料更新狀態": {
      "fields": [],
      "buttons": [
        "關閉",
        "檢視更新排程"
      ]
    }
  }
};

export type 資產CPE檢視分頁 = never;
export type 資產CPE檢視文字欄位 = "資產名稱" | "資產廠商" | "CPE 2.3";
export type 資產CPE檢視下拉欄位 = "CVSS風險等級";
export type 資產CPE檢視列操作 = "編輯";
export type 資產CPE檢視視窗 = "弱點修補資料匯出-CPE" | "修補紀錄歷程" | "資料更新狀態";
export type 資產CPE檢視頁面按鈕 = "匯出資料" | "修補紀錄" | "資料更新狀態";

export class 資產CPE檢視頁 extends ListPage {
  constructor(page: Page) {
    super(page, 資產CPE檢視設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 資產CPE檢視分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 資產CPE檢視文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 資產CPE檢視下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 資產CPE檢視下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 資產CPE檢視列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 資產CPE檢視視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 資產CPE檢視視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 資產CPE檢視頁面按鈕) { return super.按頁面按鈕(名稱); }
}
