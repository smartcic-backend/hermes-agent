// page_check：打開 .89 某一頁，看畫面上有沒有某段字（＋可選：某段錯字不該出現），截一張整頁圖。
// 由 scripts/explore/page_check.mjs 呼叫（帶 PAGE_URL／PAGE_TEXT／PAGE_ABSENT），沒帶參數就略過，所以一般整批跑不會動到它。
// 給「重測方式＝手動」又沒有重現測試的缺陷用：員工一行指令拿到「有／沒有」，不用自己一步步操作瀏覽器（11-11：qwen 自己操作 35 分鐘）。
// 唯讀：只打開頁面、等畫面穩定、讀字、截圖；不點任何按鈕。
import { test, expect } from '../../fixtures';

const url = process.env.PAGE_URL || '';
const text = process.env.PAGE_TEXT || '';
const absent = process.env.PAGE_ABSENT || '';

test('page_check', async ({ page }, testInfo) => {
  test.skip(!url, '沒帶 PAGE_URL（由 scripts/explore/page_check.mjs 呼叫）');
  await page.goto(url);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1500); // Element UI 表格、選單畫完
  const body = await page.locator('body').innerText();
  const shot = testInfo.outputPath('page.png');
  await page.screenshot({ path: shot, fullPage: true });
  testInfo.annotations.push(
    { type: 'screenshot', description: shot },
    { type: 'url', description: page.url() },
    { type: 'text-found', description: String(!text || body.includes(text)) },
    { type: 'absent-found', description: String(!!absent && body.includes(absent)) },
  );
  if (text) expect(body, `畫面上要有「${text}」`).toContain(text);
  if (absent) expect(body, `畫面上不該有「${absent}」`).not.toContain(absent);
});
