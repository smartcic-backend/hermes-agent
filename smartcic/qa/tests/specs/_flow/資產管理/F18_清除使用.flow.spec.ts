// 流程：清除使用｜代號：F18｜頁面：個人IP配發狀態查詢、IP清除使用、IP資產指派/回收
// F18 資產管理 › 清除使用（畫面版）。API 版在 _api/資產管理/05_共用.api.spec.ts「清除使用」。
// 規格：系統知識/業務流程/資產管理.md F18。三個入口都打 POST network-ip-status-update/clear-used/。
// 限制：「使用中」只有掃描來的真資料（種子建不出來），每清一筆就少一筆、重置前補不回來。
//   一輪只清 1 筆真資料（IP清除使用 這個入口）；IP資產指派/回收 用自己指派、未使用的 IP，只測「不出錯」。
// 個人IP配發狀態查詢：「已配發/未使用」的列「功能」欄是「—」、沒有清除按鈕（11-05 probe），只有已使用的真資料才有；
//   使用者 11-05：要真的清，這個入口每輪另外用 1 筆（已配發/已使用；admin 在這頁看得到全部 IP，admin 自己是一級的只有 7 顆、都沒在用）。
//   畫面：左邊網段樹「搜尋 Network Class」→ 網段列「→」→ 右邊 IP 表「關鍵字」→ 那列「功能」欄的按鈕。
import { test, expect, type Page } from '@playwright/test';
import { Api, ADMIN, mark } from '../../_api/資產管理/_lib';
import { IP清除使用頁 } from '../../../../pom/pages/IP清除使用頁';
import { IP資產指派_回收頁 } from '../../../../pom/pages/IP資產指派_回收頁';
import { 個人IP配發狀態查詢頁 } from '../../../../pom/pages/個人IP配發狀態查詢頁';
import type { ListPage } from '../../../../pom/lib/ListPage';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const 清除送出 = (page: Page) => page.waitForResponse((r) => r.url().includes('network-ip-status-update/clear-used/') && r.request().method() === 'POST', { timeout: 60_000 });

/** 列上「清除使用」→ 提醒框按確認，回傳 clear-used 的回應 */
async function 列上清除(p: ListPage, ip: string) {
  await p.列操作(ip, '清除使用');
  const sent = 清除送出(p.page);
  await p.目前彈窗().getByRole('button', { name: '確認' }).click();
  return sent;
}

test('F18-1 IP清除使用：使用中、未配發的 IP 清除 → 變未使用、從清單消失（一輪只清 1 筆真資料）', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const used = await api.aggRows('network-ip-status', `used = 'True' and allotted = 'False'`);
  test.skip(used.length === 0, '「未配發但在用」的真資料清光了，要等下次重置才補得回來');
  // 篩選是「包含」比對：挑 172.18.0.1 會連 172.18.0.10～18 一起出現、不知道按哪一列（12-23），所以挑不是別顆開頭的
  const ip = used.find((r) => !r.locked && !used.some((o) => o.ip !== r.ip && o.ip.includes(r.ip)))?.ip;
  test.skip(!ip, '「未配發但在用」的都被鎖住');
  test.info().annotations.push({ type: '清掉的真資料', description: `${ip}（剩 ${used.length - 1} 筆）` });

  const p = new IP清除使用頁(page);
  await p.開啟();
  await p.篩選文字('請輸入 IP', ip!);
  const res = await 列上清除(p, ip!);
  expect(res.status(), `清除使用失敗：${(await res.text()).slice(0, 200)}`).toBeLessThan(300);

  await expect.poll(async () => (await api.ip(ip!)).used, { timeout: 30_000, message: '清除後要變未使用' }).toBe(false);
  expect.soft((await api.ip(ip!)).allotted, '清除使用不該變成已配發').toBe(false);
  await p.開啟();
  await p.篩選文字('請輸入 IP', ip!);
  expect.soft((await p.讀取資料列()).some((r) => r.includes(ip!)), `清除後 IP清除使用 清單還有 ${ip}`).toBe(false);
});

// 11-05 實測：未使用的 IP 列上「清除使用」是停用的（畫面先擋住），所以畫面版測「按不下去、IP 不變」；
// 「未使用的 IP 清除不出錯」只有打 API 才碰得到，在 API 版。
test('F18-2 IP資產指派/回收：已配發、未使用的 IP，列上清除使用是停用的，IP 不變', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN, mark('F18指派'))).status).toBe(201);
  try {
    const p = new IP資產指派_回收頁(page);
    await p.開啟();
    await p.篩選文字('請輸入 IP', ip);
    const 列 = page.locator('.el-table__body tr').filter({ visible: true }).filter({ has: page.locator('td', { hasText: new RegExp(`^\\s*${ip.replace(/\./g, '\\.')}\\s*$`) }) }).first();
    await expect(列.locator('button:has(.icon-clear-use)'), '未使用的 IP 清除按鈕應該停用').toBeDisabled();
    const after = await api.ip(ip);
    expect.soft(after.allotted, '還是已配發').toBe(true);
    expect.soft(after.firstipuserlink__username__username, '一級維運不變').toBe(ADMIN);
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
  }
});

test('F18-3 個人IP配發狀態查詢：已配發、已使用的 IP 清除 → 變未使用（一輪用 1 筆真資料）', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const rows = await api.aggRows('network-ip-status', `used = 'True' and allotted = 'True'`);
  // 關鍵字是包含比對：挑末碼三位數的，搜出來才只有它一顆
  const ip = rows.find((r) => !r.locked && Number(r.ip.split('.')[3]) >= 100)?.ip;
  test.skip(!ip, '沒有「已配發/已使用」又沒被鎖的 IP');
  const net = ip!.split('.').slice(0, 3).join('.') + '.0';
  test.info().annotations.push({ type: '清掉的真資料', description: `${ip}（網段 ${net}，已配發/已使用剩 ${rows.length - 1} 筆）` });

  const q = new 個人IP配發狀態查詢頁(page);
  await q.開啟();
  const 網段框 = page.getByPlaceholder('搜尋 Network Class').filter({ visible: true }).first();
  await 網段框.fill(net);
  await 網段框.press('Enter');
  const 網段列 = page.locator('.el-table__body tr').filter({ visible: true }).filter({ has: page.locator('.tree .ip p', { hasText: new RegExp(`^${esc(net)}$`) }) }).first();
  await 網段列.locator('button').last().click();
  // 左邊網段樹、右邊 IP 表同時在畫面上；點進去後右邊「上層 Network Class」＝這個網段
  await expect(page.getByRole('textbox', { name: '上層 Network Class' }).filter({ visible: true }).first()).toHaveValue(net, { timeout: 30_000 });
  const kw = page.getByPlaceholder('關鍵字').filter({ visible: true }).first();
  await kw.fill(ip!);
  await kw.press('Enter');
  // IP 欄和「功能」欄在不同的表（固定欄各一張），同一顆 IP 在兩張表是同一列：先找 IP 在第幾列
  const ipCell = page.getByRole('cell', { name: ip!, exact: true }).filter({ visible: true }).first();
  await expect(ipCell, `個人IP配發狀態查詢 找不到 ${ip}`).toBeVisible({ timeout: 30_000 });
  const 第幾列 = await ipCell.evaluate((td) => [...td.closest('tbody')!.children].indexOf(td.closest('tr')!));
  const 功能表 = page.locator('table').filter({ visible: true }).filter({ has: page.getByRole('columnheader', { name: '功能', exact: true }) }).last();
  const 按鈕 = 功能表.locator('tbody tr').nth(第幾列).locator('td').last().locator('button');
  await expect(按鈕, '已使用的 IP「功能」欄應該有清除按鈕').toHaveCount(1);
  await 按鈕.click();
  const sent = 清除送出(page);
  await q.目前彈窗().getByRole('button', { name: '確認' }).click();
  const res = await sent;
  expect(res.status(), `清除使用失敗：${(await res.text()).slice(0, 200)}`).toBeLessThan(300);
  await expect.poll(async () => (await api.ip(ip!)).used, { timeout: 30_000, message: '清除後要變未使用' }).toBe(false);
});
