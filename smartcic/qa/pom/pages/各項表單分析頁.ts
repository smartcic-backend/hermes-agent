// 由 scripts/pom-gen/gen_chart_pom.mjs 產生（2026-10-06）。要改請改產生器再重產，不要手改這個檔。
// 實際打開頁面看到的：圖表 6 張、有圖表功能選單、下拉 0 個、下載按鈕 1 個。
import type { Page } from '@playwright/test';
import { ChartPage, type ChartPageConfig } from '../lib/ChartPage';

export const 各項表單分析設定: ChartPageConfig = {
  "path": "/assetsmanager/#/assetsManager/applyDashboard",
  "dataApi": "/assetsmanagerapi/data-utils/agg-query/",
  "downloads": [
    "下載 EXCEL"
  ]
};

export class 各項表單分析頁 extends ChartPage {
  constructor(page: Page) {
    super(page, 各項表單分析設定);
  }
}
