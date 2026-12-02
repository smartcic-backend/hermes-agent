// spec: IP配發申請 - 查詢與篩選
// seed: tests/_agents_trial/seed.spec.ts
//
// READ-ONLY test: do not click 送出/核可/儲存/刪除/退回/確認配發/新增/匯出/上傳/下一步,
// and do not log out — another automated job may be using the same admin account.

import { test, expect } from '@playwright/test';

test.describe('IP配發申請 - 查詢與篩選', () => {
  test('依申請序號篩選 - 結果列的申請序號皆包含篩選字串', async ({ page }) => {
    await page.goto('/assetsmanager/#/assetsManager/userIpAllotment/apply');

    // 1. Switch to the 「已配發」 tab. Record the unfiltered total from the pagination text
    //    (format "1~30列 / 共6959列") as totalBefore. Expect totalBefore > 0.
    await page.getByRole('tab', { name: '已配發' }).click();
    const tabpanel = page.getByRole('tabpanel', { name: '已配發' });
    const paginationTotal = tabpanel.getByRole('button', { name: /共\d+列/ });
    const totalBeforeText = (await paginationTotal.textContent()) ?? '';
    const totalBefore = Number(totalBeforeText.match(/共(\d+)列/)?.[1]);
    expect(totalBefore).toBeGreaterThan(0);

    // 2. Open the advanced filter panel: icon-only button (no text, el-button is-text) inside
    //    `.AdvanceFilter`, next to the `.inputBox` quick-search box.
    //    Expect fields 申請序號/申請人員/申請說明/申請時間/配發人員/配發時間/退回說明 and buttons 清除/確認.
    await page.locator('.AdvanceFilter button.el-button.is-text').click();
    const filterPanel = page.getByRole('tooltip');
    await expect(filterPanel.getByRole('textbox', { name: '申請序號' })).toBeVisible();
    await expect(filterPanel.getByText('申請人員', { exact: true })).toBeVisible();
    await expect(filterPanel.getByRole('textbox', { name: '申請說明' })).toBeVisible();
    await expect(filterPanel.getByText('申請時間 ：')).toBeVisible();
    await expect(filterPanel.getByText('配發人員', { exact: true })).toBeVisible();
    await expect(filterPanel.getByText('配發時間 ：')).toBeVisible();
    await expect(filterPanel.getByRole('textbox', { name: '退回說明' })).toBeVisible();
    await expect(filterPanel.getByRole('button', { name: '清除' })).toBeVisible();
    await expect(filterPanel.getByRole('button', { name: '確認' })).toBeVisible();

    // 3. Read the 申請序號 of the first visible row as targetSeq (read at runtime, not hard-coded).
    //    Type the date prefix of it (e.g. "A20260812" from "A20260812-00002") into the 申請序號
    //    textbox and click 確認.
    const dataRows = tabpanel.getByRole('row').filter({ hasNotText: 'Sort by' });
    const targetSeq = (await dataRows.first().getByRole('cell').first().innerText()).trim();
    const prefix = targetSeq.split('-')[0];
    await filterPanel.getByRole('textbox', { name: '申請序號' }).fill(prefix);
    await filterPanel.getByRole('button', { name: '確認' }).click();

    //    - expect a filter tag "申請序號：<prefix>" next to the search box
    const filterTag = page.getByText(`申請序號：${prefix}`);
    await expect(filterTag).toBeVisible();

    //    - expect totalAfter <= totalBefore
    const totalAfterText = (await paginationTotal.textContent()) ?? '';
    const totalAfter = Number(totalAfterText.match(/共(\d+)列/)?.[1]);
    expect(totalAfter).toBeLessThanOrEqual(totalBefore);

    //    - expect every visible row's 申請序號 cell contains the prefix
    //    Do NOT assert any hard-coded row count; test data is reset to different versions.
    const filteredRowCount = await dataRows.count();
    for (let i = 0; i < filteredRowCount; i++) {
      const seqText = await dataRows.nth(i).getByRole('cell').first().innerText();
      expect(seqText).toContain(prefix);
    }

    // 4. Click the tag's 「關閉此標籤」 button. Expect the tag disappears and the total returns
    //    to totalBefore.
    await page.getByRole('button', { name: '關閉此標籤' }).click();
    await expect(filterTag).not.toBeVisible();
    await expect(paginationTotal).toHaveText(totalBeforeText);
  });
});
