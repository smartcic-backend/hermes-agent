// 流程：盤點：建立 → 確認／無法確認 → 統計｜代號：F26｜頁面：資產盤點建立、資產盤點統計、資產盤點確認｜模組：資產管理
// 資產盤點：跟資料版本無關的數字規則（不寫死任何預期數字，倒哪一版資料都成立）
//
// 規則來源：使用者口述（2026-10-05）
//   1. 盤點分布：已盤點（綠）＋ 未盤點（紅）＝ 資產總數（藍）
//   2. 「確認」和「無法確認」都算已盤點
//   3. 同一個盤點，資產盤點統計頁的數字＝資產盤點確認頁（確認頁要先按掉一級維運的篩選標籤）
//
// 前置資料：用配方（pom/recipes/資產盤點.mjs）自己建一個期限未到的盤點，測完刪掉。
// 確認／無法確認只會寫進這個自建的盤點，不會動到既有的盤點紀錄。
import { test, expect, type Locator, type Page } from '@playwright/test';
import path from 'node:path';
// @ts-ignore —— .mjs 沒有型別宣告；探索器（純 node）跟這裡共用同一份配方
import { setup, enterConfirmCheck, selectCampaign, readCounts, cleanup } from '../../../pom/recipes/資產盤點.mjs';

const AUTH_FILE = path.resolve(__dirname, '../../../playwright/.auth/agents-admin.json');
const COUNT_API = '/confirm-check-record-check-value-count/';

test.describe.configure({ mode: 'serial' });

let ctx: { baseUrl: string; name: string; deadline: string };

test.beforeAll(async ({ browser }, testInfo) => {
  const baseURL = String(testInfo.project.use.baseURL).replace(/\/$/, '');
  const context = await browser.newContext({ storageState: AUTH_FILE, baseURL });
  const page = await context.newPage();
  ctx = await setup(page, { baseUrl: baseURL });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (!ctx) return;
  const context = await browser.newContext({ storageState: AUTH_FILE, baseURL: ctx.baseUrl });
  const err = await cleanup(await context.newPage(), ctx);
  if (err) console.warn(`[盤點數字] 自建盤點「${ctx.name}」沒清掉：${err}`);
  await context.close();
});

async function openConfirmCheck(page: Page) {
  await page.goto('/assetsmanager/#/confirmCheck');
  const r = await enterConfirmCheck(page, ctx);
  expect(r.readonly, '自建的盤點期限還沒到，畫面不應該寫「只能查看」').toBe(false);
}

// 按下會改數字的動作，等數字 API 回來再讀
async function actAndReadCounts(page: Page, action: () => Promise<unknown>) {
  const counted = page.waitForResponse((r) => r.url().includes(COUNT_API), { timeout: 30000 });
  await action();
  await counted;
  await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: 60000 }).catch(() => {});
  return readCounts(page);
}

/**
 * 「確認」只有已配發、還沒確認的 IP 能按：前端寫 disabled: check_confirm || ip__allotted === false（2026-10-28 查前端程式）。
 * 〔實測 2026-10-28〕重置後第一頁 5 列是 10.0.0.x 未使用的 IP，確認全停用、無法確認可以按，測試等 30 秒逾時。
 * 往後翻到有能按的列為止；不用 IP 搜尋，搜尋會連上方的數字一起篩掉，後面比對總數就不準了。
 */
async function 翻到有可確認的列(page: Page, 可確認: Locator) {
  const 下一頁 = page.getByRole('button', { name: /共\s*\d+\s*列/ }).locator('xpath=following-sibling::button[last()]');
  for (let i = 0; i < 50; i++) {
    if (await 可確認.count()) return;
    const listed = page.waitForResponse((r) => r.url().includes('/confirm-check-record/?'), { timeout: 30000 });
    await 下一頁.click();
    await listed;
    await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: 60000 }).catch(() => {});
  }
  throw new Error('往後翻了 50 頁都沒有能按「確認」的列（只有已配發、還沒確認的 IP 能按）');
}

test('綠＋紅＝藍，確認和無法確認都算已盤點', async ({ page }) => {
  await openConfirmCheck(page);
  const c0 = await readCounts(page);
  expect(c0.total, `自建盤點「${ctx.name}」沒有任何資產，前置資料不完整（見業務規則：新盤點的資產清單何時產生）`).toBeGreaterThan(1);
  expect(c0.done + c0.todo, `一開始：${c0.text}`).toBe(c0.total);

  // 確認任一列。哪一列都可以，所以用第一列；下面的無法確認用最後一列，確保是不同的資產
  // 〔實測 2026-10-29〕功能欄是另一張表，它的 tr 沒有 el-table__row，所以只限定在 tr 裡（排除日期選擇器的「確認」）
  const 可確認 = page.locator('tr').getByRole('button', { name: '確認', exact: true, disabled: false }).filter({ visible: true });
  await 翻到有可確認的列(page, 可確認);
  const c1 = await actAndReadCounts(page, async () => {
    // 已確認過的列按鈕是停用的（每跑一次就用掉一列），只點可以按的
    await 可確認.first().click();
    await page.locator('.el-message-box').getByRole('button', { name: '確認', exact: true }).click();
  });
  expect(c1.done + c1.todo, `確認一筆後：${c1.text}`).toBe(c1.total);
  expect(c1.total, '確認不會改變資產總數').toBe(c0.total);
  expect(c1.done, `確認一筆後已盤點要 +1（${c0.text} → ${c1.text}）`).toBe(c0.done + 1);

  const c2 = await actAndReadCounts(page, async () => {
    await page.getByRole('button', { name: '無法確認', exact: true, disabled: false }).filter({ visible: true }).last().click();
    const dialog = page.getByRole('dialog', { name: '請選擇無法確認原因' });
    // Element Plus 的下拉要點外框 .el-select；點裡面唯讀的 input（role=combobox）不會展開選項（2026-10-05 實測）
    await dialog.locator('.el-select').click();
    await page.locator('.el-select-dropdown__item').filter({ visible: true }).first().click();
    await dialog.getByRole('button', { name: '送出' }).click();
  });
  // 〔實測 2026-10-08 v26.10〕無法確認改成背景處理：API 回 200「start batch check confirm check in celery work.」，
  // 數字不會馬上變。重新整理再讀，最多等 60 秒（等太久也算失敗：使用者會以為沒送出）。
  let c3 = c2;
  const until = Date.now() + 60_000;
  while (c3.done < c1.done + 1 && Date.now() < until) {
    await page.waitForTimeout(5000);
    c3 = await actAndReadCounts(page, () => page.locator('button:has(.el-icon-refresh)').filter({ visible: true }).first().click());
  }
  expect(c3.done + c3.todo, `無法確認一筆後：${c3.text}`).toBe(c3.total);
  expect(c3.done, `「無法確認」也算已盤點，60 秒內已盤點要再 +1（${c1.text} → ${c3.text}）`).toBe(c1.done + 1);
});

test('統計頁的數字＝確認頁（移除一級維運篩選後）', async ({ page }) => {
  await openConfirmCheck(page);
  const onCheck = await readCounts(page);

  await page.goto('/assetsmanager/#/confirmChart');
  await page.waitForResponse((r) => r.url().includes(COUNT_API), { timeout: 30000 }).catch(() => {});
  const counted = page.waitForResponse((r) => r.url().includes(COUNT_API), { timeout: 15000 }).catch(() => {});
  await selectCampaign(page, ctx.name);
  await counted;
  const onChart = await readCounts(page);

  const nums = (c: { done: number; todo: number; total: number }) => ({ done: c.done, todo: c.todo, total: c.total });
  expect(nums(onChart),`同一個盤點「${ctx.name}」：統計頁 ${onChart.text}，確認頁 ${onCheck.text}`).toEqual(nums(onCheck));
});
