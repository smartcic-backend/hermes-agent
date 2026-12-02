import type { Page } from '@playwright/test';

/**
 * 列表頁「勾選 → 刪除已選」的共用動作（業務流程：多選／批量刪除）。這裡不放 expect，斷言留給測試。
 * 〔實測 2026-11-13 資產管理 › 機房地點管理，tests/_agents_trial/_flow/資產管理/_probe_批量刪除〕
 *   - 「刪除已選」平常不在畫面上，勾了至少一列才出現在「新增」左邊。
 *   - 按下去跳 el-message-box「提醒｜確認刪除？」，按鈕「取消」「確認」。
 *   - 前端對每一筆各送一個 DELETE <資源>/<id>/（沒有批次 API），成功跳「刪除成功」。
 */
export type 批量刪除設定 = {
  /** hash 路由，例：/assetsmanager/#/assetsManager/DataCenter */
  url: string;
  /** 用來篩出自己建的資料的輸入框 placeholder；沒給就用畫面上第一個輸入框 */
  關鍵字欄?: string;
  /** 篩選用的值（自己建的資料共同的標記）；空字串＝不篩 */
  標記: string;
  /** 要勾的列各自含的文字 */
  勾: string[];
  /** 刪除按鈕的名稱（各頁用字不同） */
  按鈕?: RegExp;
  /** 進頁後、篩選前要先做的事（例：IPAM 切到 Private Pool 頁籤、點左邊網段群組） */
  進頁後?: (page: Page) => Promise<void>;
};

/** 進頁、篩出標記、勾選指定列、按刪除已選並確認。回傳畫面送出的 DELETE 網址和確認後的訊息 */
export async function 勾選後批量刪除(page: Page, c: 批量刪除設定) {
  // 同一個 SPA 只改 # 不會換頁，先離開再進
  await page.goto('about:blank');
  await page.goto(c.url);
  if (c.進頁後) await c.進頁後(page);
  await page.locator('.el-table:visible').first().waitFor({ timeout: 60_000 });
  // 標記給空字串＝這頁沒有篩選框（例：RAS Token 同步排程、角色權限管理），直接在第一頁找列
  if (c.標記) {
    const kw = c.關鍵字欄 ? page.getByPlaceholder(c.關鍵字欄).first() : page.locator('input[type=text]:visible, input:not([type]):visible').first();
    await kw.fill(c.標記);
    await kw.press('Enter');
  }
  const rows = page.locator('.el-table__body-wrapper tbody tr:visible');
  for (const t of c.勾) {
    const row = rows.filter({ hasText: t });
    await row.first().waitFor({ timeout: 30_000 });
    await row.first().locator('.el-checkbox').first().click();
  }
  const deletes: string[] = [];
  const onReq = (r: { method(): string; url(): string }) => { if (r.method() === 'DELETE' || /batch[-_]?delete/.test(r.url())) deletes.push(r.url()); };
  page.on('request', onReq);
  await page.getByRole('button', { name: c.按鈕 ?? /刪除已選|批量刪除|批次刪除/ }).first().click();
  const box = page.locator('.el-message-box').filter({ visible: true });
  await box.waitFor({ timeout: 15_000 });
  const 確認文字 = (await box.innerText()).replace(/\s+/g, ' ').trim();
  await box.getByRole('button', { name: /^(確認|確定)$/ }).click();
  // 前端一筆刪完才刪下一筆，全部刪完才跳訊息；後端慢時一筆要 11 秒（11-26 報表排程管理），15 秒等不到 → 放寬到 60 秒
  const msg = await page.locator('.el-message').filter({ visible: true }).first().innerText({ timeout: 60_000 }).catch(() => '');
  // 每筆一個 DELETE（有批次 API 的頁只有一個），最後一個可能比訊息晚：等到數量夠或 10 秒
  for (let t = 0; t < 20 && !deletes.some((u) => /batch/.test(u)) && deletes.length < c.勾.length; t++) await page.waitForTimeout(500);
  page.off('request', onReq);
  return { 確認文字, 訊息: msg.trim(), deletes, rows };
}
