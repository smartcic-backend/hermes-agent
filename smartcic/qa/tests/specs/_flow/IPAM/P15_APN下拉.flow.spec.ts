// 流程：PGW／APN → 新增配發下拉｜代號：P15｜頁面：IPAM行動網路配發、IPAM行網PGW管理｜模組：IPAM行動網路管理
// P15 PGW／APN → 新增配發下拉 — IPAM行動網路管理 › PGW管理 → 行動網路配發（畫面版）。API 版 _api/IPAM/05_行網設定與編輯.api.spec.ts（P15）。
// 規格：系統知識/業務流程/IPAM.md P15（PGW管理 點 SRMGA02 → 新增 APN（配發方式＝直接配發）→ 新增配發 › 直接配發 › PGW SRMGA02 的 APN 下拉選得到；清理刪掉）。
// 〔實測 11-24 probe〕PGW管理左邊點 SRMGA02 → 「新增」→ 面板「新增 PGW」（PGW 已帶 SRMGA02）：APN 下拉（syscode APN）、配發方式下拉 → 儲存
//   （POST /ipamapi/ipam/common-configs/）。APN 挑 SRMGA02 底下還沒用過的（同一台 PGW 下 APN 不可重複）。清理用 API DELETE common-configs/<id>/。
import { test, expect, type Page } from '@playwright/test';
import { Ipam, IP, rows } from '../../_api/IPAM/_lib';
import { 下拉選, 讀下拉, 開行網配發頁, 開新增配發, 欄位下拉, 配發表單 } from '../../../../pom/lib/行網配發';

const 已有APN = async (api: Ipam) => rows((await api.get(`${IP}common-configs/?pgw_name=SRMGA02`)).json);

test('P15 PGW管理 SRMGA02 新增 APN（直接配發）→ 新增配發 直接配發 PGW SRMGA02 的 APN 下拉選得到', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Ipam.as(page);
  const 原有 = (await 已有APN(api)).map((x) => x.apn_name);
  let apn = '';
  try {
    const done = page.waitForResponse((r) => r.url().includes('/common-configs/?pgw_name='), { timeout: 60_000 });
    await page.goto('about:blank');
    await page.goto('/ipamMobile/#/pgw');
    await done;
    await page.locator('.mainContent').getByText('SRMGA02', { exact: true }).first().click();
    await page.locator('.mainContent button:visible').filter({ hasText: /^\s*新增\s*$/ }).last().click();
    await expect(配發表單(page), '應打開新增 PGW 面板').toContainText('新增 PGW');
    await expect(配發表單(page), 'PGW 應帶入 SRMGA02').toContainText('SRMGA02');
    const 選項 = await 讀下拉(page, 欄位下拉(page, 'APN'));
    apn = 選項.find((v) => !原有.includes(v)) ?? '';
    expect(apn, `APN 下拉要有 SRMGA02 還沒用過的值（已有：${原有.join(',')}）`).toBeTruthy();
    await 下拉選(page, 欄位下拉(page, 'APN'), apn);
    await 下拉選(page, 欄位下拉(page, '配發方式'), '直接配發');
    const 送出 = page.waitForResponse((r) => r.url().includes('/common-configs/') && r.request().method() === 'POST', { timeout: 30_000 });
    await 配發表單(page).getByRole('button', { name: /^儲存$/ }).click();
    expect((await 送出).status(), '新增 APN API 應回 201').toBe(201);

    await 開行網配發頁(page);
    await 開新增配發(page, '直接配發', { 網段群組: 'MQN_IP-table', NE區域: 'MQN', PGW: 'SRMGA02' });
    expect(await 讀下拉(page, 欄位下拉(page, 'APN')), `APN 下拉應選得到剛建的 ${apn}`).toContain(apn);
  } finally {
    for (const x of (await 已有APN(api)).filter((x) => apn && x.apn_name === apn)) await api.call('DELETE', `${IP}common-configs/${x.id}/`);
  }
});
