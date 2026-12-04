// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-24）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 1 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/資產CVE弱點查詢.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 資產CVE弱點查詢設定: ListPageConfig = {
  "path": "/gcb/#/assetRiskSearch",
  "listApi": "/assetsmanagerapi/assetsmanager/assets-inspect-data/agg-query/",
  "listMethod": "POST",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "請輸入 IP": "ip = '%{v}'",
    "請輸入 Hostname": "hostname = '%{v}'",
    "請輸入作業系統": "os = '%{v}'",
    "CVE-ID": "agent_fk__software__softwarematch__cve_details__cve_id = '%{v}'",
    "CPE 2.3": "agent_fk__software__softwarematch__cpe_name = '%{v}'"
  },
  "selectFields": {
    "CVSS風險等級": null
  },
  "rowActions": {},
  "pageButtons": [
    "匯出資料"
  ],
  "dialogs": {
    "CVE項目詳細資訊 / CVE-2026-9998": {
      "fields": [
        {
          "name": "說明",
          "kind": "other"
        },
        {
          "name": "發佈時間",
          "kind": "other"
        },
        {
          "name": "更新時間",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "資產清單": {
      "fields": [
        {
          "name": "請輸入關鍵字",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請輸入關鍵字"
        }
      ],
      "buttons": [
        "",
        "",
        "Expand this row",
        "1~1列 / 共1列",
        "關閉",
        "Collapse this row"
      ]
    },
    "編輯標籤": {
      "fields": [
        {
          "name": "IP",
          "kind": "text",
          "role": "textbox",
          "ariaName": "IP"
        },
        {
          "name": "Hostname",
          "kind": "text",
          "role": "textbox",
          "ariaName": "Hostname"
        },
        {
          "name": "標籤",
          "kind": "cascader",
          "required": true,
          "role": "textbox",
          "ariaName": "*標籤"
        }
      ],
      "buttons": [
        "",
        "",
        "關閉",
        "儲存"
      ]
    },
    "CPE項目資訊": {
      "fields": [
        {
          "name": "請輸入關鍵字",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請輸入關鍵字"
        }
      ],
      "buttons": [
        "",
        "",
        "1~1列 / 共1列",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9997": {
      "fields": [
        {
          "name": "說明",
          "kind": "other"
        },
        {
          "name": "發佈時間",
          "kind": "other"
        },
        {
          "name": "更新時間",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9995": {
      "fields": [
        {
          "name": "說明",
          "kind": "other"
        },
        {
          "name": "發佈時間",
          "kind": "other"
        },
        {
          "name": "更新時間",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9994": {
      "fields": [
        {
          "name": "說明",
          "kind": "other"
        },
        {
          "name": "發佈時間",
          "kind": "other"
        },
        {
          "name": "更新時間",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9993": {
      "fields": [
        {
          "name": "說明",
          "kind": "other"
        },
        {
          "name": "發佈時間",
          "kind": "other"
        },
        {
          "name": "更新時間",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9992": {
      "fields": [
        {
          "name": "說明",
          "kind": "other"
        },
        {
          "name": "發佈時間",
          "kind": "other"
        },
        {
          "name": "更新時間",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9988": {
      "fields": [
        {
          "name": "說明",
          "kind": "other"
        },
        {
          "name": "發佈時間",
          "kind": "other"
        },
        {
          "name": "更新時間",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9987": {
      "fields": [
        {
          "name": "說明",
          "kind": "other"
        },
        {
          "name": "發佈時間",
          "kind": "other"
        },
        {
          "name": "更新時間",
          "kind": "other"
        }
      ],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9986": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9984": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9983": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9978": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9976": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9973": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9968": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9966": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9965": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9964": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9963": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9962": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9961": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9960": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9959": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9957": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9956": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9952": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9951": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9949": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9947": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "CVE項目詳細資訊 / CVE-2026-9946": {
      "fields": [],
      "buttons": [
        "",
        "",
        "關閉"
      ]
    },
    "資產風險查詢_20261008匯出": {
      "fields": [
        {
          "name": "資料匯出格式",
          "role": "combobox",
          "ariaName": "資料匯出格式"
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
    }
  }
};

export type 資產CVE弱點查詢分頁 = never;
export type 資產CVE弱點查詢文字欄位 = "請輸入 IP" | "請輸入 Hostname" | "請輸入作業系統" | "CVE-ID" | "CPE 2.3";
export type 資產CVE弱點查詢下拉欄位 = "CVSS風險等級";
export type 資產CVE弱點查詢列操作 = never;
export type 資產CVE弱點查詢視窗 = "CVE項目詳細資訊 / CVE-2026-9998" | "資產清單" | "編輯標籤" | "CPE項目資訊" | "CVE項目詳細資訊 / CVE-2026-9997" | "CVE項目詳細資訊 / CVE-2026-9995" | "CVE項目詳細資訊 / CVE-2026-9994" | "CVE項目詳細資訊 / CVE-2026-9993" | "CVE項目詳細資訊 / CVE-2026-9992" | "CVE項目詳細資訊 / CVE-2026-9988" | "CVE項目詳細資訊 / CVE-2026-9987" | "CVE項目詳細資訊 / CVE-2026-9986" | "CVE項目詳細資訊 / CVE-2026-9984" | "CVE項目詳細資訊 / CVE-2026-9983" | "CVE項目詳細資訊 / CVE-2026-9978" | "CVE項目詳細資訊 / CVE-2026-9976" | "CVE項目詳細資訊 / CVE-2026-9973" | "CVE項目詳細資訊 / CVE-2026-9968" | "CVE項目詳細資訊 / CVE-2026-9966" | "CVE項目詳細資訊 / CVE-2026-9965" | "CVE項目詳細資訊 / CVE-2026-9964" | "CVE項目詳細資訊 / CVE-2026-9963" | "CVE項目詳細資訊 / CVE-2026-9962" | "CVE項目詳細資訊 / CVE-2026-9961" | "CVE項目詳細資訊 / CVE-2026-9960" | "CVE項目詳細資訊 / CVE-2026-9959" | "CVE項目詳細資訊 / CVE-2026-9957" | "CVE項目詳細資訊 / CVE-2026-9956" | "CVE項目詳細資訊 / CVE-2026-9952" | "CVE項目詳細資訊 / CVE-2026-9951" | "CVE項目詳細資訊 / CVE-2026-9949" | "CVE項目詳細資訊 / CVE-2026-9947" | "CVE項目詳細資訊 / CVE-2026-9946" | "資產風險查詢_20261008匯出";
export type 資產CVE弱點查詢頁面按鈕 = "匯出資料";

export class 資產CVE弱點查詢頁 extends ListPage {
  constructor(page: Page) {
    super(page, 資產CVE弱點查詢設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 資產CVE弱點查詢分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 資產CVE弱點查詢文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 資產CVE弱點查詢下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 資產CVE弱點查詢下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 資產CVE弱點查詢列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 資產CVE弱點查詢視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 資產CVE弱點查詢視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 資產CVE弱點查詢頁面按鈕) { return super.按頁面按鈕(名稱); }
}
