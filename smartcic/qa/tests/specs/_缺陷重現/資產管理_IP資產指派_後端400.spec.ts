// 資產管理 › IP資產指派/回收：從畫面指派一顆未配發 IP，記下 easy-allocate 的回應（2026-10-20 更版後重現）。
// 起因：10-20 API 測試與種子腳本的 easy-allocate 都回 400「null value in column "network" of relation
// "assetsmanager_lifecycle"」；新版前端送的內容跟測試一樣，要確認畫面操作是不是也壞。
// 會改資料：把種子網段 10.99.1.0/28 的 .2 指派給 admin（.2-.4 種子設計是未配發；成功的話要回收還原）。
import { test, expect } from '@playwright/test';
import { IP資產指派_回收頁 } from '../../../pom/pages/IP資產指派_回收頁';
import { Api } from '../_api/資產管理/_lib';

const IP = '10.99.1.2';

// 指派成功後一定要還原：以前沒還原，.2 一直是已配發，09_篩選精確 三支每輪多一筆 10.99.1.2（2026-10-28 查到）
test.afterEach(async ({ page }) => {
  const api = await Api.as(page);
  if (!(await api.ip(IP))?.allotted) return;
  const r = await api.easyRevoke([IP]);
  expect(r.status, `還原 ${IP} 失敗：${JSON.stringify(r.json ?? r).slice(0, 300)}`).toBeLessThan(300);
  await api.waitAllotted(IP, false);
});

test('畫面指派未配發 IP → easy-allocate 應成功', async ({ page }) => {
  const p = new IP資產指派_回收頁(page);
  await p.開啟();
  await p.篩選文字('請輸入 IP', IP);
  // 頁面預設帶「配發狀態：已配發」，未配發的 IP 會被藏起來，先拿掉這個標籤
  await page.locator('.el-tag', { hasText: '配發狀態' }).locator('.el-tag__close').click();
  const row = page.locator('.el-table__body tr', { hasText: IP }).first();
  await row.locator('.el-checkbox').first().click();
  await page.getByRole('button', { name: /批量指派/ }).first().click(); // 新版 v26.10 勾選後的按鈕叫「批量指派」
  const dlg = page.getByRole('dialog').filter({ hasText: '指派原因' });
  await dlg.locator('.el-form-item', { hasText: '一級維運' }).locator('.el-select').click();
  await page.locator('.el-select-dropdown:visible .el-select-dropdown__item', { hasText: /^admin/ }).first().click();
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/allocate/easy-allocate/')),
    dlg.getByRole('button', { name: /確定|送出|儲存/ }).click(),
  ]);
  const body = await res.text();
  test.info().annotations.push({ type: 'easy-allocate', description: `${res.status()} ${body.slice(0, 300)}` });
  console.log('easy-allocate', res.status(), body.slice(0, 300));
  expect(res.status(), body.slice(0, 300)).toBe(201);
});
