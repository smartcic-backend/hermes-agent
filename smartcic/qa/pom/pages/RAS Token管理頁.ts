// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-20）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 0 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/RAS Token管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const RAS_Token管理設定: ListPageConfig = {
  "path": "/vpnaudit/#/tokenmanager",
  "listApi": "/fwauditapi/vpntoken/tokenowner/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {},
  "selectFields": {
    "保管人": null,
    "代理人": null
  },
  "rowActions": {
    "本頁": {
      "複製": "el-icon-document-copy",
      "編輯": "el-icon-edit",
      "刪除": "el-icon-delete"
    }
  },
  "pageButtons": [
    "全域指定",
    "新增"
  ],
  "dialogs": {
    "新增token": {
      "fields": [
        {
          "name": "名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 名稱 ："
        },
        {
          "name": "狀態",
          "kind": "switch",
          "role": "switch",
          "ariaName": "狀態 ："
        },
        {
          "name": "移除時間",
          "kind": "date",
          "role": "combobox",
          "ariaName": "移除時間 ："
        },
        {
          "name": "保管者",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 保管者 ："
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "儲存"
      ]
    },
    "編輯token": {
      "fields": [
        {
          "name": "名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 名稱 ："
        },
        {
          "name": "狀態",
          "kind": "switch",
          "role": "switch",
          "ariaName": "狀態 ："
        },
        {
          "name": "移除時間",
          "kind": "date",
          "role": "combobox",
          "ariaName": "移除時間 ："
        },
        {
          "name": "保管者",
          "kind": "select",
          "required": true,
          "role": "combobox",
          "ariaName": "* 保管者 ："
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
    "請選擇要新增的代理人": {
      "fields": [],
      "buttons": [
        "取消",
        "確定"
      ]
    },
    "提醒｜批次刪除Token": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "請選擇要刪除的代理人": {
      "fields": [],
      "buttons": [
        "取消",
        "確定"
      ]
    }
  }
};

export type RAS_Token管理分頁 = never;
export type RAS_Token管理文字欄位 = never;
export type RAS_Token管理下拉欄位 = "保管人" | "代理人";
export type RAS_Token管理列操作 = "複製" | "編輯" | "刪除";
export type RAS_Token管理視窗 = "新增token" | "編輯token" | "提醒｜刪除" | "請選擇要新增的代理人" | "提醒｜批次刪除Token" | "請選擇要刪除的代理人";
export type RAS_Token管理頁面按鈕 = "全域指定" | "新增";

export class RAS_Token管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, RAS_Token管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: RAS_Token管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: RAS_Token管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: RAS_Token管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: RAS_Token管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: RAS_Token管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: RAS_Token管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: RAS_Token管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: RAS_Token管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
