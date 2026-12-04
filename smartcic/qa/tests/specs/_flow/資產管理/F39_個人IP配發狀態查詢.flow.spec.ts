// 流程：個人IP配發狀態查詢：詳細內容 → 單筆清除＋批量清除｜代號：F39｜頁面：個人IP配發狀態查詢
// F39 資產管理 › 個人IP配發狀態查詢：網段「已配發/已使用」數字 → 詳細內容 → 單筆清除＋左側勾選批量清除 → 數字跟著變（畫面版）。
// API 版在 _api/資產管理/20_個人IP配發狀態查詢.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F39（使用者 11-20）。文件中心：清除使用＝IP 變未使用；批次清除＝勾多筆一次清除。
// 〔實測 11-05、11-20〕左邊「搜尋 Network Class」→ 網段列最後一個按鈕（詳細內容）→ 右邊 IP 表（每頁 30 列、IP 由小到大）；
//   IP 欄和「功能」欄、勾選框在不同的表（固定欄），同一顆 IP 在每張表是同一列。
// 限制：「已配發/已使用」只有掃描來的真資料，清了補不回來；這支一輪用 3 筆（使用者 11-20：真資料夠用）。
//   挑末碼 < 30 的 3 顆，詳細內容第一頁就看得到，不用翻頁。
import { test, expect, type Page } from '../../../fixtures';
import { Api } from '../../_api/資產管理/_lib';
import { 個人IP配發狀態查詢頁 } from '../../../../pom/pages/個人IP配發狀態查詢頁';

const esc = (s: string) => s.replace(/\./g, '\\.');
const 清除送出 = (page: Page) => page.waitForResponse((r) => r.url().includes('/clear-used/') && r.request().method() === 'POST', { timeout: 30_000 });

/** 網段列表搜這個網段，讀「已配發/未使用」「已配發/已使用」兩個數字，回傳那一列 */
async function 網段數字(page: Page, net: string) {
  await new 個人IP配發狀態查詢頁(page).開啟();
  const 框 = page.getByPlaceholder('搜尋 Network Class').filter({ visible: true }).first();
  await 框.fill(net);
  await 框.press('Enter');
  const 列 = page.locator('.el-table__body tr').filter({ visible: true }).filter({ has: page.locator('.tree .ip p', { hasText: new RegExp(`^${esc(net)}$`) }) }).first();
  await expect(列).toBeVisible({ timeout: 30_000 });
  const heads = (await page.locator('.el-table__header th').filter({ visible: true }).allInnerTexts()).map((s) => s.trim());
  const cells = (await 列.locator('td').allInnerTexts()).map((s) => s.trim());
  const n = (h: string) => Number(cells[heads.indexOf(h)]);
  return { 列, 未使用: n('已配發/未使用'), 已使用: n('已配發/已使用') };
}
/** IP 在右邊 IP 表的第幾列 */
async function 第幾列(page: Page, ip: string) {
  const cell = page.getByRole('cell', { name: ip, exact: true }).filter({ visible: true }).first();
  await expect(cell, `詳細內容找不到 ${ip}`).toBeVisible({ timeout: 30_000 });
  return cell.evaluate((td) => [...td.closest('tbody')!.children].indexOf(td.closest('tr')!));
}

test('F39 個人IP配發狀態查詢：詳細內容 → 功能列清除 1 顆、勾選批量清除 2 顆 → 3 顆變未使用、網段數字 -3', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const rows = (await api.aggRows('network-ip-status', `used = 'True' and allotted = 'True'`)).filter((r) => !r.locked && Number(r.ip.split('.')[3]) < 30);
  const byNet = new Map<string, string[]>();
  for (const r of rows) byNet.set(r.network, [...(byNet.get(r.network) ?? []), r.ip]);
  const net = [...byNet.keys()].find((n) => byNet.get(n)!.length >= 3);
  test.skip(!net, '沒有末碼 < 30、「已配發/已使用」至少 3 顆的網段');
  const [a, b, c] = byNet.get(net!)!;
  test.info().annotations.push({ type: '清掉的真資料', description: `${net}：${a}（功能列）、${b}、${c}（批量）` });

  // 1. 網段數字 → 詳細內容
  const before = await 網段數字(page, net!);
  expect(before.已使用, '這個網段「已配發/已使用」應該 ≥ 3').toBeGreaterThanOrEqual(3);
  await before.列.locator('button').last().click();
  await expect(page.getByRole('textbox', { name: '上層 Network Class' }).filter({ visible: true }).first()).toHaveValue(net!, { timeout: 30_000 });
  // 詳細內容裡「已配發/已使用」的列數＝網段數字（同一頁 30 列放得下才比）
  const 狀態們 = await page.getByRole('cell', { name: '已配發/已使用', exact: true }).filter({ visible: true }).count();
  if (before.已使用 + before.未使用 <= 30) expect(狀態們, '詳細內容的已配發/已使用列數跟網段數字不一致').toBe(before.已使用);

  // 2. 功能列：單筆清除 a
  const 功能表 = page.locator('table').filter({ visible: true }).filter({ has: page.getByRole('columnheader', { name: '功能', exact: true }) }).last();
  const 按鈕 = 功能表.locator('tbody tr').nth(await 第幾列(page, a)).locator('td').last().locator('button');
  await expect(按鈕, '已使用的 IP「功能」欄應該有清除按鈕').toHaveCount(1);
  await 按鈕.click();
  let sent = 清除送出(page);
  await page.locator('.el-message-box').filter({ visible: true }).getByRole('button', { name: /確認|確定/ }).click();
  expect((await sent).status(), '單筆清除失敗').toBeLessThan(300);
  await expect.poll(async () => (await api.ip(a)).used, { timeout: 30_000, message: `${a} 清除後要變未使用` }).toBe(false);

  // 3. 左側勾選 b、c → 批量清除
  // 〔實測 11-20〕單筆清除後 IP 表不會自己更新、勾選也會被清掉：先回上層再點進來，勾完確認真的勾到（is-checked）
  await 網段數字(page, net!).then((x) => x.列.locator('button').last().click());
  await expect(page.getByRole('textbox', { name: '上層 Network Class' }).filter({ visible: true }).first()).toHaveValue(net!, { timeout: 30_000 });
  for (const ip of [b, c]) {
    await 第幾列(page, ip);
    const cb = page.locator('tr').filter({ visible: true }).filter({ has: page.getByRole('cell', { name: ip, exact: true }) }).locator('.el-checkbox').first();
    await cb.click();
    await expect(cb, `${ip} 沒勾到`).toHaveClass(/is-checked/);
  }
  const 批量 = page.getByRole('button', { name: /清除/ }).filter({ visible: true }).filter({ hasNotText: /^$/ });
  test.info().annotations.push({ type: '勾選後出現的清除按鈕', description: (await 批量.allInnerTexts()).join('、') });
  // 〔實測 11-20〕點進網段會自動快速掃描，右上「掃描中」跟「清除已選使用」疊在同一個位置，掃描中點下去沒反應：等掃描結束
  await expect(page.getByText('掃描中').filter({ visible: true }), '網段快速掃描 2 分鐘沒結束').toHaveCount(0, { timeout: 120_000 });
  sent = 清除送出(page);
  await 批量.first().click();
  const box = page.locator('.el-message-box, .el-dialog, div.panel').filter({ visible: true }).last().getByRole('button', { name: /確認|確定/ });
  if (await box.first().isVisible({ timeout: 5_000 }).catch(() => false)) await box.first().click();
  const r = await sent;
  expect(r.status(), '批量清除失敗').toBeLessThan(300);
  test.info().annotations.push({ type: '批量清除送出', description: r.request().postData() ?? '' });
  for (const ip of [b, c]) await expect.poll(async () => (await api.ip(ip)).used, { timeout: 30_000, message: `${ip} 批量清除後要變未使用` }).toBe(false);

  // 4. 回網段列表：已配發/已使用 -3、已配發/未使用 +3
  await expect.poll(async () => { const x = await 網段數字(page, net!); return [x.已使用, x.未使用]; }, { timeout: 60_000, intervals: [5000] })
    .toEqual([before.已使用 - 3, before.未使用 + 3]);
});
