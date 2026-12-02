import { test, type Locator } from '@playwright/test';
import { captureDocShot, resetDocShots, type DocShotSection } from '../../doc-capture';

const MODULE = '資產組態與風險/資通安全弱點-VAN';
const PAGE = '資產弱點修補';

/**
 * 「資產弱點修補」匯出資料的「政府規範匯出 (VANS 報表)」截圖（2026-10-08，使用者指出文件少了這個模式）。
 * 2026-10-08 實測：只有「資產 CPE 檢視」（#/assetsCpe）的資料匯出格式有這個選項；IP、CVE 只有一般資料匯出、寄送匯出清單。
 * 這頁有「全部修補」「快照」等會改資料的功能，這支只開匯出視窗、切選項、截圖，一律按「取消」——不匯出、不寄送、不上傳。
 */

const EXPECTED_SHOTS = ['資料匯出格式選項-CPE', '政府規範匯出VANS報表'];

test('文件截圖導覽：資產弱點修補（政府規範匯出）', async ({ page }) => {
  resetDocShots({ module: MODULE, page: PAGE });
  page.setDefaultTimeout(15000);
  const captured: string[] = [];
  const problems: string[] = [];
  const section = async (label: string, fn: () => Promise<void>) => {
    await test.step(label, async () => {
      try { await fn(); } catch (err) { problems.push(`${label}：${(err as Error).message.split('\n')[0]}`); }
    });
  };
  const shoot = async (target: Locator, label: string, sec: DocShotSection) => {
    await captureDocShot(target, { module: MODULE, page: PAGE, label, section: sec });
    captured.push(label);
  };

  await page.goto('/gcb/#/assetsCpe');
  await page.waitForLoadState('networkidle');
  await page.locator('.el-table__body tr').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
  await page.locator('.mainContent button:visible').filter({ hasText: '匯出資料' }).first().click();
  const dlg = page.locator('.el-dialog:visible').last();
  await dlg.waitFor();
  await page.waitForTimeout(800);

  await section('資料匯出格式選項', async () => {
    await dlg.locator('.el-select').first().click();
    const menu = page.locator('.el-select-dropdown:visible').last();
    await menu.waitFor();
    await page.waitForTimeout(400);
    // 下拉選單是掛在 body 底下的浮層，截不進對話框；截整頁再由組稿人裁，或直接截選單本身
    await shoot(menu, '資料匯出格式選項-CPE', 'button');
  });

  await section('政府規範匯出', async () => {
    await page.locator('.el-select-dropdown__item:visible').filter({ hasText: '政府規範匯出' }).first().click();
    await page.waitForTimeout(1000);
    await shoot(dlg, '政府規範匯出VANS報表', 'button');
  });

  await dlg.getByRole('button', { name: '取消', exact: true }).click(); // 不按確定匯出
  const missing = EXPECTED_SHOTS.filter((l) => !captured.includes(l));
  console.log(`[文件截圖] 已截 ${captured.length}/${EXPECTED_SHOTS.length}：${captured.join('、')}`);
  if (missing.length) throw new Error(`文件截圖不完整，缺少 ${missing.length} 張：${missing.join('、')}\n各段失敗原因：\n  - ${problems.join('\n  - ')}`);
});
