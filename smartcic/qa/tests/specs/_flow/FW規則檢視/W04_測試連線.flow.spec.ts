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

  // 〔實測 2026-12-22〕視窗「新增防火牆」：名稱、host（提示字小寫「請輸入host...」）、port（預設 443）、帳號、密碼、確認密碼。
  // 「儲存」外觀是停用樣式但點得下去，點了跳「請先連線測試成功」、不送新增；測試連線 POST cpfw/apitest/，
  // 連不到回 400「無法連線到 Host，請確認 Host 設定正確」（約 10 秒）。host 用文件專用位址 192.0.2.99，一定連不到
  const 新增請求: string[] = [];
  page.on('request', (q) => { if (q.method() === 'POST' && q.url().includes(SMARTCENTER)) 新增請求.push(q.url()); });

  await page.getByRole('button', { name: '新增' }).click();
  const dialog = page.locator('div.panel, .el-dialog').filter({ visible: true }).filter({ hasText: '新增防火牆' }).last();
  await expect(dialog, '彈出新增防火牆視窗').toBeVisible();
  const 欄 = (標籤: string) => dialog.locator('.el-form-item')
    .filter({ has: page.locator('.el-form-item__label', { hasText: new RegExp(`^\\s*\\*?\\s*${標籤}\\s*[:：]?\\s*$`) }) }).first().locator('input');
  await 欄('名稱').fill(fwName);
  await 欄('host').fill('192.0.2.99');
  await 欄('帳號').fill('qa_test_val');
  await 欄('密碼').fill('QaTestVal123!');
  await 欄('確認密碼').fill('QaTestVal123!');

  const saveBtn = dialog.getByRole('button', { name: '儲存', exact: true });
  const 要先測 = page.locator('.el-message').filter({ hasText: '請先連線測試成功' });

  // 1. 不按測試連線就儲存 → 被擋
  await saveBtn.click();
  await expect(要先測.first(), '未測試連線就儲存應提示「請先連線測試成功」').toBeVisible();
  await expect(dialog, '未測試連線時點儲存，視窗應維持開啟').toBeVisible();

  // 2. 測試連線（連不到）→ 失敗訊息；再儲存 → 一樣被擋
  const testRes = page.waitForResponse((r) => r.url().includes('/cpfw/apitest/') && r.request().method() === 'POST', { timeout: 120_000 });
  await dialog.getByRole('button', { name: '測試連線', exact: true }).click();
  expect((await testRes).status(), '連不到的 host 測試連線應失敗').toBeGreaterThanOrEqual(400);
  await expect(page.locator('.el-message').filter({ hasText: '無法連線' }).first(), '應提示無法連線').toBeVisible();
  await expect(要先測).toHaveCount(0, { timeout: 10_000 }); // 等上一則提示消失，才分得出這次有沒有再跳
  await saveBtn.click();
  await expect(要先測.first(), '測試連線失敗後儲存應仍被擋').toBeVisible();
  await expect(dialog, '測試連線失敗時點儲存，視窗應維持開啟').toBeVisible();
  expect(新增請求, '整個過程不應送出新增防火牆').toEqual([]);

  // 關閉視窗
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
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
