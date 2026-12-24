// IPAM固網管理 › 固定網路配發：開列表頁。手寫（12-24）。
// 「新增配發」的下拉、可配清單在視窗打開那一刻就固定：資料還沒載完就開，子類別、網段會一直是空的（P11、I8）。
// 不能用 networkidle 等：它在頁面自己開始載資料前就成立。最後載的是「子類別」代碼表，明確等它回來。
import type { Page } from '@playwright/test';

export async function 開固網配發頁(p: Page) {
  const 等 = (部分: string) => p.waitForResponse((r) => r.request().method() === 'GET' && r.status() < 400 && r.url().includes(部分), { timeout: 60_000 });
  // about:blank 強制重載：連續兩次 goto 同一個 hash，SPA 不會重打列表 API
  await p.goto('about:blank');
  const 載完 = Promise.all([等('/ipamapi/ipam/public-ip-customer-allocations/'), 等('sys_column=SUB_TYPE')]);
  await p.goto('/ipamFixed/#/allocate');
  await 載完;
  await p.locator('.mainContent .el-table__body-wrapper').first().waitFor();
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // 等畫面把剛到的資料畫完
}

const 表單 = (p: Page) => p.locator('div.panel:visible, .el-dialog:visible, .el-drawer:visible').last();

/**
 * 「新增配發」視窗：填 CIDR → 切到「顯示全部」→ 等可配網段列出來。
 * 「遞進式推薦／顯示全部」是二選一的模式鈕，不是「按了才查」（12-24 實測）：打開就是推薦模式、CIDR 一改自動查，只列系統建議的 1 筆；
 *   按任一顆都會換到另一種模式。要找指定網段、或確認某段「不在清單裡」，都要看全部模式。
 */
export async function 列出全部可配網段(p: Page, cidr: number) {
  const 回來 = (推薦: boolean) => p.waitForResponse((r) => {
    const u = new URL(r.url());
    return u.pathname.endsWith('/calculate-available-subnets/') && u.searchParams.get('cidr') === String(cidr) && u.searchParams.get('progressive') === String(推薦);
  }, { timeout: 30_000 });
  const 欄 = 表單(p).locator('.el-form-item').filter({ has: p.locator('.el-form-item__label', { hasText: /CIDR/ }) }).first().locator('input').first();
  if ((await 欄.inputValue()) !== String(cidr)) {
    const 自動查 = 回來(true); // 等它回來再切模式：晚到的推薦結果會蓋掉全部清單
    await 欄.fill(String(cidr));
    await 欄.blur();
    await 自動查;
  }
  const 全部 = 回來(false);
  await 表單(p).getByRole('button', { name: '顯示全部' }).click();
  await 全部;
  await 表單(p).locator('.el-checkbox').first().waitFor();
}
