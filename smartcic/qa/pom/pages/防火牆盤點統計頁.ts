// 由 scripts/pom-gen/gen_chart_pom.mjs 產生（2026-10-07）。要改請改產生器再重產，不要手改這個檔。
// 實際打開頁面看到的：圖表 3 張、下拉 0 個、下載按鈕 0 個。
import type { Page } from '@playwright/test';
import { ChartPage, type ChartPageConfig } from '../lib/ChartPage';

export const 防火牆盤點統計設定: ChartPageConfig = {
  "path": "/fwaudit/#/cpfwDashboard"
};

export class 防火牆盤點統計頁 extends ChartPage {
  constructor(page: Page) {
    super(page, 防火牆盤點統計設定);
  }
}
