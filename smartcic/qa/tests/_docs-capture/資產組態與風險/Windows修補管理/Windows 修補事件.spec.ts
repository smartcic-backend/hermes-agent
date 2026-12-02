import path from 'node:path';
import { test, type Locator } from '@playwright/test';
import { captureDocShot, resetDocShots, type DocShotSection } from '../../doc-capture';

const MODULE = '資產組態與風險/Windows修補管理';
const PAGE = 'Windows 修補事件';

/**
 * 「Windows 修補事件」文件截圖（2026-10-29，文件中心原本沒有這頁）。
 * 在 .90 拍：.89 沒有排程、列表 0 筆；.90 有 111 筆（全部「無法判定」）。
 * .90 的帳密不在 .env，登入狀態由人自己登入產生：
 *   node scripts/_login_save_state.mjs --base=http://10.11.233.90/ --out=tests/_docs-capture/.auth/state_90.json
 * 只看不改：「匯出報表」按了會直接下載（2026-10-29 實測），只截按鈕本身、不點；負責人下拉整片人名，不截。
 */
test.use({
  baseURL: 'http://10.11.233.90',
  storageState: path.join(__dirname, '..', '..', '.auth', 'state_90.json'),
});

const EXPECTED_SHOTS = ['整頁', '展開明細', '搜尋框', '進階篩選', '事件狀態選項', '重新整理', '匯出報表'];

test('文件截圖導覽：Windows 修補事件', async ({ page }) => {
  resetDocShots({ module: MODULE, page: PAGE });
  page.setDefaultTimeout(15000);
  const captured: string[] = [];
  const problems: string[] = [];
  const section = async (label: string, fn: () => Promise<void>) => {
    await test.step(label, async () => {
      try { await fn(); } catch (err) { problems.push(`${label}：${(err as Error).message.split('\n')[0]}`); }
    });
  };
  const shoot = async (target: Locator, label: string, sec: DocShotSection, highlight?: Locator | Locator[]) => {
    await page.mouse.move(5, 5);
    await captureDocShot(target, { module: MODULE, page: PAGE, label, section: sec, highlight });
    captured.push(label);
  };

  await page.goto('/gcb/#/windowsPatchEvent');
  await page.waitForLoadState('networkidle');
  const main = page.locator('.mainContent');
  await main.locator('.el-table__body tr').first().waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(1000);
  const filterBar = main.locator('.searchBlock .AdvanceFilter');
  const btnWrap = main.locator('.searchBlock .btnWrap');

  await section('整頁', async () => { await shoot(main.locator('..'), '整頁', 'main'); });

  await section('展開明細', async () => {
    await main.locator('.el-table__body tr').first().locator('.el-table__expand-icon').click();
    const detail = main.locator('.el-table__expanded-cell').first();
    await detail.waitFor();
    await page.waitForTimeout(600);
    await shoot(main.locator('.tableSection'), '展開明細', 'main', detail);
    await main.locator('.el-table__expand-icon--expanded').first().click();
    await page.waitForTimeout(400);
  });

  await section('搜尋框', async () => { await shoot(filterBar, '搜尋框', 'button'); });

  await section('進階篩選', async () => {
    await filterBar.locator('button.el-tooltip__trigger').click();
    // 篩選面板是掛在 body 底下的浮層（.el-popper），不在搜尋列裡（2026-10-29 實測）
    const panel = page.locator('.el-popper.el-tooltip:visible').filter({ has: page.locator('button', { hasText: '確認' }) }).first(); // 欄位名是 placeholder，不能用 hasText 找
    await panel.waitFor();
    await page.waitForTimeout(500);
    await shoot(panel, '進階篩選', 'button');

    const statusSelect = panel.locator('.el-select').first();
    await statusSelect.click();
    const menu = page.locator('.el-select__popper:visible').last();
    await menu.waitFor();
    await page.waitForTimeout(500);
    await shoot(menu, '事件狀態選項', 'button');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await filterBar.locator('button.el-tooltip__trigger').click(); // 收起面板，不按確認
    await page.waitForTimeout(400);
  });

  await section('重新整理', async () => { await shoot(btnWrap.locator('button').first(), '重新整理', 'button'); });
  await section('匯出報表', async () => { await shoot(btnWrap.locator('button').filter({ hasText: '匯出報表' }), '匯出報表', 'button'); });

  const missing = EXPECTED_SHOTS.filter((l) => !captured.includes(l));
  console.log(`[文件截圖] 已截 ${captured.length}/${EXPECTED_SHOTS.length}：${captured.join('、')}`);
  if (missing.length) throw new Error(`文件截圖不完整，缺少 ${missing.length} 張：${missing.join('、')}\n各段失敗原因：\n  - ${problems.join('\n  - ')}`);
});
