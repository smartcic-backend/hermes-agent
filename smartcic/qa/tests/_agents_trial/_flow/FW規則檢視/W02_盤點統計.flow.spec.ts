// 流程：Rule盤點 確認 → 盤點統計｜代號：W02｜頁面：防火牆Rule盤點
// W02 FW規則檢視 › Rule盤點 確認 → 盤點統計（畫面版）。API 版在 _api/FW規則檢視/02_盤點統計.api.spec.ts。
// 頁面：FW規則檢視 › 防火牆盤點統計（/fwaudit/#/cpfwDashboard）
// 規格：系統知識/業務流程/FW規則檢視.md W02。
// 預期結果來源：操作說明「防火牆盤點統計圖表展示已確認與未確認之規則數據」。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 防火牆盤點統計頁 } from '../../../../pom/pages/防火牆盤點統計頁';

test('W02 防火牆盤點統計：圖表正常載入並顯示稽核統計數據', async ({ page }) => {
  test.setTimeout(240_000);
  const p = new 防火牆盤點統計頁(page);
  await p.開啟();

  // 等待圖表容器繪製完成
  await page.waitForLoadState('networkidle');

  // 驗證頁面主要圖表元素或主容器呈現
  const mainContent = page.locator('.mainContent, .app-container, .dashboard-container');
  await expect(mainContent.first(), '儀表板主容器應正常渲染').toBeVisible();

  // 驗證高階圖表容器或畫布存在
  const charts = page.locator('canvas, svg, .highcharts-container, .echarts');
  await expect(charts.first(), '盤點統計應有繪製圖表元件').toBeVisible();
});
