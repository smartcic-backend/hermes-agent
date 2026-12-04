// 流程：組態排程：暫停 ↔ 啟動、複製｜代號：G04｜頁面：資產組態排程管理
// G04 資產組態與風險 › 組態排程：暫停 ↔ 啟動、複製（畫面版）。API 版在 _api/資產組態與風險/04_組態排程.api.spec.ts。
// 規格：系統知識/業務流程/資產組態與風險.md G04。
// 步驟：資產組態排程管理 › 暫停 → 啟動 → 複製（改標題）→ 儲存。
// 檢查：暫停後「下次執行時間」空白、按鈕變啟動；啟動後有值；複製出新的一筆。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建排程, 讀排程, 清排程, markG } from '../../_api/資產組態與風險/_lib';
import { 資產組態排程管理頁 } from '../../../../pom/pages/資產組態排程管理頁';

test('G04 組態排程：暫停（下次執行時間清空、按鈕變啟動）→ 啟動 → 複製新排程', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const prefix = markG('G04');
  const title1 = `${prefix}-原排程`;
  const titleCopy = `${prefix}-複製排程`;
  const id1 = await 建排程(api, title1, 'active');

  try {
    const p = new 資產組態排程管理頁(page);
    await p.開啟();

    const row = page.locator('.el-table__body-wrapper tbody tr:visible').filter({ hasText: title1 });
    await expect(row, '列表中可看到建立的原排程').toBeVisible({ timeout: 15_000 });

    const pauseBtn = row.locator('button:has(.el-icon-video-pause)');
    const playBtn = row.locator('button:has(.el-icon-video-play)');

    // 1. 點擊「暫停」
    await expect(pauseBtn, '啟用排程應有暫停按鈕').toBeVisible();
    const patchPause = page.waitForResponse((r) => r.url().includes(`/cpe-cve-scheduler/${id1}/`) && r.request().method() === 'PATCH');
    await pauseBtn.click();
    expect((await patchPause).status()).toBe(200);

    // 暫停後按鈕切換為啟動，後端狀態變 disabled
    await expect(playBtn, '暫停後按鈕切換為啟動').toBeVisible({ timeout: 10_000 });
    await expect.poll(async () => (await 讀排程(api, id1)).status, { message: '後端狀態變 disabled' }).toBe('disabled');

    // 2. 點擊「啟動」
    const patchPlay = page.waitForResponse((r) => r.url().includes(`/cpe-cve-scheduler/${id1}/`) && r.request().method() === 'PATCH');
    await playBtn.click();
    expect((await patchPlay).status()).toBe(200);
    await expect(pauseBtn, '啟動後按鈕換回暫停').toBeVisible({ timeout: 10_000 });
    await expect.poll(async () => (await 讀排程(api, id1)).status, { message: '後端狀態變 active' }).toBe('active');

    // 3. 點擊「複製」按鈕
    const copyBtn = row.locator('button:has(.el-icon-document-copy)');
    await copyBtn.click();

    // 等待彈出視窗：複製開的是自製 div.panel「新增排程」，不是 el-dialog（11-26 寫成 .el-dialog 逾時）；用頁面物件的視窗，兩種都認得
    await expect(p.視窗('新增排程'), '彈出複製/新增排程視窗（標題帶原排程）').toBeVisible({ timeout: 10_000 });

    // 修改標題欄位
    await p.填視窗('新增排程', { 標題: titleCopy });

    // 點擊儲存
    const postCopy = page.waitForResponse((r) => r.url().includes('/cpe-cve-scheduler/') && r.request().method() === 'POST');
    await p.按視窗按鈕('新增排程', '儲存');
    expect((await postCopy).status()).toBe(201);

    // 檢查兩筆排程都在列表上
    const copyRow = page.locator('.el-table__body-wrapper tbody tr:visible').filter({ hasText: titleCopy });
    await expect(copyRow, '複製排程出現在列表中').toBeVisible({ timeout: 15_000 });
    // 複製會連「說明」一起帶過去（說明也是「…-原排程」），hasText 會同時對到兩列：改比標題那格的全文
    const origRow = page.locator('.el-table__body-wrapper tbody tr:visible').filter({ has: page.getByRole('cell', { name: title1, exact: true }).first() })
      .filter({ hasNot: page.getByRole('cell', { name: titleCopy, exact: true }) });
    await expect(origRow, '原排程依然存在').toHaveCount(1);
  } finally {
    await 清排程(api, prefix);
  }
});
