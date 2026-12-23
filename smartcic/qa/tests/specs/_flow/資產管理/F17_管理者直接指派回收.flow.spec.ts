// 流程：管理者直接指派、回收（含批量）｜代號：F17｜頁面：個人IP配發狀態查詢、IP資產指派/回收
// F17 資產管理 › IP資產指派/回收：管理者直接批量指派、回收（畫面版）。API 版在 _api/資產管理/01_配發.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F17。前置、清理用 API；指派、回收用畫面點。
// 〔實測 11-05〕頁面預設帶「配發狀態：已配發」標籤，未配發的 IP 被藏起來，要先移除；IP 篩選是包含比對，
// 所以挑 3 顆同一個兩位數前綴的未配發 IP（例 192.0.2.11x）一起篩出來。勾選後的按鈕叫「批量指派」，視窗有「指派原因」
// （同 _缺陷重現/資產管理_IP資產指派_後端400.spec.ts 的實測步驟）。
import { test, expect, type Page } from '@playwright/test';
import { Api, ADMIN, SEED_NET, mark } from '../../_api/資產管理/_lib';
import { 名稱 } from '../../../../pom/lib/同名';
import { IP資產指派_回收頁 } from '../../../../pom/pages/IP資產指派_回收頁';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const 列 = (page: Page, ip: string) =>
  page.locator('.el-table__body tr').filter({ visible: true }).filter({ has: page.locator('td', { hasText: new RegExp(`^\\s*${esc(ip)}\\s*$`) }) }).first();

test('F17 管理者直接指派、回收：畫面批量指派 3 顆 → 已配發、一級維運＝指派的人 → 單筆回收＋回收已選 → 未配發', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const free = await api.freeIps(80);
  // 兩位數前綴（例 192.0.2.11 只配到 .11、.110～.119，最多 11 顆，一頁 30 筆放得下）；一位數會配到上百顆、翻頁才看得到（〔實測 11-05〕）
  let prefix = '';
  for (let d = 10; d <= 25 && !prefix; d++) if (free.filter((x) => x.startsWith(`${SEED_NET}.${d}`)).length >= 3) prefix = `${SEED_NET}.${d}`;
  expect(prefix, '種子網段找不到 3 顆同前綴的未配發 IP').not.toBe('');
  const ips = free.filter((x) => x.startsWith(prefix)).slice(0, 3);
  test.info().annotations.push({ type: 'IP', description: ips.join('、') });
  try {
    const p = new IP資產指派_回收頁(page);
    await p.開啟();
    await p.移除篩選標籤('配發狀態');
    await p.篩選文字('請輸入 IP', prefix);

    // 1. 勾 3 顆 → 批量指派 → 一級維運 admin、指派原因 → 送出
    for (const ip of ips) await 列(page, ip).locator('.el-checkbox').first().click();
    await page.getByRole('button', { name: /批量指派/ }).first().click();
    const dlg = page.getByRole('dialog').filter({ hasText: '指派原因' });
    await dlg.locator('.el-form-item', { hasText: 名稱('一級維運') }).locator('.el-select').click();
    await page.locator('.el-select-dropdown:visible .el-select-dropdown__item', { hasText: new RegExp(`^${esc(ADMIN)}`) }).first().click();
    await dlg.locator('.el-form-item', { hasText: '指派原因' }).locator('input, textarea').first().fill(mark('F17畫面指派'));
    const assigned = page.waitForResponse((r) => r.url().includes('/allocate/easy-allocate/') && r.request().method() === 'POST', { timeout: 60_000 });
    await dlg.getByRole('button', { name: /確定|送出|儲存/ }).click();
    const res = await assigned;
    expect(res.status(), `批量指派失敗：${(await res.text()).slice(0, 200)}`).toBeLessThan(300);

    for (const ip of ips) {
      const row = await api.waitAllotted(ip, true, 90_000);
      expect.soft(row.firstipuserlink__username__username, `${ip} 一級維運＝指派的人`).toBe(ADMIN);
      expect.soft(row.ip_apply_code, `${ip} 指派後系統要自動產生一張申請單`).toBeTruthy();
    }

    // 2. 第 1 顆：列上「回收」；另外 2 顆：勾選 →「回收已選」
    await p.開啟();
    await p.篩選文字('請輸入 IP', prefix);
    await p.列操作(ips[0], '回收');
    await p.填視窗('提醒｜回收', { 回收原因: mark('F17畫面回收') });
    const r1 = page.waitForResponse((r) => r.url().includes('revoke/easy-revoke/') && r.request().method() === 'POST', { timeout: 60_000 });
    await p.按視窗按鈕('提醒｜回收', '確認');
    expect((await r1).status(), '單筆回收失敗').toBeLessThan(300);
    await api.waitAllotted(ips[0], false, 90_000);

    await p.開啟();
    await p.篩選文字('請輸入 IP', prefix);
    for (const ip of ips.slice(1)) await 列(page, ip).locator('.el-checkbox').first().click();
    await page.getByRole('button', { name: /回收已選/ }).first().click();
    await p.填視窗('提醒｜回收已選', { 回收原因: mark('F17畫面回收已選') });
    const r2 = page.waitForResponse((r) => r.url().includes('revoke/easy-revoke/') && r.request().method() === 'POST', { timeout: 60_000 });
    await p.按視窗按鈕('提醒｜回收已選', '確認');
    expect((await r2).status(), '回收已選失敗').toBeLessThan(300);
    for (const ip of ips.slice(1)) {
      const row = await api.waitAllotted(ip, false, 90_000);
      expect.soft(row.firstipuserlink__username__username ?? null, `${ip} 回收後一級維運應清空`).toBeNull();
    }
  } finally {
    await api.easyRevoke(ips).catch(() => {});
  }
});
