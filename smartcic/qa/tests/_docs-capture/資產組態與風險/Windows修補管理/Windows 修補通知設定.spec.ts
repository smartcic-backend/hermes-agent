import { test, type Locator } from '@playwright/test';
import { captureDocShot, resetDocShots, type DocShotSection } from '../../doc-capture';

const MODULE = '資產組態與風險/Windows修補管理';
const PAGE = 'Windows 修補通知設定';

/**
 * 「Windows 修補通知設定」文件截圖（2026-10-29，文件中心原本沒有這頁）。
 * 在 .89 拍：.90 這頁「取得設定失敗」（settings API 回空清單，見審核清單）。
 * 這是全域設定、儲存後立即套用到所有資產：只改畫面上的值來拍「還原／儲存可按」，拍完一律按「還原」，**絕不按儲存**。
 */

const EXPECTED_SHOTS = ['整頁', '提示列', '通知開關與收件人', '通知週期與門檻', '判定與資料來源', '還原與儲存-未修改', '還原與儲存-修改後'];

test('文件截圖導覽：Windows 修補通知設定', async ({ page }) => {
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

  await page.goto('/gcb/#/windowsPatchNotification');
  await page.waitForLoadState('networkidle');
  const main = page.locator('.mainContent');
  await main.locator('.notification-settings').waitFor();
  await page.waitForTimeout(1000);
  const footer = main.locator('.footer .button-container');

  await section('整頁', async () => { await shoot(main.locator('..'), '整頁', 'main'); });
  await section('提示列', async () => { await shoot(main.locator('.el-alert').first(), '提示列', 'main'); });
  await section('通知開關與收件人', async () => { await shoot(main.locator('.notification-settings'), '通知開關與收件人', 'main'); });
  // 收件人下拉不截：它是「打字搜尋」的下拉（要打字才列出人員），浮層整片都是人名，
  // captureDocShot 的馬賽克不遮下拉浮層（2026-10-29 實拍出未遮的人名，已刪）。文件用文字說明。
  await section('通知週期與門檻', async () => { await shoot(main.locator('.notification-schedule'), '通知週期與門檻', 'main'); });
  await section('判定與資料來源', async () => { await shoot(main.locator('.notification-rules'), '判定與資料來源', 'main'); });
  await section('還原與儲存-未修改', async () => { await shoot(footer, '還原與儲存-未修改', 'button'); });
  await section('還原與儲存-修改後', async () => {
    const first = main.locator('.notification-schedule .card.typeNumCount').first();
    await first.locator('.el-input-number__increase').click();
    await page.waitForTimeout(500);
    await shoot(main.locator('..'), '還原與儲存-修改後', 'button', [first.locator('.el-input-number'), ...(await footer.getByRole('button').all())]);
  });

  // 一定還原，不儲存
  const restore = footer.getByRole('button', { name: '還原' });
  if (await restore.isEnabled().catch(() => false)) await restore.click();
  await page.waitForTimeout(500);
  const missing = EXPECTED_SHOTS.filter((l) => !captured.includes(l));
  console.log(`[文件截圖] 已截 ${captured.length}/${EXPECTED_SHOTS.length}：${captured.join('、')}`);
  if (missing.length) throw new Error(`文件截圖不完整，缺少 ${missing.length} 張：${missing.join('、')}\n各段失敗原因：\n  - ${problems.join('\n  - ')}`);
});
