// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-26）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/弱點描述管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 弱點描述管理設定: ListPageConfig = {
  "path": "/vms/#/weaknessDesc",
  "listApi": "/vmsapi/rapid7/vulnerability-desc/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "弱點中文名稱": "vulnerability_title_tw__icontains"
  },
  "selectFields": {},
  "rowActions": {
    "本頁": {
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete"
    }
  },
  "dialogs": {
    "編輯弱點描述": {
      "fields": [
        {
          "name": "弱點參考連結",
          "kind": "other"
        },
        {
          "name": "vulnerability_age",
          "kind": "other"
        },
        {
          "name": "CVE ID",
          "kind": "other"
        },
        {
          "name": "CVE Urls",
          "kind": "other"
        },
        {
          "name": "CVSSV評分",
          "kind": "other"
        },
        {
          "name": "CVSSV 度量值",
          "kind": "other"
        },
        {
          "name": "CVSSV3 度量值",
          "kind": "other"
        },
        {
          "name": "CVSSV3評分",
          "kind": "other"
        },
        {
          "name": "PCI 狀態",
          "kind": "other"
        },
        {
          "name": "弱點驗證",
          "kind": "other"
        },
        {
          "name": "弱點發佈時間",
          "kind": "other"
        },
        {
          "name": "vulnerability_reference_ids",
          "kind": "other"
        },
        {
          "name": "vulnerability_reference_urls",
          "kind": "other"
        },
        {
          "name": "風險分數",
          "kind": "other"
        },
        {
          "name": "弱點發生時間",
          "kind": "other"
        },
        {
          "name": "弱點名稱",
          "kind": "text",
          "role": "textbox",
          "ariaName": "弱點名稱 ："
        },
        {
          "name": "中文弱點名稱",
          "kind": "text",
          "role": "textbox",
          "ariaName": "中文弱點名稱 ："
        },
        {
          "name": "弱點說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "弱點說明 ："
        },
        {
          "name": "中文弱點說明",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "中文弱點說明 ："
        },
        {
          "name": "弱點解決方案",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "弱點解決方案 ："
        },
        {
          "name": "中文解決方案",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "中文解決方案 ："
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

export type 弱點描述管理分頁 = never;
export type 弱點描述管理文字欄位 = "弱點中文名稱";
export type 弱點描述管理下拉欄位 = never;
export type 弱點描述管理列操作 = "編輯" | "刪除";
export type 弱點描述管理視窗 = "編輯弱點描述" | "提醒｜刪除" | "提醒｜刪除已選";
export type 弱點描述管理頁面按鈕 = never;

export class 弱點描述管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 弱點描述管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 弱點描述管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 弱點描述管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 弱點描述管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 弱點描述管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 弱點描述管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 弱點描述管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 弱點描述管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 弱點描述管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
