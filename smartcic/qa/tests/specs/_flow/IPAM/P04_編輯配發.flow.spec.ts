// 流程：編輯固網配發 → 變更歷程｜代號：P04｜頁面：IPAM固網變更歷程｜模組：IPAM固網管理
// IPAM固網管理 › 固定網路配發 → 變更歷程：P04 編輯固網配發（畫面版）。API 版 _api/IPAM/05_固網編輯配發.api.spec.ts。
// 規格：系統知識/業務流程/IPAM.md P04（檢查：列表顯示新值；變更歷程多一筆修改紀錄）。
// 〔實測 11-20 probe〕列上按鈕只有圖示：編輯＝.el-icon-edit → 面板「編輯固定網路網段配發」→ 改「配發對象」→ 確定（PATCH …/<id>/）。
//   變更歷程 › 網段配發 頁籤新的在最上面，操作類型「編輯配發」、詳細描述「更新配發 <網段>，變更欄位：Allocation Target Name」。
// 前置（不是這條要測的）：API 建一筆 /28 配發（P02 的那種），測完 finally 釋回。
import { test, expect, type Page } from '@playwright/test';
import { Ipam } from '../../_api/IPAM/_lib';

const ROOT = '203.0.113.0/24';
const 列 = (p: Page) => p.locator('.mainContent .el-table__body tr.el-table__row');
const 面板 = (p: Page) => p.locator('div.panel:visible, .el-dialog:visible').last();

async function 開(p: Page, path: string, api: string) {
  const done = p.waitForResponse((r) => r.url().includes(api) && r.request().method() === 'GET', { timeout: 60000 });
  await p.goto('about:blank');
  await p.goto(path);
  await done;
  await p.locator('.mainContent .el-table__body-wrapper').first().waitFor();
}

test('P04 編輯固網配發：改配發對象 → 列表顯示新值、變更歷程多一筆「編輯配發」', async ({ page }) => {
  test.setTimeout(300000);
  const api = await Ipam.as(page);
  await api.releaseMine('QA-FLOW-P04');
  const pool = await api.pool('203.0.113.0', 24);
  expect(pool, `種子 Pool ${ROOT} 要存在（不在就跑 seed_ipam.mjs）`).toBeTruthy();
  const seg = (await api.available(ROOT, 28)).at(-1)!;
  const name = `QA-FLOW-P04-${Date.now().toString().slice(-6)}`;
  const { res } = await api.allocate(pool.id, seg, name);
  expect(res.status, res.text).toBe(201);
  try {
    await 開(page, '/ipamFixed/#/allocate', '/public-ip-customer-allocations/');
    const 那列 = 列(page).filter({ hasText: seg }).first();
    await expect(那列).toContainText(name);
    await 那列.hover();
    await 那列.locator('.el-icon-edit').click();
    await expect(面板(page), '應開編輯面板').toContainText('編輯固定網路網段配發');
    const 新對象 = `${name}-改`;
    await 面板(page).locator('.el-form-item').filter({ hasText: '配發對象' }).locator('input').first().fill(新對象);
    const 送出 = page.waitForResponse((r) => r.url().includes('/public-ip-customer-allocations/') && r.request().method() === 'PATCH', { timeout: 15000 });
    await 面板(page).getByRole('button', { name: /^(確定|確認)$/ }).last().click();
    expect((await 送出).status(), '編輯 API 應回 200').toBe(200);

    await 開(page, '/ipamFixed/#/allocate', '/public-ip-customer-allocations/');
    await expect(列(page).filter({ hasText: seg }).first(), '列表應顯示新的配發對象').toContainText(新對象);

    await 開(page, '/ipamFixed/#/fixedHistory', '/lifecycle-history/');
    const 歷程 = 列(page).filter({ hasText: seg }).filter({ hasText: '編輯配發' }).first();
    await expect(歷程, `變更歷程應多一筆 ${seg} 的「編輯配發」`).toBeVisible();
    await expect(歷程).toContainText('Allocation Target Name');
  } finally {
    await api.releaseSeg(seg);
  }
});
