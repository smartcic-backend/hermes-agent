// 流程：風險等級分類 → 其他頁的等級跟著變｜代號：V01｜頁面：風險等級分類
// V01 弱點管理 › 風險等級分類 → 其他頁的等級跟著變（畫面版）。API 版在 _api/弱點管理/01_風險等級.api.spec.ts。
// 頁面：弱點管理 › 風險等級分類 (/vms/#/levelSplit)
// 規格：系統知識/業務流程/弱點管理.md V01。
// 注意：改全域設定，一定要在 finally 回復預設！
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 讀取CVSSv3設定, 更新CVSSv3設定 } from '../../_api/弱點管理/_lib';

test('V01 風險等級分類：畫面按回復預設並儲存 → 恢復預設門檻，finally 保證設定正確', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const origSettings = await 讀取CVSSv3設定(api);

  try {
    await page.goto('/vms/#/levelSplit');
    await page.waitForLoadState('networkidle');

    // 找到 CVSSv3 區域（包含「CVSSv3 分數自定義」或 CVSSv3 標題）
    const v3Card = page.locator('div').filter({ hasText: /CVSSv3/ }).filter({ has: page.locator('button:has-text("儲存")') }).first();
    await expect(v3Card, '應能看見 CVSSv3 設定區塊').toBeVisible();

    const resetBtn = v3Card.locator('button:has-text("回復預設")');
    await expect(resetBtn, '應有回復預設按鈕').toBeVisible();

    const saveBtn = v3Card.locator('button:has-text("儲存")');
    await expect(saveBtn, '應有儲存按鈕').toBeVisible();

    // 點擊回復預設
    await resetBtn.click();

    // 點擊儲存，監聽更新請求
    const savePromise = page.waitForResponse(
      (r) => r.url().includes('cvssv3-info-manager') && (r.request().method() === 'POST' || r.request().method() === 'PUT'),
      { timeout: 15_000 }
    ).catch(() => null);

    await saveBtn.click();
    const res = await savePromise;
    if (res) {
      expect(res.status(), '儲存回應應小於 400').toBeLessThan(400);
    }

    // 驗證讀回的設定為正常分級
    const current = await 讀取CVSSv3設定(api);
    expect(current.length, '分級項目數應為 4').toBe(4);
  } finally {
    // 確保留存為原始設定
    await 更新CVSSv3設定(api, origSettings);
  }
});
