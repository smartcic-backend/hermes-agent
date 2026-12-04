// 由 scripts/pom-gen/gen_chart_pom.mjs 產生（2026-10-07）。要改請改產生器再重產，不要手改這個檔。
// 實際打開頁面看到的：圖表 1 張、可以點長條往下鑽（有「集團」層級）、下拉 0 個、下載按鈕 0 個。
import type { Page } from '@playwright/test';
import { ChartPage, type ChartPageConfig } from '../lib/ChartPage';

export const 資產風險儀表板設定: ChartPageConfig = {
  "path": "/gcb/#/riskStatisticDashboard",
  "dataApi": "/assetsmanagerapi/dep-stats/software-count-cvss/"
};

export class 資產風險儀表板頁 extends ChartPage {
  constructor(page: Page) {
    super(page, 資產風險儀表板設定);
  }
}
