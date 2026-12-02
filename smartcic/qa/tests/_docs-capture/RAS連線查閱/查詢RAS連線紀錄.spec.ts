import { test, type Locator } from '@playwright/test';
import { captureDocShot, resetDocShots, type DocShotSection } from '../doc-capture';

const MODULE = 'RAS連線查閱';
const PAGE = '查詢RAS連線紀錄';

/**
 * 「查詢RAS連線紀錄」文件截圖（2026-10-08；文件中心原本只有「TEST」）。
 * 2026-10-08 實測（scripts 探測，唯讀）：
 * - token 只列啟用中的（API ?token_status=true），可複選；選 token、選日期都不會自動查詢；兩個都選了才出現重新整理／下載
 * - 按「重新整理」（下載左邊那顆）才查詢：POST /fwauditapi/vpntoken/vpn-accesslog/；.89 連不到 Splunk → 400「Splunk 無法連線」
 * - 改選 token 會清空日期；沒有資料時按下載只提示「無欄位資訊」
 * 結果表格的欄位依 Splunk 回傳而定（前端沒有寫死），.89 拍不到有資料的畫面。
 * 這支只截查詢前的畫面，不按重新整理（按了只會跳 Splunk 連線錯誤）。
 */

const EXPECTED_SHOTS = ['一開始的畫面', 'vpn-token選擇', '日期選擇', '選好之後', '重新整理與下載按鈕'];

test('文件截圖導覽：查詢RAS連線紀錄', async ({ page }) => {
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
  const view = page.locator('.views:visible, .mainContent .el-scrollbar__view').first();

  await page.goto('/vpnaudit/#/vpnlog');
  await page.waitForLoadState('networkidle');
  await page.getByRole('combobox', { name: 'vpn token 選擇' }).waitFor();
  await page.waitForTimeout(800);

  await section('一開始的畫面', async () => { await shoot(view, '一開始的畫面', 'main'); });

  await section('vpn-token選擇', async () => {
    await page.getByRole('combobox', { name: 'vpn token 選擇' }).locator('..').click();
    await page.waitForTimeout(600);
    await page.locator('.el-select-dropdown__item:visible').filter({ hasText: /^delta002$/ }).first().click();
    await page.locator('.el-select-dropdown__item:visible').filter({ hasText: /^noc01$/ }).first().click();
    await page.waitForTimeout(500);
    // 下拉選單掛在 body 底下，跟選擇框分開；截選單本身（看得出可以複選、已選的打勾）
    await shoot(page.locator('.el-select-dropdown:visible').last(), 'vpn-token選擇', 'step');
    await page.mouse.click(900, 600);
    await page.waitForTimeout(400);
  });

  await section('日期選擇', async () => {
    await page.getByRole('combobox', { name: '日期選擇' }).click();
    const panel = page.locator('.el-picker-panel:visible').last();
    await panel.waitFor();
    await page.waitForTimeout(500);
    await shoot(panel, '日期選擇', 'step');
    await page.getByRole('button', { name: '最近7天' }).click();
    await page.waitForTimeout(1200);
  });

  await section('選好之後', async () => {
    await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(800);
    await shoot(view, '選好之後', 'step');
    const dl = page.locator('.mainContent button:visible').filter({ hasText: '下載' }).first();
    await shoot(dl.locator('xpath=..'), '重新整理與下載按鈕', 'button');
  });

  const missing = EXPECTED_SHOTS.filter((l) => !captured.includes(l));
  console.log(`[文件截圖] 已截 ${captured.length}/${EXPECTED_SHOTS.length}：${captured.join('、')}`);
  if (missing.length) throw new Error(`文件截圖不完整，缺少 ${missing.length} 張：${missing.join('、')}\n各段失敗原因：\n  - ${problems.join('\n  - ')}`);
});
