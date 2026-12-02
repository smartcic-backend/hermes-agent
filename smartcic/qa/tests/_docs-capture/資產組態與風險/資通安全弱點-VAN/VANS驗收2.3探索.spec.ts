import { test } from '@playwright/test';

/**
 * 五期 Test Plan 2.3 改寫前的探索（2026-10-30）：在 .89 把 VANS 五頁的選單、欄位、按鈕、對話框文字印出來，
 * 用來核對文件文字。只開對話框看，一律取消／Esc，不儲存。
 */

const PAGES = [
  { name: '機關總覽管理', url: '/gcb/#/orgManage' },
  { name: '資產CPE查詢', url: '/gcb/#/CPE' },
  { name: '資產KBID查詢', url: '/gcb/#/KBID' },
  { name: '資產弱點修補', url: '/gcb/#/assetWeaknessList' },
  { name: '組態排程管理', url: '/gcb/#/gcbSchedule' },
];

test('VANS 2.3 探索', async ({ page }) => {
  test.setTimeout(600000);
  page.setDefaultTimeout(15000);
  for (const p of PAGES) {
    await page.goto(p.url);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2500);
    const info = await page.evaluate(() => {
      const vis = (e: Element) => (e as HTMLElement).offsetParent !== null;
      const txt = (sel: string) => Array.from(document.querySelectorAll(sel)).filter(vis).map((e) => (e as HTMLElement).innerText.trim().replace(/\s+/g, ' ')).filter(Boolean);
      return {
        breadcrumb: txt('.el-breadcrumb, .breadcrumb').join(' | '),
        menuActive: txt('.el-menu-item.is-active, .el-submenu.is-opened > .el-submenu__title, .is-active'),
        headers: txt('.el-table__header-wrapper th'),
        buttons: txt('.mainContent button, .mainContent .el-radio-button, .mainContent .el-tabs__item'),
        inputs: Array.from(document.querySelectorAll('.mainContent input')).filter(vis).map((e) => (e as HTMLInputElement).placeholder),
        rows: txt('.el-table__body tr').slice(0, 3),
        mainText: ((document.querySelector('.mainContent') as HTMLElement)?.innerText || '').slice(0, 1500),
      };
    });
    console.log(`\n######## ${p.name}\n${JSON.stringify(info, null, 1)}`);
  }
  // 側邊選單全文
  const menu = await page.evaluate(() => (document.querySelector('.el-menu, aside, .sidebar') as HTMLElement)?.innerText);
  console.log(`\n######## 選單\n${menu}`);
});
