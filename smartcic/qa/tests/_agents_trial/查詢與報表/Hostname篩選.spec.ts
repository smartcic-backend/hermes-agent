// 查詢與報表：搜尋條件「Hostname 包含 DCN」——測資取自使用者錄製的 tests/資產管理/06_IP資產報表/編輯資料/01_查詢與報表.spec.ts。
// 這頁沒有 Page Object：搜尋條件會組成一整串 pandas 運算式送給 POST /assetsmanagerapi/assetsmanager/stats/ip-stats/，
// gen_pom 的「一個欄位對一個參數」學不到。定位器照錄製腳本（去掉 .nth() 和 CapsLock 這類錄製雜訊）。
// 不寫死筆數（錄製腳本寫 1593，實際在 1590～1594 之間跳）：檢查的是畫面、API、送出條件三者一致。
// 只查詢，不按「新增報表排程」（錄製腳本會建一筆 TEST1 留在系統裡）。
import { test, expect, type Page } from '@playwright/test';

const PATH = '/assetsmanager/#/assetsManager/IpStatusFilter';
const STATS_API = /\/assetsmanagerapi\/assetsmanager\/stats\/ip-stats\/$/;

type Row = { ip: string; apply_Hostname: string | null };

/** 設一個「參數 運算子 值」的搜尋條件、按搜尋；回傳送出的條件和 API 回的資料 */
async function search(page: Page, param: string, op: string, value: string) {
  await page.getByRole('button', { name: '搜尋條件' }).click();
  await page.getByText('請選擇參數名稱', { exact: true }).click();
  await page.getByRole('option', { name: param, exact: true }).click();
  await page.getByText('請選擇運算子', { exact: true }).click();
  await page.getByText(op, { exact: true }).click();
  await page.getByRole('textbox', { name: '請輸入字串' }).fill(value);
  const resp = page.waitForResponse((r) => r.request().method() === 'POST' && STATS_API.test(r.url()), { timeout: 60_000 });
  await page.getByRole('button', { name: '搜尋', exact: true }).click();
  const r = await resp;
  expect(r.status(), '查詢 API 不該失敗').toBe(200);
  const sent = r.request().postDataJSON() as { filter: string };
  const body = (await r.json()) as { data: Row[]; length: number };
  test.info().annotations.push({ type: '送出的條件', description: sent.filter }, { type: 'API 筆數', description: String(body.length) });
  return { filter: sent.filter, rows: body.data, length: body.length };
}

/** 畫面上「1~30列 / 共N列」的 N */
async function shownTotal(page: Page) {
  const pager = page.locator('#IpStatusFilter').getByText(/共\s*[\d,]+\s*列/).first();
  await expect(pager).toBeVisible({ timeout: 45_000 }); // 這個條件約 1600 筆，API 要 10 幾秒
  return Number((await pager.innerText()).match(/共\s*([\d,]+)\s*列/)![1]!.replace(/,/g, ''));
}

test.beforeEach(async ({ page }) => {
  await page.goto(PATH);
  await expect(page.getByRole('button', { name: '搜尋條件' })).toBeVisible();
});

test('Hostname 包含 DCN：送出的條件、API 筆數、畫面筆數一致，且有資料', async ({ page }) => {
  const { filter, rows, length } = await search(page, 'Hostname', '包含', 'DCN');

  // 送出的條件要真的含使用者填的值（前端有沒有把條件組對）
  expect(filter).toContain('"DCN"');
  expect(filter).toMatch(/contains/);

  // API 自己的筆數欄和資料一致；有資料（錄製時約 1590 筆，不綁數字，只要求 > 0）
  expect(rows.length, 'API 的 length 欄＝資料筆數').toBe(length);
  expect(length).toBeGreaterThan(0);

  // 畫面顯示的總筆數＝API 回的筆數（前端有沒有顯示錯）
  expect(await shownTotal(page)).toBe(length);

  // 每一筆都符合條件。「Hostname」條件比對的是 apply_Hostname（申請時填的 Hostname），畫面列表顯示的也是它；
  // 回應裡另有 hostname／agentsystem_hostname（Agent 回報的，例 nrtrz17），兩者可以不同，不能拿來比。
  // 〔使用者 2026-10-07 查證〕172.18.139.146 畫面上是「NRTR-Z17 DCN」＝apply_Hostname，篩選結果正確。
  const notMatch = rows.filter((r) => !/dcn/i.test(r.apply_Hostname ?? ''));
  expect(notMatch.map((r) => `${r.ip} ${r.apply_Hostname}`), '每一筆的申請 Hostname 都含 DCN（不分大小寫）').toEqual([]);
});

test('Hostname 包含 不存在的值：0 筆，畫面也是 0', async ({ page }) => {
  const { filter, length } = await search(page, 'Hostname', '包含', 'zz_qa_not_exist_7f3');
  expect(filter).toContain('"zz_qa_not_exist_7f3"');
  expect(length).toBe(0);
  await expect(page.locator('#IpStatusFilter').getByText(/共\s*0\s*列/).first()).toBeVisible();
});
