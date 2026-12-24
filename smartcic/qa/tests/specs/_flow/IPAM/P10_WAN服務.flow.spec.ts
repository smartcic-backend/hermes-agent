// 流程：WAN 服務｜代號：P10｜頁面：IPAM固網LoopbackWAN服務｜模組：IPAM固網管理
// IPAM固網管理 › Loopback&WAN服務 › WAN 服務：P10 新增 WAN 服務（畫面版）。API 版 _api/IPAM/06_固網WAN與設定.api.spec.ts。
// 規格：系統知識/業務流程/IPAM.md P10（檢查同 P09：列表出現、來源網段可配 % 下降；刪除後回原值）。種子來源 203.0.113.48/28（子類別 WAN）。
// 〔實測 11-24 probe〕頁籤「WAN 服務」→「新增配發」直接開「新增 WAN 服務」面板；網段來源下拉顯示「203.0.113.48/28可配 75%」；
//   Wan Prefix 預設 30、甲乙端 Prefix 預設 32 → 列出候選 /30（文字卡片）→ 點一張 → 甲端 IP 自動帶入；
//   乙端 IP 是下拉，選項來自 GET fixed-network-wans/endpoint-options/ —— 11-24 這支回 404，下拉「無資料」、必填擋住送不出去（系統問題，已回報）。
//   列上移除＝最後一顆按鈕 → 確認框（後端 POST …/<id>/cancel/）。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判。
import { test, expect, type Page } from '@playwright/test';
import { Ipam } from '../../_api/IPAM/_lib';
import { 沒這頁就略過 } from '../../../../pom/lib/有這頁';

const SRC = '203.0.113.48/28';
const 表單 = (p: Page) => p.locator('div.panel:visible, .el-dialog:visible').last();
const 欄 = (p: Page, l: string) => 表單(p).locator('.el-form-item').filter({ has: p.locator('.el-form-item__label', { hasText: l }) }).first();
const 列 = (p: Page) => p.locator('.mainContent .el-table__body tr.el-table__row');

async function 開WAN頁(p: Page) {
  const done = p.waitForResponse((r) => r.url().includes('/fixed-network-wans/') && r.request().method() === 'GET', { timeout: 60000 });
  await p.goto('about:blank');
  await p.goto('/ipamFixed/#/serviceFixed');
  await p.getByText(/WAN/).filter({ hasNotText: /Loopback/ }).first().click(); // 頁籤「WAN 服務」不在 .mainContent 裡
  await done;
  await p.locator('.mainContent .el-table__body-wrapper').first().waitFor();
}
async function 開新增讀可配(p: Page): Promise<number> {
  await p.locator('.mainContent button:visible').filter({ hasText: /新增配發/ }).first().click();
  await expect(表單(p)).toContainText('新增 WAN 服務');
  await 欄(p, '網段來源').locator('.el-select').first().click();
  const t = (await p.locator('.el-select-dropdown__item:visible').filter({ hasText: SRC }).first().innerText()).replace(/\s+/g, ' ');
  return Number(t.match(/可配\s*([\d.]+)%/)?.[1]);
}

test('P10 WAN 服務 新增 → 列表出現、來源可配 % 下降 → 移除後回原值', async ({ page }) => {
  test.setTimeout(300000);
  page.setDefaultTimeout(30000);
  await 沒這頁就略過(page, '/ipamFixed/#/serviceFixed', 'Loopback&WAN服務');
  const api = await Ipam.as(page);
  const memo = `QA-FLOW-P10-${Date.now().toString().slice(-6)}`;
  let 新id: number | undefined;
  try {
    await 開WAN頁(page);
    const 前 = await 開新增讀可配(page);
    expect(前, `網段來源下拉應顯示 ${SRC} 的可配 %`).toBeGreaterThan(0);
    const 候選 = page.waitForResponse((r) => r.url().includes('available-candidate'), { timeout: 30000 });
    await page.locator('.el-select-dropdown__item:visible').filter({ hasText: SRC }).first().click();
    await 候選;
    await 表單(page).getByText(/^\s*203\.0\.113\.\d+\/30\s*$/).first().click();
    await 欄(page, 'NE 區域').locator('.el-select').first().click();
    const 中和 = page.locator('.el-select-dropdown__item:visible').filter({ hasText: '中和' }).first();
    await 中和.click();
    await 中和.waitFor({ state: 'hidden' }); // 等 NE 區域下拉收起，免得點到它的選項
    await 欄(page, '乙端 IP').locator('.el-select').first().click();
    const 乙端選項 = page.locator('.el-select-dropdown__item:visible').filter({ hasText: /\d+\.\d+\.\d+\.\d+/ });
    await expect(乙端選項.first(),
      '乙端 IP 下拉應有可選的 IP（11-24：前端打 fixed-network-wans/endpoint-options/ 回 404，下拉「無資料」，畫面無法新增 WAN）').toBeVisible();
    await 乙端選項.first().click();
    await 欄(page, '用途').locator('input, textarea').first().fill(memo);
    const 送出 = page.waitForResponse((r) => r.url().includes('/fixed-network-wans/') && r.request().method() === 'POST', { timeout: 15000 });
    await 表單(page).getByRole('button', { name: /^(確定|確認)$/ }).last().click();
    const r = await 送出;
    expect(r.status(), `新增 WAN API：${(await r.text()).slice(0, 200)}`).toBe(201);
    新id = (await r.json()).id;

    await 開WAN頁(page);
    const 那列 = 列(page).filter({ hasText: memo }).first();
    await expect(那列, 'WAN 列表應出現剛新增的那筆').toContainText('已配發');
    const 後 = await 開新增讀可配(page);
    expect(後, `新增 WAN 後 ${SRC} 可配 % 應下降`).toBeLessThan(前);
    await page.keyboard.press('Escape');

    await 開WAN頁(page);
    await 列(page).filter({ hasText: memo }).first().hover();
    await 列(page).filter({ hasText: memo }).first().locator('button').last().click();
    const 取消 = page.waitForResponse((r) => r.url().includes('/cancel/'), { timeout: 15000 });
    await page.locator('.el-message-box:visible').getByRole('button', { name: /確定|確認/ }).last().click();
    expect((await 取消).status()).toBeLessThan(300);
    新id = undefined;
    await 開WAN頁(page);
    await expect(列(page).filter({ hasText: memo }), '移除後列表不再有').toHaveCount(0);
    expect(await 開新增讀可配(page), '移除後可配 % 回原值').toBe(前);
  } finally {
    if (新id) await api.post(`/ipamapi/ipam/fixed-network-wans/${新id}/cancel/`, {});
  }
});
