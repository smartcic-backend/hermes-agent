// 流程：Rapid7 同步排程：暫停 ↔ 啟動｜代號：V06｜頁面：Rapid7同步排程
// V06 弱點管理 › Rapid7同步排程：暫停 ↔ 啟動（畫面版）。API 版在 _api/弱點管理/06_Rapid7排程暫停啟動.api.spec.ts。
// 頁面：弱點管理 › Rapid7同步排程
// 規格：系統知識/業務流程/弱點管理.md V06。預期來源：業務規則〔操作說明〕「暫停」後不自動同步，「啟動」恢復。只驗狀態（.89 連不到 Rapid7）。
// 〔實測 11-20 probe〕列上按鈕：啟用中顯示「暫停」（el-icon-video-pause），按下直接 PATCH {"status":"disabled"}、沒有確認視窗，
// 按鈕換成「啟動」（el-icon-video-play）；畫面沒有狀態欄，狀態以按鈕＋API 讀回為準。
// 資料：API 建一筆無害排程（文件專用 IP、不寄信、每年 1/1 才跑），finally 刪掉。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建排程, 排程, 清排程 } from '../../_api/弱點管理/_lib';
import { Rapid7同步排程頁, Rapid7同步排程設定 } from '../../../../pom/pages/Rapid7同步排程頁';
import { 依據 } from '../../../basis';

依據('操作說明 弱點管理：「暫停」後不自動同步，「啟動」恢復');

const ICON = Rapid7同步排程設定.rowActions!['本頁'];

test('V06 Rapid7 排程：按暫停 → 狀態 disabled、按鈕變啟動；按啟動 → 狀態 active、按鈕變暫停', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const title = 'QA-FLOW-V06' + Date.now().toString(36).toUpperCase();
  const id = await 建排程(api, title);
  try {
    const p = new Rapid7同步排程頁(page);
    await p.開啟();
    const row = page.locator('.mainContent .el-table__body-wrapper tbody tr:visible').filter({ hasText: title });
    const 暫停 = row.locator(`button:has(.${ICON['暫停']})`);
    const 啟動 = row.locator(`button:has(.${ICON['啟動']})`);

    // 暫停
    await expect(暫停, '啟用中的排程要有「暫停」').toBeVisible();
    const patch1 = page.waitForResponse((r) => r.url().includes(`/rapid7-base/${id}/`) && r.request().method() === 'PATCH');
    await 暫停.click();
    expect((await patch1).status()).toBe(200);
    await expect(啟動, '暫停後按鈕換成「啟動」').toBeVisible();
    await expect.poll(async () => (await 排程(api, id)).status, { message: '暫停後讀回狀態' }).toBe('disabled');

    // 啟動
    const patch2 = page.waitForResponse((r) => r.url().includes(`/rapid7-base/${id}/`) && r.request().method() === 'PATCH');
    await 啟動.click();
    expect((await patch2).status()).toBe(200);
    await expect(暫停, '啟動後按鈕換回「暫停」').toBeVisible();
    await expect.poll(async () => (await 排程(api, id)).status, { message: '啟動後讀回狀態' }).toBe('active');
  } finally {
    await 清排程(api, [id]);
  }
});
