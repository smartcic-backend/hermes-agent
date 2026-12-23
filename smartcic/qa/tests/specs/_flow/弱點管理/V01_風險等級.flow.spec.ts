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
    // 頁面上 CVSSv2／v3／v4 三塊各有自己的「回復預設」「儲存」。只過濾含 CVSSv3 會抓到包住三塊的外層 div，
    // 點到的是 v2 的按鈕、沒送 v3 的請求（12-22 實測）；排除含 v2／v4 字樣的，剩下最外層就是 v3 那一塊
    const v3Card = page.locator('div')
      .filter({ hasText: 'CVSSv3 分數自定義' }).filter({ hasNotText: 'CVSSv2' }).filter({ hasNotText: 'CVSSv4' })
      .filter({ has: page.locator('button:has-text("儲存")') }).first();
    await expect(v3Card, '應能看見 CVSSv3 設定區塊').toBeVisible();

    const resetBtn = v3Card.locator('button:has-text("回復預設")');
    await expect(resetBtn, '應有回復預設按鈕').toBeVisible();

    const saveBtn = v3Card.locator('button:has-text("儲存")');
    await expect(saveBtn, '應有儲存按鈕').toBeVisible();

    // 點擊回復預設
    await resetBtn.click();

    // 點擊儲存，監聽更新請求
    // 前端每個等級各送一次 update；等最後一個（Critical），沒送出就是沒點到 v3 的儲存
    const savePromise = page.waitForResponse(
      (r) => r.url().includes('cvssv3-info-manager/update') && r.request().method() === 'POST' && /Critical/.test(r.request().postData() || ''),
      { timeout: 15_000 }
    );

    // 記下畫面送出的每個等級：那就是「預設」。〔實測 2026-12-22〕.89 的預設是 CVSS v3 標準 5 級（含「無」0 分），
    // 以前寫死「4 級」是錯的
    const sent: Record<string, [number, number]> = {};
    page.on('request', (q) => {
      if (!q.url().includes('cvssv3-info-manager/update') || q.method() !== 'POST') return;
      const x = q.postDataJSON();
      sent[x.cvssv3_level_en] = [Number(x.score.min), Number(x.score.max)];
    });
    await saveBtn.click();
    const res = await savePromise;
    expect(res.status(), '儲存回應應小於 400').toBeLessThan(400);

    // 讀回的門檻要跟畫面送出的預設一致
    expect(Object.keys(sent).length, '畫面應送出各等級的預設門檻').toBeGreaterThan(0);
    await expect.poll(async () => Object.fromEntries((await 讀取CVSSv3設定(api)).map((x: any) => [x.cvssv3_level_en, [Number(x.min_score), Number(x.max_score)]])),
      { message: '回復預設並儲存後，讀回的門檻應等於畫面送出的預設' }).toEqual(sent);
  } finally {
    // 確保留存為原始設定
    await 更新CVSSv3設定(api, origSettings);
  }
});
