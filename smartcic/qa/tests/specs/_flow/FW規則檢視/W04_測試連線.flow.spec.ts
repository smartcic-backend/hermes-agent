// 流程：防火牆管理：測試連線沒過不能存｜代號：W04｜頁面：防火牆管理
// W04 FW規則檢視 › 防火牆管理：測試連線沒過不能存（畫面版）。API 版在 _api/FW規則檢視/04_測試連線.api.spec.ts。
// 頁面：FW規則檢視 › 防火牆管理（/fwaudit/#/cpfwManager）
// 規格：系統知識/業務流程/FW規則檢視.md W04。
// 預期結果來源：操作說明「防火牆連線測試失敗時無法儲存」。
// 步驟：新增（假 Host）→ 不按測試連線就儲存；按測試連線（失敗）再儲存。
// 檢查：兩種都存不了、列表沒多一筆。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { fwcall, SMARTCENTER, PATH, markFW } from '../../_api/FW規則檢視/_lib';

test('W04 防火牆管理：不按測試連線或測試連線失敗均不能儲存，列表不新增', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const fwName = markFW('W04');

  await page.goto('/fwaudit/#/cpfwManager');
  await page.waitForLoadState('networkidle');

  const addBtn = page.getByRole('button', { name: /新增/i });
  await expect(addBtn, '要有新增按鈕').toBeVisible();
  await addBtn.click();

  const dialog = page.locator('.el-dialog:visible');
  await expect(dialog, '彈出新增視窗').toBeVisible();

  // 填寫假防火牆資訊
  await dialog.locator('input[placeholder*="名稱"], input[name*="name"]').first().fill(fwName);
  const hostInput = dialog.locator('input[placeholder*="Host"], input[placeholder*="IP"], input[name*="host"]').first();
  await hostInput.fill('192.0.2.99');

  const userInputs = dialog.locator('input[type="text"]:visible, input[type="password"]:visible');
  const count = await userInputs.count();
  for (let i = 0; i < count; i++) {
    const val = await userInputs.nth(i).inputValue();
    if (!val) {
      await userInputs.nth(i).fill('qa_test_val');
    }
  }

  const saveBtn = dialog.getByRole('button', { name: /儲存|確定|確認/i });
  const testConnBtn = dialog.getByRole('button', { name: /測試連線/i });

  // 1. 不按測試連線就儲存 → 應被擋（視窗維持開啟）
  if (await saveBtn.isVisible()) {
    await saveBtn.click();
    await expect(dialog, '未測試連線時點儲存，對話框應維持開啟').toBeVisible();
  }

  // 2. 按測試連線（失敗）再儲存
  if (await testConnBtn.isVisible()) {
    const testPromise = page.waitForResponse((r) => r.url().includes('/apitest/')).catch(() => null);
    await testConnBtn.click();
    await testPromise;

    if (await saveBtn.isVisible()) {
      await saveBtn.click();
      await expect(dialog, '測試連線失敗時點儲存，對話框應維持開啟').toBeVisible();
    }
  }

  // 關閉視窗
  const cancelBtn = dialog.getByRole('button', { name: /取消/i });
  if (await cancelBtn.isVisible()) {
    await cancelBtn.click();
  } else {
    await dialog.locator('.el-dialog__headerbtn').click();
  }
  await expect(dialog).not.toBeVisible();

  // 檢查列表無此筆資料
  const rows = page.locator('.el-table__body-wrapper tbody tr:visible');
  await expect(rows.filter({ hasText: fwName })).toHaveCount(0);

  // API 再次確認列表未增加
  const listRes = await fwcall(api, 'GET', `${SMARTCENTER}?cpfwname=${fwName}`, undefined, PATH.防火牆管理);
  const items = listRes.json?.results ?? listRes.json ?? [];
  const found = items.filter((x: any) => x.cpfwname === fwName);
  expect(found.length, '後端列表亦不應有多餘的假防火牆').toBe(0);
});
