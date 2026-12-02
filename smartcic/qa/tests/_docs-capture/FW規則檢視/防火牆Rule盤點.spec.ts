import { test, type Locator } from '@playwright/test';
import { captureDocShot, resetDocShots, type DocShotSection } from '../doc-capture';

const MODULE = 'FW規則檢視';
const PAGE = '防火牆Rule盤點';

/**
 * 「防火牆Rule盤點」列上的「撤銷」「相關協辦單」兩個按鈕的文件截圖（2026-10-08，使用者要求補這兩個按鈕的說明）。
 *
 * 按鈕從前端程式碼確認：每列操作 check（保留）／uncheck（不保留）／comments（相關協辦單，icon-list）；
 * 已確認的列「不保留」隱藏、「保留」變成「撤銷」（橘色 icon-recycle）。
 * 撤銷會先跳「確認要撤銷確認紀錄嗎？」——這裡只截圖，一律按「取消」，不會撤銷任何紀錄。
 *
 * 資料：預設篩選「目前負責人：登入者」時 admin 看不到任何 Rule，要先移除；稽核事件 20260803_Q3_OAFW 有 429 筆已確認（2026-10-08）。
 */

const EXPECTED_SHOTS = ['撤銷按鈕', '撤銷確認', '相關協辦單按鈕', '相關協辦單視窗'];

test('文件截圖導覽：防火牆Rule盤點（撤銷、相關協辦單）', async ({ page }) => {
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

  await page.goto('/fwaudit/#/cpfwconfirm');
  await page.waitForLoadState('networkidle');
  // 移除「目前負責人：登入者」預設篩選，不然 admin 看不到任何 Rule
  const tag = page.getByRole('button', { name: '關閉此標籤' }).filter({ visible: true });
  for (let i = 0; i < 5 && (await tag.count()); i++) {
    const w = page.waitForResponse((r) => r.url().includes('/fwauditconfirm/'), { timeout: 15000 }).catch(() => {});
    await tag.first().click();
    await w;
  }
  await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden' }).catch(() => {});
  const revoke = page.locator('button:visible:has(.icon-recycle)').first();
  await revoke.waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(800);

  await section('撤銷', async () => {
    // 截整個操作欄那一格，看得出撤銷和相關協辦單並排
    await shoot(revoke.locator('xpath=ancestor::td[1]'), '撤銷按鈕', 'step');
    await revoke.click();
    const box = page.locator('.el-message-box:visible');
    await box.waitFor();
    await page.waitForTimeout(400);
    await shoot(box, '撤銷確認', 'step');
    await box.getByRole('button', { name: '取消', exact: true }).click(); // 絕對不按確認
    await box.waitFor({ state: 'hidden' });
  });

  await section('相關協辦單', async () => {
    const btn = page.locator('button:visible:has(.icon-list)').first();
    await shoot(btn.locator('xpath=ancestor::td[1]'), '相關協辦單按鈕', 'step');
    await btn.click();
    const panel = page.locator('div.panel:visible').last();
    await panel.waitFor();
    await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden' }).catch(() => {});
    await page.waitForTimeout(1500);
    await shoot(panel, '相關協辦單視窗', 'step');
    await panel.locator('.panel-close, .el-icon-close, button[aria-label="關閉此對話框"]').first().click().catch(async () => { await page.keyboard.press('Escape'); });
  });

  const missing = EXPECTED_SHOTS.filter((l) => !captured.includes(l));
  console.log(`[文件截圖] 已截 ${captured.length}/${EXPECTED_SHOTS.length}：${captured.join('、')}`);
  if (missing.length) throw new Error(`文件截圖不完整，缺少 ${missing.length} 張：${missing.join('、')}\n各段失敗原因：\n  - ${problems.join('\n  - ')}`);
});
