import { test } from '@playwright/test';
import { captureDocShot } from '../../doc-capture';

const MODULE = '資產管理/IP資產使用者功能';
const PAGE = 'IP配發申請';

test('文件截圖：IP配發申請', async ({ page }) => {
  await page.goto('http://10.11.233.86/assetsmanager/#/assetsManager/userIpAllotment/apply');
  await page.waitForLoadState('networkidle');

  // 1. 列表畫面
  const listView = page.locator('.views').first();
  await listView.waitFor({ state: 'visible', timeout: 15000 });
  await captureDocShot(listView, { module: MODULE, page: PAGE, label: '列表畫面' });

  // 2. 各頁籤截圖
  for (const tabName of ['申請中', '已配發', '已抽單', '已退回']) {
    const tab = page.getByRole('tab', { name: tabName });
    if (await tab.isVisible({ timeout: 2000 }).catch(() => false)) {
      await tab.click();
      await page.waitForTimeout(500);
      await captureDocShot(listView, { module: MODULE, page: PAGE, label: `${tabName}清單` });
    }
  }

  // 切回申請中
  await page.getByRole('tab', { name: '申請中' }).click().catch(() => {});
  await page.waitForTimeout(500);

  // 3. 進階搜尋彈窗
  const searchBtn = page.getByRole('button', { name: '' }).or(page.locator('button.el-button--primary:has(i.el-icon-search)'));
  if (await searchBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await searchBtn.click();
    const searchDialog = page.locator('.el-dialog:visible').first();
    if (await searchDialog.isVisible({ timeout: 3000 }).catch(() => false)) {
      await captureDocShot(searchDialog, { module: MODULE, page: PAGE, label: '進階搜尋條件' });
      await page.keyboard.press('Escape');
    }
  }

  // 4. 新增申請彈窗
  const addBtn = page.getByRole('button', { name: /新增/ });
  if (await addBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await addBtn.click();
    const addDialog = page.locator('.el-dialog:visible').first();
    if (await addDialog.isVisible({ timeout: 3000 }).catch(() => false)) {
      await captureDocShot(addDialog, { module: MODULE, page: PAGE, label: '新增申請視窗' });
      await page.keyboard.press('Escape');
    }
  }

  // 5. 編輯視窗（若有資料列）
  const editBtn = page.locator('.el-table__body-wrapper tbody tr').first().locator('button').first();
  if (await editBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await editBtn.click();
    const editDialog = page.locator('.el-dialog:visible').first();
    if (await editDialog.isVisible({ timeout: 3000 }).catch(() => false)) {
      await captureDocShot(editDialog, { module: MODULE, page: PAGE, label: '編輯視窗' });
      const nextBtn = editDialog.getByRole('button', { name: '下一步' });
      if (await nextBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await nextBtn.click();
        await captureDocShot(editDialog, { module: MODULE, page: PAGE, label: 'IP清單確認畫面' });
      }
      await page.keyboard.press('Escape');
    }
  }
});
