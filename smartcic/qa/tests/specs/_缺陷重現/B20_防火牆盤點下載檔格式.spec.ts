// B20 重現：防火牆盤點統計「防火牆盤點詳細資料下載」檔名是 .csv，內容卻是 xlsx（zip，開頭 PK）。
// 2026-10-08 整理操作說明時實際下載發現。前端程式碼指定 fileType:"csv"，產出的卻是 xlsx。
// 只下載、不改資料。斷言寫「應該的樣子」（.csv 就該是文字 CSV），所以有缺陷時會失敗並留下 trace／錄影。
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

test('防火牆盤點詳細資料下載：檔名 .csv，內容應該是 CSV 文字', async ({ page }) => {
  await page.goto('/fwaudit/#/cpfwDashboard');
  await page.waitForLoadState('networkidle');
  await page.locator('.highcharts-point').first().waitFor({ state: 'visible', timeout: 20000 });
  const btn = page.locator('.mainContent button:visible').filter({ hasText: '防火牆盤點詳細資料下載' }).first();
  const dl = page.waitForEvent('download', { timeout: 20000 });
  await btn.click();
  const d = await dl;
  const file = test.info().outputPath(d.suggestedFilename());
  await d.saveAs(file);
  await test.info().attach('下載的檔案', { path: file });
  const head = fs.readFileSync(file).subarray(0, 4);
  const isZip = head[0] === 0x50 && head[1] === 0x4b; // 'PK'：zip／xlsx
  test.info().annotations.push(
    { type: '檔名', description: d.suggestedFilename() },
    { type: '檔案開頭', description: `${head.toString('hex')}（${isZip ? 'PK＝zip／xlsx' : '文字'}）` },
  );
  expect(d.suggestedFilename(), '檔名').toMatch(/\.csv$/);
  expect(isZip, `檔名是 .csv，內容卻是 xlsx（開頭 ${head.toString('hex')}）；照 .csv 打開會是亂碼`).toBe(false);
});
