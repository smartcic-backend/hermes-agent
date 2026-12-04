// 由 scripts/pom-gen/gen_chart_pom.mjs 產生（2026-10-06）。要改請改產生器再重產，不要手改這個檔。
// 實際打開頁面看到的：圖表 1 張、要先選下拉才有圖表、可以點長條往下鑽（有「集團」層級）、有圖表功能選單、下拉 1 個、下載按鈕 0 個。
import type { Page } from '@playwright/test';
import { ChartPage, type ChartPageConfig } from '../lib/ChartPage';

export const 作業系統部門分析設定: ChartPageConfig = {
  "path": "/assetsmanager/#/assetsdashboard/ostypeDep",
  "dataApi": "/assetsmanagerapi/dep-stats/os/",
  "selects": [
    "選擇作業系統"
  ],
  "needSelect": true
};

export class 作業系統部門分析頁 extends ChartPage {
  constructor(page: Page) {
    super(page, 作業系統部門分析設定);
  }
}
