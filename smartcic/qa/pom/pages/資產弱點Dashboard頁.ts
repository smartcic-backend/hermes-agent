// 由 scripts/pom-gen/gen_chart_pom.mjs 產生（2026-10-13）。要改請改產生器再重產，不要手改這個檔。
// 實際打開頁面看到的：圖表 4 張、要先選期間「第1季(1Q)」才有圖表、下拉 0 個、下載按鈕 0 個。
import type { Page } from '@playwright/test';
import { ChartPage, type ChartPageConfig } from '../lib/ChartPage';

export const 資產弱點Dashboard設定: ChartPageConfig = {
  "path": "/vms/#/weaknessDashboard",
  "dataApi": "/vmsapi/assetsmanager/assets-inspect-data/agg-query/",
  "period": "第1季(1Q)"
};

export class 資產弱點Dashboard頁 extends ChartPage {
  constructor(page: Page) {
    super(page, 資產弱點Dashboard設定);
  }
}
