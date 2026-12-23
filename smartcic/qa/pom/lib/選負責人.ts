// 資產管理 › 資產負責人變更 › 新增：表格列上「新一級維運／新二級維運／新設計人員」格的選人。
// 探索器記成一堆同名「請選擇」（每列每格都是），gen_pom 分不出是哪一列哪一格；定位器取自 11-03 晚在 .89 實測：
//   視窗「新增資產一級維運變更表單」→ ip 欄標題下的框（提示字「請輸入 IP 關鍵字」，完整比對、要打完整 IP）→ Enter
//   → 那一列、表頭＝欄名的那一格 input 點下去 → 跳出人員清單（上方「搜尋名稱」，項目「帳號 (姓名)」）→ 點人
// 清單不是 el-select-dropdown，外層沒有固定 class：用「搜尋名稱」框和項目文字找
import type { Page } from '@playwright/test';
import { 同名 } from './同名';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 先把 IP 搜出來（表格一頁 5 筆、從 10.0.0.0 排，不搜找不到） */
export async function 搜負責人變更IP(page: Page, ip: string) {
  const kw = page.getByPlaceholder('請輸入 IP 關鍵字').filter({ visible: true }).last();
  await kw.fill(ip);
  await kw.press('Enter');
  await page.locator('tr').filter({ visible: true }).filter({ has: page.getByText(ip, { exact: true }) }).last().waitFor({ timeout: 30_000 });
}

/** IP 那一列的 欄（新一級維運／新二級維運／新設計人員）選 帳號 */
export async function 選新負責人(page: Page, ip: string, 欄: '新一級維運' | '新二級維運' | '新設計人員', 帳號: string) {
  const row = page.locator('tr').filter({ visible: true }).filter({ has: page.getByText(ip, { exact: true }) }).last();
  // 這個表不是 .el-table（11-03 實測 closest('.el-table') 是空的）：往外找第一個有表頭的容器
  const heads = await row.evaluate((tr) => {
    let box: Element | null = tr.parentElement;
    while (box && !box.querySelector('th')) box = box.parentElement;
    return [...(box?.querySelectorAll('th') || [])].map((th) => ((th as HTMLElement).innerText || '').split('\n')[0].trim());
  });
  // 兩個版本表頭叫法不同（新一級維運／新負責人，./同名.ts）
  const i = heads.findIndex((h) => 同名(欄, h));
  if (i < 0) throw new Error(`表頭沒有「${欄}」：${heads.join('、')}`);
  await row.locator('td').nth(i).locator('input').first().click();
  const q = page.getByPlaceholder('搜尋名稱').filter({ visible: true }).last();
  await q.fill(帳號);
  await page.getByText(new RegExp(`^\\s*${escape(帳號)}\\s*\\(`)).filter({ visible: true }).last().click();
}
