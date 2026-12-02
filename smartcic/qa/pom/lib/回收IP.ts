// 資產管理 › IP回收申請 › 新增：「選擇回收IP」的 IP 方塊。探索器沒記到（方塊是 div.checkbox，不是按鈕），gen_pom 產不出來，
// 定位器取自 11-03 晚在 .89 實測：
//   新增IP回收表單 的「選擇回收IP」：上方「關鍵字 IP」框（提示字「請輸入 IP」）打完整 IP → Enter → 方塊 div.checkbox（裡面 <p>IP</p>）
//   → 點 div.checkbox 本身（點裡面的字會被它擋）→ class 多一個 selected。預設一頁 40 顆、一千多頁，要先搜
// 視窗外層不是 .el-dialog，用整頁找（同一時間只會有一個「請輸入 IP」框看得到）
import type { Page } from '@playwright/test';

/** 在「新增IP回收表單」選要回收的 IP（可多顆）；每顆都要已配發、沒被別張單鎖住才會出現 */
export async function 選回收IP(page: Page, ips: string[]) {
  const kw = page.getByPlaceholder('請輸入 IP').filter({ visible: true }).last();
  for (const ip of ips) {
    await kw.fill(ip);
    await kw.press('Enter');
    const box = page.locator('div.checkbox').filter({ visible: true }).filter({ has: page.getByText(ip, { exact: true }) }).first();
    await box.waitFor({ timeout: 30_000 });
    if (!/\bselected\b/.test((await box.getAttribute('class')) || '')) await box.click();
  }
}
