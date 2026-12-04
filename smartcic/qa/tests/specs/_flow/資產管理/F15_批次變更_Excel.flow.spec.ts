// 流程：IP資產批次變更、IP資產明細編輯(Excel)｜代號：F15｜頁面：IP資產批次變更、IP資產明細編輯(Excel)
// F15 資產管理 › IP資產批次變更、IP資產明細編輯(Excel)（畫面版）。API 版在 _api/資產管理/05_共用.api.spec.ts「批次變更」。
// 規格：系統知識/業務流程/資產管理.md F15。批次變更頁每顆各打 PATCH apply-detail/<id>/；Excel 頁打 POST apply-details/bulk-update/。
// 畫面（11-05 唯讀 probe）：批次變更不是 el-table，是 div 排的格子（div.tr：p.ip ＋ 新值框 .selectBox.origin input ＋ 唯讀格）；
//   沒有逐列勾選，直接在要改的那列填新值；改了之後上方才出現「儲存變更」。
//   用唯一 Hostname 篩出自己的 3 顆（allocate 第 4 個參數）：改 2 顆、1 顆當對照。
// Excel 頁：vue-excel-editor，格子 td.td-cell[cell-rc="<列>-applydetail__Hostname"]（ip、申請者、一級／二級維運是 readonly）；
//   點格子直接打字（會蓋掉原值）→ Enter → 上方出現「儲存送出」。Hostname 篩選是完整比對，改用 IP 篩（包含比對，挑三位數末碼）。
import { test, expect, type Page, type Response } from '@playwright/test';
import { Api, ADMIN, mark } from '../../_api/資產管理/_lib';
import { IP資產批次變更頁 } from '../../../../pom/pages/IP資產批次變更頁';
import { IP資產明細編輯_Excel_頁 } from '../../../../pom/pages/IP資產明細編輯(Excel)頁';

const 存檔回應 = (page: Page) => page.waitForResponse((r) => r.url().includes('apply-details/bulk-update/') && r.request().method() === 'POST', { timeout: 60_000 });
const 格子列 = (page: Page, ip: string) => page.locator('div.tr').filter({ visible: true }).filter({ has: page.locator('p.ip', { hasText: new RegExp(`^\\s*${ip.replace(/\./g, '\\.')}\\s*$`) }) }).first();

test('F15-1 IP資產批次變更：2 顆填新 Hostname → 儲存變更，改到的變了、對照那顆不變', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const ips = await api.freeIps(3);
  const host = mark('F15').replace(/[^A-Za-z0-9-]/g, '') + '-';
  expect((await api.allocate(ips, ADMIN, mark('F15指派'), host)).status).toBe(201);
  const [a, b, 對照] = ips;
  const 新 = (ip: string) => `${host}NEW${ip.split('.')[3]}`;
  try {
    const p = new IP資產批次變更頁(page);
    await p.開啟();
    await p.篩選文字('Hostname', host);
    for (const ip of ips) await expect(格子列(page, ip), `批次變更 篩不到 ${ip}`).toBeVisible({ timeout: 30_000 });

    for (const ip of [a, b]) {
      const box = 格子列(page, ip).locator('.selectBox.origin input');
      await box.fill(新(ip));
      await box.press('Tab');
    }
    // 批次變更頁存檔是改了的每顆各打一次 PATCH apply-detail/<id>/（11-05 trace 實測），不是 bulk-update
    const 回應: Response[] = [];
    page.on('response', (r) => { if (/apply-detail\/\d+\/$/.test(r.url()) && r.request().method() === 'PATCH') 回應.push(r); });
    await page.getByRole('button', { name: '儲存變更' }).filter({ visible: true }).click();
    // 有的版本會跳確認框
    const 確認 = page.locator('.el-message-box').filter({ visible: true }).getByRole('button', { name: /確認|確定/ });
    if (await 確認.isVisible({ timeout: 3_000 }).catch(() => false)) await 確認.click();
    await expect.poll(() => 回應.length, { timeout: 60_000, message: '儲存變更要送出改了的 2 顆' }).toBeGreaterThanOrEqual(2);
    for (const res of 回應) expect(res.status(), `儲存變更失敗：${(await res.text()).slice(0, 200)}`).toBeLessThan(300);
    expect.soft(回應.length, '只送改了的 2 顆').toBe(2);

    await expect.poll(async () => (await api.ip(a)).hostname, { timeout: 30_000, message: `${a} Hostname 要變新值` }).toBe(新(a));
    expect.soft((await api.ip(b)).hostname, `${b} Hostname 要變新值`).toBe(新(b));
    expect.soft((await api.ip(對照)).hostname, `對照 ${對照} 不該變`).toBe(host + 對照.split('.')[3]);
  } finally {
    await api.easyRevoke(ips).catch(() => {});
  }
});

test('F15-2 IP資產明細編輯(Excel)：改 Hostname 格子 → 儲存送出，改到的變了、對照那顆不變', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const [ip, 對照] = await api.freeIps(2);
  const host = mark('F15X').replace(/[^A-Za-z0-9-]/g, '') + '-';
  expect((await api.allocate([ip, 對照], ADMIN, mark('F15X指派'), host)).status).toBe(201);
  const 新值 = `${host}NEW${ip.split('.')[3]}`;
  try {
    const p = new IP資產明細編輯_Excel_頁(page);
    await p.開啟();
    await p.篩選文字('IP', ip);
    const 格 = page.locator('td.td-cell[cell-rc$="-applydetail__Hostname"]').filter({ visible: true });
    await expect(page.locator('td.td-cell[cell-rc$="-ip"]').filter({ visible: true }).filter({ hasText: ip }), `Excel 頁篩不到 ${ip}`).toHaveCount(1, { timeout: 30_000 });
    await expect(格).toHaveCount(1);
    await expect(格).toHaveText(host + ip.split('.')[3]);
    await 格.click();
    await page.keyboard.type(新值);
    await page.keyboard.press('Enter');
    await expect(格).toHaveText(新值);

    const sent = 存檔回應(page);
    await page.getByRole('button', { name: '儲存送出' }).filter({ visible: true }).click();
    const 確認 = page.locator('.el-message-box').filter({ visible: true }).getByRole('button', { name: /確認|確定/ });
    if (await 確認.isVisible({ timeout: 3_000 }).catch(() => false)) await 確認.click();
    const res = await sent;
    expect(res.status(), `儲存送出失敗：${(await res.text()).slice(0, 200)}`).toBeLessThan(300);

    await expect.poll(async () => (await api.ip(ip)).hostname, { timeout: 30_000, message: `${ip} Hostname 要變新值` }).toBe(新值);
    expect.soft((await api.ip(對照)).hostname, `對照 ${對照} 不該變`).toBe(host + 對照.split('.')[3]);
  } finally {
    await api.easyRevoke([ip, 對照]).catch(() => {});
  }
});
