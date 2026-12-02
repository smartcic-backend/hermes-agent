// spec: IP配發申請 - 查詢與篩選（POM）
// seed: tests/_agents_trial/auth.setup.ts
//
// READ-ONLY test: do not click 送出/核可/儲存/刪除/退回/確認配發/新增/匯出/上傳,
// and do not log out — another automated job may be using the same admin account.
// Uses the shared Page Object (pom/pages/IP配發申請頁.ts, pom/lib/ListPage.ts) only —
// no raw locators in this file; all waiting is handled inside the page object methods.

import { test, expect } from '@playwright/test';
import { IP配發申請頁 } from '../../../pom/pages/IP配發申請頁';

test.describe('IP配發申請 - 查詢與篩選（POM）', () => {
  test('依申請序號篩選 - 結果列的申請序號皆包含篩選字串', async ({ page }) => {
    const p = new IP配發申請頁(page);

    // 1. 開啟 IP配發申請頁，切換到「已配發」分頁，讀取總筆數 totalBefore，確認 >0。
    await p.開啟();
    await p.切換分頁('已配發');
    const totalBefore = await p.讀取總筆數();
    expect(totalBefore).toBeGreaterThan(0);

    // 2. 讀取欄位值('申請序號') 的第一筆值，取第一個 '-' 前的前綴（prefix）。
    const firstSeq = (await p.讀取欄位值('申請序號'))[0];
    const prefix = firstSeq.split('-')[0];

    // 3. 用「申請序號」文字篩選 prefix，確認篩選標籤出現含「申請序號：prefix」，
    //    讀取總筆數 totalAfter <= totalBefore 且 >0，且每一筆「申請序號」欄位值都包含 prefix。
    await p.篩選文字('申請序號', prefix);
    const tags = await p.讀取篩選標籤();
    expect(tags).toContainEqual(expect.stringContaining(`申請序號：${prefix}`));

    const totalAfter = await p.讀取總筆數();
    expect(totalAfter).toBeLessThanOrEqual(totalBefore);
    expect(totalAfter).toBeGreaterThan(0);

    const filteredSeqs = await p.讀取欄位值('申請序號');
    for (const seq of filteredSeqs) {
      expect(seq).toContain(prefix);
    }

    // 4. 移除「申請序號」篩選標籤，確認篩選標籤不再含申請序號，且總筆數恢復成 totalBefore。
    await p.移除篩選標籤('申請序號');
    const tagsAfterRemove = await p.讀取篩選標籤();
    expect(tagsAfterRemove.some((t) => t.includes('申請序號'))).toBe(false);
    expect(await p.讀取總筆數()).toBe(totalBefore);
  });
});
