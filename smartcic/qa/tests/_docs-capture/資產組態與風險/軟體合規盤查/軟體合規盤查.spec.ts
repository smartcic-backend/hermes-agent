import { test, type Locator, type Page } from '@playwright/test';
import { captureDocShot, resetDocShots, type DocShotSection } from '../../doc-capture';

const MODULE = '資產組態與風險/軟體合規盤查';

/**
 * 「軟體合規盤查」文件截圖（2026-10-29，五期 Test Plan 2.2.3～2.2.5 用）。
 * 在 .89 拍：規則 5 筆、通知規則 2 筆是 2026-10-29 用 API 建的示範資料。
 * 偵測事件 .89／.90 都沒有資料（要 AssetAgent 同步才會產生），這裡不拍。
 * 只開對話框看欄位，一律按「取消」，不儲存。對話框是 jsPanel（.panel），不是 el-dialog。
 */

async function dialogText(page: Page): Promise<string> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('.panel'))
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .map((e) => (e as HTMLElement).innerText)
      .join('\n=====\n')
  );
}

for (const cfg of [
  { page: '未授權軟體政策', url: '/gcb/#/unauthorizedSoftwarePolicy', addButton: '新增規則', extra: ['規則匯入'] },
  { page: '通知設定', url: '/gcb/#/alermSet', addButton: '新增事件通知', extra: [] as string[] },
]) {
  test(`文件截圖導覽：軟體合規盤查 ${cfg.page}`, async ({ page }) => {
    resetDocShots({ module: MODULE, page: cfg.page });
    page.setDefaultTimeout(15000);
    const shoot = async (target: Locator | Page, label: string, sec: DocShotSection, highlight?: Locator | Locator[]) => {
      await page.mouse.move(5, 5);
      await captureDocShot(target, { module: MODULE, page: cfg.page, label, section: sec, highlight });
    };

    await page.goto(cfg.url);
    await page.waitForLoadState('networkidle');
    const main = page.locator('.mainContent');
    await main.locator('.el-table__row').first().waitFor();
    await page.waitForTimeout(1000);

    const buttons = [cfg.addButton, ...cfg.extra].map((n) => main.locator('button', { hasText: n }).first());
    await shoot(main.locator('..'), '整頁', 'main', [...buttons, main.locator('.el-table').first()]);
    console.log(`[${cfg.page}] 列表文字：\n${await main.locator('.el-table').first().innerText()}`);

    // 列展開明細（有展開箭頭才拍）
    const expand = main.locator('.el-table__expand-icon').first();
    if (await expand.isVisible().catch(() => false)) {
      await expand.click();
      await page.waitForTimeout(800);
      await shoot(main.locator('..'), '展開明細', 'main', main.locator('.el-table__expanded-cell').first());
      console.log(`[${cfg.page}] 展開明細：\n${await main.locator('.el-table__expanded-cell').first().innerText()}`);
      await expand.click();
    }

    // 編輯（看第一列）與新增對話框：只看不存
    await buttons[0].click();
    await page.waitForTimeout(1200);
    const dlg = page.locator('.panel:visible').last();
    await shoot(dlg, '新增對話框', 'button');
    console.log(`[${cfg.page}] 新增對話框：\n${await dialogText(page)}`);
    await dlg.locator('button', { hasText: '取消' }).click().catch(() => page.keyboard.press('Escape'));
    await page.waitForTimeout(600);

    const edit = main.locator('.el-table__row').first().locator('i, svg, button').filter({ hasNot: page.locator('.el-switch') });
    console.log(`[${cfg.page}] 第一列功能按鈕數：${await edit.count()}`);
  });
}
