import path from 'node:path';
import { test, type Page } from '@playwright/test';

/**
 * 五期 Test Plan 2.3 探索第二步（2026-10-30）：.89 的 VANS 沒有 Agent 盤點資料（機關設備「未配置設備 0/0」、CPE／KBID 0 筆），
 * 改在 .90 看各頁資料、搜尋條件、對話框欄位文字。只看不存：對話框一律取消／關閉，不按儲存、確定匯出。
 * 登入：node scripts/_login_save_state.mjs --base=http://10.11.233.90/ --out=tests/_docs-capture/.auth/state_90.json
 */
test.use({
  baseURL: 'http://10.11.233.90',
  storageState: path.join(__dirname, '..', '..', '.auth', 'state_90.json'),
});

async function overlays(page: Page): Promise<string> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('.panel, .el-dialog__wrapper, .el-popover, .el-select-dropdown, .el-message-box__wrapper'))
      .filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden')
      .map((e) => (e as HTMLElement).innerText.trim().replace(/\n{2,}/g, '\n'))
      .filter((t) => t && !/Greenwich|繁體中文English/.test(t))
      .join('\n=====\n')
      .slice(0, 3000)
  );
}
async function mainText(page: Page): Promise<string> {
  return page.evaluate(() => ((document.querySelector('.mainContent') as HTMLElement)?.innerText || '').replace(/\n{2,}/g, '\n').slice(0, 2500));
}
// 對話框關法不一（jsPanel／el-dialog），一律重新整理頁面，確保不留遮罩、也不會誤存
async function close(page: Page) {
  await page.reload(); await page.waitForLoadState('networkidle'); await page.waitForTimeout(2500);
}
async function step(page: Page, tag: string, fn: () => Promise<void>) {
  try { await fn(); await page.waitForTimeout(1500); console.log(`\n######## ${tag}\n${await overlays(page)}`); }
  catch (e) { console.log(`\n######## ${tag} 失敗：${(e as Error).message.split('\n')[0]}`); }
  await close(page);
}

test('VANS 2.3 探索2（.90）', async ({ page }) => {
  test.setTimeout(900000);
  page.setDefaultTimeout(15000);
  const go = async (u: string) => {
    await page.goto(u); await page.waitForLoadState('networkidle'); await page.waitForTimeout(3000);
    console.log(`\n######## 頁面 ${u}\n${await mainText(page)}`);
  };
  const btn = (name: string) => page.locator('.mainContent button', { hasText: name }).first();

  await go('/gcb/#/orgManage');
  await step(page, '機關管理', () => btn('機關管理').click());
  await step(page, '機關設備管理', () => btn('機關設備管理').click());
  await step(page, '機關-搜尋條件', () => btn('搜尋條件').click());

  await go('/gcb/#/CPE');
  await step(page, 'CPE-取消僅顯示有CPE', async () => { await page.locator('.mainContent').getByText('僅顯示有 CPE 的資產').click(); await page.waitForTimeout(3000); console.log(await mainText(page)); });
  await step(page, 'CPE-機關篩選', () => page.locator('.mainContent').getByText('機關：').first().click());
  await step(page, 'CPE-搜尋條件', () => btn('搜尋條件').click());
  await step(page, 'CPE-匯出資料', () => btn('匯出資料').click());
  await step(page, 'CPE-點弱點數', () => page.locator('.el-table__body tr').first().locator('td').last().locator('span, a, button, div').first().click());

  await go('/gcb/#/KBID');
  await step(page, 'KBID-搜尋條件', () => btn('搜尋條件').click());
  await step(page, 'KBID-匯出資料', () => btn('匯出資料').click());
  await step(page, 'KBID-安裝紀錄', () => page.locator('.el-table__body tr').first().locator('td').last().locator('button, i, svg, span').first().click());

  await go('/gcb/#/assetWeaknessList');
  console.log(`檢視模式：${await page.locator('.el-radio-button, .el-tabs__item, .mainContent [role=tab]').allInnerTexts().catch(() => [])}`);
  await step(page, '弱點修補-匯出資料', () => btn('匯出資料').click());
  await step(page, '弱點修補-修補紀錄', () => btn('修補紀錄').click());
  await step(page, '弱點修補-編輯', () => page.locator('.el-table__body tr').first().locator('td').last().locator('button, i, svg').first().click());

  await go('/gcb/#/gcbSchedule');
  await step(page, '排程-新增', () => btn('新增').click());
});
