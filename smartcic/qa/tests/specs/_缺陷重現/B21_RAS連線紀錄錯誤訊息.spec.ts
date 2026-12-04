// B21 重現：查詢RAS連線紀錄，查詢失敗時畫面顯示英文原文「[Errno 113] No route to host」，
// 後端其實有回中文 message「Splunk 無法連線，請確認主機位址、連接埠與網路連線」；另外按一次重新整理送出兩次一樣的查詢。
// .89 連不到 Splunk，所以每次查詢都會失敗（環境限制），這裡看的是「失敗時前端怎麼呈現」。只查詢、不改資料。
import { test, expect } from '@playwright/test';

test('查詢RAS連線紀錄：查詢失敗時應顯示中文訊息，按一次只查一次', async ({ page }) => {
  test.fail(true, 'RAS連線查閱_RAS連線紀錄_重新整理按一次查兩次、失敗訊息不是中文。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）');
  const calls: { status: number; body: string }[] = [];
  page.on('response', async (r) => {
    if (/\/vpntoken\/vpn-accesslog\/$/.test(new URL(r.url()).pathname)) calls.push({ status: r.status(), body: (await r.text().catch(() => '')).slice(0, 300) });
  });
  await page.goto('/vpnaudit/#/vpnlog');
  await page.waitForLoadState('networkidle');
  await page.getByRole('combobox', { name: 'vpn token 選擇' }).locator('..').click();
  await page.locator('.el-select-dropdown__item:visible').filter({ hasText: /^delta002$/ }).first().click();
  await page.mouse.click(900, 600);
  await page.getByRole('combobox', { name: '日期選擇' }).click();
  await page.getByRole('button', { name: '最近7天' }).click();
  await page.waitForTimeout(1000);
  expect(calls.length, '選 token、選日期不會自動查詢').toBe(0);

  // 重新整理＝「下載」左邊、同一排最近的按鈕（圖示是 SVG，沒有文字）
  const dl = await page.locator('.mainContent button:visible').filter({ hasText: '下載' }).first().boundingBox();
  const all = page.locator('.mainContent button:visible');
  let best = -1, bestDx = 1e9;
  for (let i = 0; i < (await all.count()); i++) {
    const bb = await all.nth(i).boundingBox();
    if (!bb || !dl || Math.abs(bb.y - dl.y) > 10 || bb.x >= dl.x) continue;
    if (dl.x - bb.x < bestDx) { bestDx = dl.x - bb.x; best = i; }
  }
  await all.nth(best).click();
  await page.waitForTimeout(3000);
  const shown = (await page.locator('.el-message:visible').allInnerTexts()).map((t) => t.trim()).join('｜');
  test.info().annotations.push(
    { type: '按一次重新整理送出的查詢', description: `${calls.length} 次：${calls.map((c) => c.status).join('、')}` },
    { type: '後端回應', description: calls[0]?.body ?? '（沒有）' },
    { type: '畫面訊息', description: shown || '（沒有）' },
  );
  expect.soft(calls.length, '按一次重新整理應該只查一次').toBe(1);
  expect.soft(shown, '應顯示後端給的中文訊息，不是英文技術細節').not.toMatch(/Errno|No route to host/);
});
