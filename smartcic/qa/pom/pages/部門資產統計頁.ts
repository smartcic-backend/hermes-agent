// 由 scripts/pom-gen/gen_chart_pom.mjs 產生（2026-10-06）。要改請改產生器再重產，不要手改這個檔。
// 實際打開頁面看到的：圖表 1 張、可以點長條往下鑽（有「集團」層級）、有圖表功能選單、下拉 0 個、下載按鈕 1 個。
import type { Page } from '@playwright/test';
import { ChartPage, type ChartPageConfig } from '../lib/ChartPage';

export const 部門資產統計設定: ChartPageConfig = {
  "path": "/assetsmanager/#/assetsdashboard/dep",
  "dataApi": "/assetsmanagerapi/dep-stats/assets/",
  "downloads": [
    "下載 EXCEL"
  ]
};

export class 部門資產統計頁 extends ChartPage {
  constructor(page: Page) {
    super(page, 部門資產統計設定);
  }
}
