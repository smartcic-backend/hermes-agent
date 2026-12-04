// 由 scripts/pom-gen/gen_chart_pom.mjs 產生（2026-10-06）。要改請改產生器再重產，不要手改這個檔。
// 實際打開頁面看到的：圖表 1 張、要先選下拉才有圖表、有圖表功能選單、下拉 1 個、下載按鈕 0 個。
import type { Page } from '@playwright/test';
import { ChartPage, type ChartPageConfig } from '../lib/ChartPage';

export const 部門作業系統分析設定: ChartPageConfig = {
  "path": "/assetsmanager/#/assetsdashboard/osType",
  "dataApi": "/assetsmanagerapi/dep-stats/dep-os/",
  "selects": [
    "選擇部門"
  ],
  "needSelect": true
};

export class 部門作業系統分析頁 extends ChartPage {
  constructor(page: Page) {
    super(page, 部門作業系統分析設定);
  }
}
