// 流程：行網配發 編輯 → 變更歷程｜代號：P20｜頁面：IPAM行網變更歷程｜模組：IPAM行動網路管理
// P20 行網配發 編輯 → 變更歷程 — IPAM行動網路管理 › 行動網路配發 → 變更歷程（畫面版）。API 版 _api/IPAM/05_行網設定與編輯.api.spec.ts（P20）。
// 規格：系統知識/業務流程/IPAM.md P20（改備註 → 列表顯示新備註；行網 變更歷程多一筆）。
// 〔實測 11-24 probe〕列上編輯＝.el-icon-edit → 面板「編輯行動網路網段配發」，只有備註（placeholder「備註說明」）能改 → 確認（PATCH mappings/<id>/ {description}）。
//   變更歷程 › 網段配發 頁籤新的在最上面，操作類型「編輯配發」、詳細描述「更新配發（直接配發）<網段>…」。
// 前置（不是這條要測的）：API 建一筆直接配發 198.51.100.228/30（TWNIC 種子 198.51.100.0/24 裡、其他測試沒用到），finally 刪掉。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP，屬誤判（見 業務規則/IPAM.md）。
import { test, expect, type Page } from '@playwright/test';
import { Ipam, IP } from '../../_api/IPAM/_lib';
import { 開行網配發頁, 配發列, 配發表單 } from '../../../../pom/lib/行網配發';

const SEG = '198.51.100.228/30';
const 列 = (p: Page) => p.locator('.mainContent .el-table__body tr.el-table__row');
const 刪 = async (api: Ipam) => { for (const x of await api.mappings(SEG)) await api.call('DELETE', `${IP}mappings/${x.id}/`); };

test('P20 行網配發 編輯備註：列表顯示新備註、行網變更歷程多一筆「編輯配發」', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Ipam.as(page);
  await 刪(api);
  const 舊 = `QA-FLOW-P20-${Date.now().toString().slice(-6)}`;
  const r = await api.newMapping('direct', 'SRMGA02', 'Internet', [SEG], [], 舊);
  expect(r.status, r.text).toBeLessThan(300);
  try {
    await 開行網配發頁(page);
    const 那列 = 配發列(page, SEG);
    await expect(那列).toBeVisible();
    await 那列.hover();
    await 那列.locator('.el-icon-edit').first().click({ force: true });
    await expect(配發表單(page), '應開編輯面板').toContainText('編輯行動網路網段配發');
    const 新 = `${舊}-改`;
    await 配發表單(page).locator('input[placeholder="備註說明"]').fill(新);
    const 送出 = page.waitForResponse((x) => /\/ipamapi\/ipam\/mappings\/\d+\/$/.test(x.url()) && x.request().method() === 'PATCH', { timeout: 30_000 });
    await 配發表單(page).getByRole('button', { name: /^(確認|確定)$/ }).last().click();
    expect((await 送出).status(), '編輯 API 應回 200').toBe(200);

    await 開行網配發頁(page);
    // 備註不在收合的列上，展開列（.el-table__expand-icon）才看得到
    await 配發列(page, SEG).locator('.el-table__expand-icon').first().click();
    await expect(page.locator('.mainContent .el-table__expanded-cell:visible').filter({ hasText: 新 }).first(), '列表（展開）應顯示新備註').toBeVisible();

    const done = page.waitForResponse((x) => x.url().includes('/lifecycle-history/') && x.request().method() === 'GET', { timeout: 60_000 });
    await page.goto('about:blank');
    await page.goto('/ipamMobile/#/mobileHistory');
    await done;
    await expect(列(page).filter({ hasText: SEG }).filter({ hasText: '編輯配發' }).first(), `變更歷程應多一筆 ${SEG} 的「編輯配發」`).toBeVisible();
  } finally {
    await 刪(api);
  }
});
