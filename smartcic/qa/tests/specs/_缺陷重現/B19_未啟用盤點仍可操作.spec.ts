// B19 重現：已停用（也已過期）的盤點，在資產盤點確認頁「確認」「無法確認」各按一次，記下畫面和 API 回應。
// 規則〔使用者 2026-10-08〕：能按確認的條件＝盤點「啟用中」而且今天在盤點期間內。
// 「2022年度，IP盤點作業」是已停用、期間到 2022/12/31 → 兩個按鈕都不該有效果。
// 使用者 2026-10-08 手動發現：確認按了失敗、畫面沒說原因；無法確認卻送得出去。使用者同意在這筆盤點上重做一次並錄 trace。
// 會寫入：若「無法確認」真的被接受，會在 2022 這筆盤點多一筆紀錄（使用者同意）。
import { test, expect, type Page, type Response } from '@playwright/test';
// @ts-expect-error .mjs 沒有型別
import { selectCampaign, readCounts } from '../../../pom/recipes/資產盤點.mjs';

const CAMPAIGN = '2022年度，IP盤點作業';

async function body(r: Response) {
  return (await r.text().catch(() => '')).slice(0, 300);
}

/** 按下動作後 3 秒內畫面上冒出的訊息（Element 的 el-message／el-notification／確認框） */
async function messagesAfter(page: Page, act: () => Promise<unknown>) {
  const seen = new Set<string>();
  const poll = (async () => {
    for (let i = 0; i < 15; i++) {
      for (const t of await page.locator('.el-message, .el-notification, .el-message-box__message').filter({ visible: true }).allInnerTexts().catch(() => []))
        if (t.trim()) seen.add(t.trim());
      await page.waitForTimeout(200);
    }
  })();
  await act();
  await poll;
  return [...seen];
}

test('已停用的 2022 盤點：確認、無法確認各按一次，兩個都應該被擋', async ({ page }) => {
  test.fail(true, '資產管理_資產盤點確認_已停用的盤點仍可按確認。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）');
  await page.goto('/assetsmanager/#/confirmCheck');
  await page.waitForResponse((r) => r.url().includes('/confirm-check-record/'), { timeout: 15_000 }).catch(() => {});
  await selectCampaign(page, CAMPAIGN);
  await page.waitForTimeout(1500);
  // 移除「一級維運：登入者」預設篩選，不然 admin 看不到任何資產
  const tag = page.getByRole('button', { name: '關閉此標籤' }).filter({ visible: true });
  for (let i = 0; i < 5 && (await tag.count()); i++) {
    const w = page.waitForResponse((r) => r.url().includes('/confirm-check-record/'), { timeout: 15_000 }).catch(() => {});
    await tag.first().click();
    await w;
  }
  await page.waitForTimeout(1500);

  const readonlyHint = await page.getByText(/只能查看|已停用|未啟用|已過期|到期/).filter({ visible: true }).allInnerTexts();
  const before = await readCounts(page).catch(() => null);
  const btnConfirm = page.getByRole('button', { name: '確認', exact: true, disabled: false }).filter({ visible: true });
  const btnCant = page.getByRole('button', { name: '無法確認', exact: true, disabled: false }).filter({ visible: true });
  test.info().annotations.push(
    { type: '畫面提示', description: readonlyHint.join('｜') || '（沒有任何「只能查看／已停用」之類的提示）' },
    { type: '可按的按鈕數', description: `確認 ${await btnConfirm.count()}、無法確認 ${await btnCant.count()}` },
    { type: '操作前數字', description: before?.text ?? '（讀不到）' },
  );

  // 1. 確認
  await test.step('按「確認」', async () => {
    expect(await btnConfirm.count(), '已停用的盤點，確認按鈕應該不能按（目前可以按）').toBe(0);
  }).catch(() => {});
  if (await btnConfirm.count()) {
    const resp = page.waitForResponse((r) => r.request().method() === 'POST' && /\/confirm-check-record\/check\//.test(r.url()), { timeout: 30_000 });
    const msgs = await messagesAfter(page, async () => {
      await btnConfirm.first().click();
      await page.locator('.el-message-box').getByRole('button', { name: '確認', exact: true }).click();
    });
    const r = await resp;
    test.info().annotations.push({ type: '確認 → API', description: `${r.request().url().replace(/^https?:\/\/[^/]+/, '')} → ${r.status()} ${await body(r)}｜畫面訊息：${msgs.join('｜') || '（沒有）'}` });
  }

  // 2. 無法確認（選第一個原因）
  if (await btnCant.count()) {
    const resp = page.waitForResponse((r) => r.request().method() === 'POST' && /can-not-check-reason/.test(r.url()), { timeout: 30_000 });
    const msgs = await messagesAfter(page, async () => {
      await btnCant.last().click();
      const dialog = page.getByRole('dialog', { name: '請選擇無法確認原因' });
      await dialog.locator('.el-select').click();
      await page.locator('.el-select-dropdown__item').filter({ visible: true }).first().click();
      await dialog.getByRole('button', { name: '送出' }).click();
    });
    const r = await resp;
    test.info().annotations.push({ type: '無法確認 → API', description: `${r.status()} 送出 ${r.request().postData()} 回 ${await body(r)}｜畫面訊息：${msgs.join('｜') || '（沒有）'}` });
    expect.soft(r.status(), '已停用的盤點，無法確認應該被後端擋下（不是 2xx）').toBeGreaterThanOrEqual(400);
  }
  await page.waitForTimeout(3000);
  const after = await readCounts(page).catch(() => null);
  test.info().annotations.push({ type: '操作後數字', description: after?.text ?? '（讀不到）' });
});
