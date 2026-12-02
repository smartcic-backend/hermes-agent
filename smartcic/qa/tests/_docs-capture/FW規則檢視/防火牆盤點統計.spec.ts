import { test, type Locator } from '@playwright/test';
import fs from 'node:fs';
import { captureDocShot, resetDocShots, type DocShotSection } from '../doc-capture';

const MODULE = 'FW規則檢視';
const PAGE = '防火牆盤點統計';

/**
 * 「防火牆盤點統計」文件截圖（2026-10-08，使用者要求重新整理這頁文件）。
 * 互動從前端程式碼確認：
 * - 確認狀態統計圓餅：點「已確認-保留／已確認-不保留」開「確認原因分析：<區塊>」視窗（長條圖）；點「未確認」沒反應
 * - 協辦單統計圓餅：不能點
 * - 部門資料統計長條：點長條進到該部門的下一層；上方路徑可回上層
 * - 詳細資料下載：CSV「防火牆盤點詳細資料下載」（帳號、姓名、部門、己確認數量、未確認數量）
 * 全部唯讀（下載不改資料）。稽核事件用預設那個（2026-10-08 是 20260803_Q3_OAFW，432 筆）。
 */

const EXPECTED_SHOTS = ['主要畫面', '稽核事件', '協辦單統計', '確認狀態統計', '確認原因分析', '部門資料統計', '部門資料統計-下一層', '詳細資料下載按鈕'];

test('文件截圖導覽：防火牆盤點統計', async ({ page }) => {
  resetDocShots({ module: MODULE, page: PAGE });
  page.setDefaultTimeout(15000);
  const captured: string[] = [];
  const problems: string[] = [];
  const section = async (label: string, fn: () => Promise<void>) => {
    await test.step(label, async () => {
      try { await fn(); } catch (err) { problems.push(`${label}：${(err as Error).message.split('\n')[0]}`); }
    });
  };
  const shoot = async (target: Locator, label: string, sec: DocShotSection) => {
    await captureDocShot(target, { module: MODULE, page: PAGE, label, section: sec });
    captured.push(label);
  };
  // 卡片＝標題往上第一個包著 Highcharts 圖的區塊
  const card = (title: string) => page.locator('.mainContent').getByText(title, { exact: true }).first().locator("xpath=ancestor::div[.//div[contains(@class,'highcharts-container')]][1]");

  await page.goto('/fwaudit/#/cpfwDashboard');
  await page.waitForLoadState('networkidle');
  await page.locator('.highcharts-point').first().waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(1500); // 等圖表動畫

  await section('主要畫面', async () => { await shoot(page.locator('.views:visible, .mainContent .el-scrollbar__view').first(), '主要畫面', 'main'); });

  await section('稽核事件', async () => {
    // 「稽核事件」文字往上第一個包著下拉框的區塊
    const box = page.locator('.mainContent').getByText('稽核事件', { exact: true }).first().locator("xpath=ancestor::div[.//div[contains(@class,'el-select')]][1]");
    await shoot(box, '稽核事件', 'step');
  });

  await section('協辦單統計', async () => { await shoot(card('防火牆盤點協辦單統計'), '協辦單統計', 'step'); });

  await section('確認狀態統計', async () => {
    const c = card('防火牆盤點確認狀態統計');
    await shoot(c, '確認狀態統計', 'step');
    // 點「已確認-保留」區塊（最大的那塊）
    const slices = c.locator('.highcharts-point');
    let maxI = 0, maxA = 0;
    for (let i = 0; i < (await slices.count()); i++) { const bb = await slices.nth(i).boundingBox(); if (bb && bb.width * bb.height > maxA) { maxA = bb.width * bb.height; maxI = i; } }
    await slices.nth(maxI).click({ force: true });
    const panel = page.locator('div.panel:visible').last();
    await panel.waitFor();
    await page.waitForTimeout(1500);
    await shoot(panel, '確認原因分析', 'step');
    await panel.getByRole('button', { name: '關閉', exact: true }).click();
    await panel.waitFor({ state: 'hidden' });
  });

  await section('部門資料統計', async () => {
    const c = card('防火牆盤點部門資料統計');
    await shoot(c, '部門資料統計', 'step');
    await shoot(c.locator('button:visible').filter({ hasText: '防火牆盤點詳細資料下載' }).first(), '詳細資料下載按鈕', 'step');
    // 驗證下載（不截圖）：檔名、表頭
    const dl = page.waitForEvent('download', { timeout: 15000 });
    await c.locator('button:visible').filter({ hasText: '防火牆盤點詳細資料下載' }).first().click();
    const d = await dl;
    const tmp = test.info().outputPath('下載.csv');
    await d.saveAs(tmp);
    test.info().annotations.push({ type: '下載', description: `${d.suggestedFilename()}｜第一行：${fs.readFileSync(tmp, 'utf8').split(/\r?\n/)[0].replace(/^﻿/, '')}｜共 ${fs.readFileSync(tmp, 'utf8').trim().split(/\r?\n/).length - 1} 筆` });
    console.log('[下載]', test.info().annotations.at(-1)?.description);
    // 點第一個部門的長條，進到下一層
    await c.locator('.highcharts-point').first().click({ force: true });
    await page.waitForTimeout(2000);
    await shoot(c, '部門資料統計-下一層', 'step');
    // 驗證：點路徑最前面的「防火牆盤點部門資料統計」回到最上層（長條數變回來）
    const bars = await c.locator('.highcharts-point').count();
    await c.getByText('防火牆盤點部門資料統計', { exact: true }).first().click();
    await page.waitForTimeout(2000);
    const back = await c.locator('.highcharts-point').count();
    test.info().annotations.push({ type: '回上層', description: `下一層長條 ${bars} 個 → 點路徑後 ${back} 個` });
    console.log('[回上層]', test.info().annotations.at(-1)?.description);
  });

  const missing = EXPECTED_SHOTS.filter((l) => !captured.includes(l));
  console.log(`[文件截圖] 已截 ${captured.length}/${EXPECTED_SHOTS.length}：${captured.join('、')}`);
  if (missing.length) throw new Error(`文件截圖不完整，缺少 ${missing.length} 張：${missing.join('、')}\n各段失敗原因：\n  - ${problems.join('\n  - ')}`);
});
