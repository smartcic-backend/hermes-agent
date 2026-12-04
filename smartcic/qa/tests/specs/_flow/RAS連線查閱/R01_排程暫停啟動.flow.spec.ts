// 流程：RAS Token 同步排程：暫停 ↔ 啟動｜代號：R01｜頁面：RASToken同步排程
// R01 RAS連線查閱 › RAS Token 同步排程：暫停 ↔ 啟動（畫面版）。API 版在 _api/RAS連線查閱/02_排程暫停啟動.api.spec.ts。
// 頁面：RAS連線查閱 › RASToken同步排程（/vpnaudit/#/vpnTokenSchedule）
// 規格：系統知識/業務流程/RAS連線查閱.md R01。預期來源：業務規則「暫停」後不自動同步，「啟動」恢復。
// 步驟：暫停 → 啟動。列上按鈕啟用中顯示「暫停」（el-icon-video-pause），點後直接 PATCH {"status":"disabled"}，按鈕換成「啟動」（el-icon-video-play）。
// 資料：自己建一筆無害排程（停用、不刪 Token、不寄信），finally 刪除。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { RAS_CASES, ownerId, 建, 讀, 刪 } from '../../_api/RAS連線查閱/_lib';
import { RASToken同步排程頁, RASToken同步排程設定 } from '../../../../pom/pages/RASToken同步排程頁';

const c = RAS_CASES[2];
const ICON = RASToken同步排程設定.rowActions!['本頁'];

test('R01 RAS Token 同步排程：按啟動 → 狀態 active、按鈕變暫停；按暫停 → 狀態 disabled、按鈕變啟動', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const title = 'QA-FLOW-R01F' + Date.now().toString(36).toUpperCase();
  const owner = await ownerId(api);
  const id = await 建(api, c, title, owner);

  try {
    const p = new RASToken同步排程頁(page);
    await p.開啟();
    const row = page.locator('.mainContent .el-table__body-wrapper tbody tr:visible').filter({ hasText: title });
    await expect(row).toBeVisible();

    // 剛建是 disabled，列上按鈕應該是「啟動」
    const 啟動 = row.locator(`button:has(.${ICON['啟動']})`);
    const 暫停 = row.locator(`button:has(.${ICON['暫停']})`);

    // 1. 點啟動
    await expect(啟動, 'disabled 排程要有「啟動」按鈕').toBeVisible();
    const patch1 = page.waitForResponse((r) => r.url().includes(`/syncidmvpntoken-scheduler/${id}/`) && r.request().method() === 'PATCH');
    await 啟動.click();
    expect((await patch1).status()).toBe(200);
    await expect(暫停, '啟動後按鈕換成「暫停」').toBeVisible();
    await expect.poll(async () => (await 讀(api, c, id)).status, { message: '啟動後讀回狀態' }).toBe('active');

    // 2. 點暫停
    const patch2 = page.waitForResponse((r) => r.url().includes(`/syncidmvpntoken-scheduler/${id}/`) && r.request().method() === 'PATCH');
    await 暫停.click();
    expect((await patch2).status()).toBe(200);
    await expect(啟動, '暫停後按鈕換回「啟動」').toBeVisible();
    await expect.poll(async () => (await 讀(api, c, id)).status, { message: '暫停後讀回狀態' }).toBe('disabled');
  } finally {
    await 刪(api, c, id);
  }
});
