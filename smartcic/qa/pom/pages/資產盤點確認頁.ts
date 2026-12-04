// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-25）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/資產盤點確認.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 資產盤點確認設定: ListPageConfig = {
  "path": "/assetsmanager/#/confirmCheck",
  "listApi": "/assetsmanagerapi/assetsmanager/confirm-check-record/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "請輸入IP": "ip__ip__icontains",
    "請輸入Hostname": "ip__applydetail__Hostname__icontains",
    "請輸入系統名稱": "ip__applydetail__FunctionName__icontains",
    "請輸入系統用途": "ip__applydetail__FunctionDescript__icontains"
  },
  "selectFields": {
    "二級維運": "check_second_admin_user_username__icontains",
    "確認狀態": null
  },
  "rowActions": {},
  "pageButtons": [
    "歷次盤點",
    "內容",
    "確認",
    "無法確認",
    "編輯"
  ],
  "pageSelects": {
    "QAF26BMWOLPRHT盤點B": {
      "param": "request",
      "index": 0
    }
  },
  "dialogs": {
    "歷史盤點紀錄-<IP>": {
      "fields": [],
      "buttons": []
    },
    "提醒｜確認": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "請選擇無法確認原因": {
      "fields": [],
      "buttons": [
        "送出"
      ]
    },
    "更改 Network Ip Status": {
      "fields": [
        {
          "name": "Hostname",
          "kind": "text",
          "role": "textbox",
          "ariaName": "Hostname ："
        },
        {
          "name": "作業系統",
          "kind": "select",
          "role": "combobox",
          "ariaName": "作業系統 ："
        },
        {
          "name": "防毒軟體",
          "kind": "switch",
          "role": "switch",
          "ariaName": "防毒軟體 ："
        },
        {
          "name": "設備類型",
          "kind": "radio"
        },
        {
          "name": "機房位置",
          "kind": "select",
          "role": "combobox",
          "ariaName": "機房位置 ："
        },
        {
          "name": "系統名稱",
          "kind": "text",
          "role": "textbox",
          "ariaName": "系統名稱 ："
        },
        {
          "name": "系統用途",
          "kind": "textarea",
          "role": "textbox",
          "ariaName": "系統用途 ："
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
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "儲存"
      ]
    },
    "提醒｜確認已選項目": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "盤點確認內容": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "提醒｜572 ＋ 42725 ＝ 43297 確認已選項目 已選項": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    }
  }
};

export type 資產盤點確認分頁 = never;
export type 資產盤點確認文字欄位 = "請輸入IP" | "請輸入Hostname" | "請輸入系統名稱" | "請輸入系統用途";
export type 資產盤點確認下拉欄位 = "二級維運" | "確認狀態";
export type 資產盤點確認列操作 = never;
export type 資產盤點確認視窗 = "歷史盤點紀錄-<IP>" | "提醒｜確認" | "請選擇無法確認原因" | "更改 Network Ip Status" | "提醒｜確認已選項目" | "盤點確認內容" | "提醒｜572 ＋ 42725 ＝ 43297 確認已選項目 已選項";
export type 資產盤點確認頁面按鈕 = "歷次盤點" | "內容" | "確認" | "無法確認" | "編輯";
export type 資產盤點確認頁面下拉 = "QAF26BMWOLPRHT盤點B";

export class 資產盤點確認頁 extends ListPage {
  constructor(page: Page) {
    super(page, 資產盤點確認設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 資產盤點確認分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 資產盤點確認文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 資產盤點確認下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 資產盤點確認下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 資產盤點確認列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 資產盤點確認視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 資產盤點確認視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 資產盤點確認頁面按鈕) { return super.按頁面按鈕(名稱); }
  override 選頁面下拉(名稱: 資產盤點確認頁面下拉, 選項: string) { return super.選頁面下拉(名稱, 選項); }
  override 讀取頁面下拉選項(名稱: 資產盤點確認頁面下拉) { return super.讀取頁面下拉選項(名稱); }
}
