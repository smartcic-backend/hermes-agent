// 流程：固網配發（業務類型＝行動網路）→ 行網 Public Pool → 直接配發｜代號：P12｜頁面：IPAM固定網路配發、IPAM行動網路配發、IPAM行網IP Pool管理｜模組：IPAM固網管理、IPAM行動網路管理
// P12 固網配發（業務類型＝行動網路）→ 行網 Public Pool → 直接配發（畫面版）。
// API 版：_api/IPAM/03_跨固網行網.api.spec.ts。規格：系統知識/業務流程/IPAM.md P12。
// 預期結果來源：
//   1. 固定網路配發 新增一段 /28，業務類型＝行動網路
//   2. 行網 IP Pool管理 › Public Pool：出現這段、來源標「固網配發」
//   3. 行動網路配發 › 直接配發，Pool 選它，配一個 /30
//   4. 檢查：步驟 2 出現；步驟 3 後 Public Pool 已用 IP 增加。
//   5. 清理：行網釋回 → 固網釋回。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP，屬誤判（見 業務規則/IPAM.md）。
import { test, expect, type Page, type Locator } from '@playwright/test';
import { Ipam, IP } from '../../_api/IPAM/_lib';
import { IPAM行網IPPool頁 } from '../../../../pom/pages/IPAM卡片頁';
import { 開行網配發頁, 開新增配發 as 開行網新增配發, 選網段, 送出配發 as 送出行網配發, 配發列 as 行網配發列 } from '../../../../pom/lib/行網配發';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const 表單 = (p: Page): Locator => p.locator('div.panel:visible, .el-dialog:visible, .el-drawer:visible').last();
const 欄位 = (p: Page, label: string): Locator =>
  表單(p).locator('.el-form-item:visible').filter({ has: p.locator('.el-form-item__label', { hasText: new RegExp('^[\\s*]*' + esc(label) + '[\\s：:]*$') }) }).first();

async function 填(p: Page, label: string, v: string) {
  await 欄位(p, label).locator('input, textarea').first().fill(v);
}
async function 選(p: Page, label: string, v: string) {
  await 欄位(p, label).locator('.el-select, .el-cascader').first().click();
  const 選項 = p.locator('.el-select-dropdown__item:visible, .el-cascader-node:visible').filter({ hasText: new RegExp('^\\s*' + esc(v) + '\\s*$') }).first();
  await 選項.click();
  await 選項.waitFor({ state: 'hidden' });
}
async function 單選(p: Page, label: string, v: string) {
  await 欄位(p, label).locator('label.el-radio, label.el-radio-button').filter({ hasText: v }).first().click();
}
async function 開固網配發頁(p: Page) {
  const done = p.waitForResponse((r) => r.url().includes('/ipamapi/ipam/public-ip-customer-allocations/') && r.request().method() === 'GET', { timeout: 60000 });
  await p.goto('about:blank');
  await p.goto('/ipamFixed/#/allocate');
  await done;
  await p.locator('.mainContent .el-table__body-wrapper').first().waitFor();
}
async function 開固網新增配發(p: Page) {
  await p.locator('.mainContent button:visible').filter({ hasText: /新增配發/ }).first().click();
  await 欄位(p, 'CIDR /').waitFor();
}
async function 遞進式推薦(p: Page) {
  const 清單 = p.waitForResponse((r) => r.url().includes('available-subnets') && r.request().method() === 'GET', { timeout: 30000 });
  await 表單(p).getByText('遞進式推薦').first().click();
  await 清單;
  await 表單(p).locator('.el-checkbox').first().waitFor();
}
async function 取消全部勾選(p: Page) {
  const 已勾 = 表單(p).locator('.el-checkbox.is-checked');
  for (let n = await 已勾.count(); n > 0; n--) {
    await 已勾.first().click();
    await expect(已勾).toHaveCount(n - 1);
  }
}
const 固網配發列 = (p: Page) => p.locator('.mainContent .el-table__body tr.el-table__row');

async function 行網畫面釋回(page: Page, seg: string, 原因: string) {
  await 開行網配發頁(page);
  const 列 = 行網配發列(page, seg);
  await 列.hover();
  await 列.locator('.icon-recycle').first().click({ force: true });
  const 確認框 = page.locator('.el-message-box:visible, .el-dialog:visible').last();
  await expect(確認框.getByText('釋回確認'), '應跳出釋回確認框').toBeVisible();
  await 確認框.locator('input, textarea').first().fill(原因).catch(() => {});
  await 確認框.getByRole('button', { name: /^(確認|確定)$/ }).last().click();
  await expect(確認框, '按確認後釋回確認框應關閉').toBeHidden();
}

async function 固網畫面釋回(page: Page, seg: string, 原因: string) {
  await 開固網配發頁(page);
  const 列 = 固網配發列(page).filter({ hasText: seg }).first();
  await 列.locator('.icon-recycle').first().click();
  const 確認框 = page.locator('.el-message-box:visible, .el-dialog:visible').last();
  await expect(確認框.getByText('釋回確認'), '應跳出釋回確認框').toBeVisible();
  await 確認框.locator('input, textarea').first().fill(原因).catch(() => {});
  await 確認框.getByRole('button', { name: /^(確認|確定)$/ }).last().click();
  await expect(page.locator('.el-message:visible').first(), '應顯示釋回成功').toContainText('釋回成功');
  await expect(固網配發列(page).filter({ hasText: seg }), `釋回後 ${seg} 應從配發列表消失`).toHaveCount(0);
}

test.beforeEach(() => { test.setTimeout(420_000); });

test('P12 固網配發（業務類型＝行動網路）→ 行網 Public Pool 出現 → 直接配發 /30，已用增加 → 釋回', async ({ page }) => {
  const ROOT = '203.0.113.0';
  const api = await Ipam.as(page);
  // 清理殘留
  for (const x of await api.mappings('QA-FLOW-P12')) await api.call('DELETE', `${IP}mappings/${x.id}/`);
  await api.releaseMine('QA-FLOW-P12');

  const pool = await api.pool(ROOT, 24);
  expect(pool, `種子固網 Pool ${ROOT}/24 要存在（不在就跑 seed_ipam.mjs）`).toBeTruthy();
  const seg = (await api.available(`${ROOT}/24`, 28))[0];
  expect(seg, `${ROOT}/24 要還有可配的 /28`).toBeTruthy();
  const [net] = seg.split('/');
  const sub30 = `${net}/30`;
  const memo = `QA-FLOW-P12-${Date.now().toString().slice(-6)}`;

  try {
    // 1. 固定網路配發 新增一段 /28，業務類型＝行動網路
    await 開固網配發頁(page);
    await 開固網新增配發(page);
    await 填(page, 'CIDR /', '28');
    await 填(page, '數量', '1');
    await 遞進式推薦(page);

    const 候選 = 表單(page).getByText(seg, { exact: true });
    await expect(候選.first(), `遞進式推薦後應列出可配的 ${seg}`).toBeVisible({ timeout: 30000 });
    await 取消全部勾選(page);
    const 目標勾選框 = 候選.first().locator('xpath=ancestor::*[.//*[contains(@class,"el-checkbox")]][1]').locator('.el-checkbox').first();
    await 目標勾選框.click();
    await expect(目標勾選框, `${seg} 應被勾選`).toHaveClass(/is-checked/);

    await 選(page, '區域', '內湖');
    await 選(page, '服務類別', 'IA');
    await 選(page, '子類別', 'Test');
    await 單選(page, '狀態', '配發');
    await 單選(page, '業務類型', '行動網路');
    await 填(page, '配發對象', memo);
    await 填(page, 'E-mail', 'qa@example.com');
    await 填(page, '備註', memo);

    const 送出固網 = page.waitForResponse((r) => r.url().includes('/combo-batch/') && r.request().method() === 'POST', { timeout: 30000 });
    await 表單(page).getByRole('button', { name: /^(確定|儲存|送出|確認)$/ }).last().click();
    const 回應固網 = await 送出固網;
    expect(回應固網.status(), `固網配發 API 回應：${(await 回應固網.text()).slice(0, 200)}`).toBe(201);

    await 開固網配發頁(page);
    await expect(固網配發列(page).filter({ hasText: seg }).first(), `固網配發後列表應出現 ${seg}`).toBeVisible();

    // 2. 行網 IP Pool管理 › Public Pool：出現這段、來源標「固網配發」
    const 行網Pool頁 = new IPAM行網IPPool頁(page);
    await 行網Pool頁.開啟();
    await expect.poll(async () => {
      const cards = await 行網Pool頁.讀取卡片();
      return cards.find((c) => c.網段 === seg);
    }, { message: `行網 Public Pool 應出現 ${seg}`, timeout: 30000 }).toBeTruthy();
    const card = (await 行網Pool頁.讀取卡片()).find((c) => c.網段 === seg)!;
    expect(card.全文, '來源應標固網配發').toContain('固網配發');
    const 前已用 = await api.mobilePoolUsed(net);

    // 3. 行動網路配發 › 直接配發，Pool 選它，配一個 /30
    await 開行網配發頁(page);
    await 開行網新增配發(page, '直接配發', { 網段群組: 'MQN_IP-table', NE區域: 'MQN', PGW: 'SRMGA02', APN: 'Internet' });
    await 選網段(page, '外部', seg, 30, sub30);
    const 回應行網 = await 送出行網配發(page, memo);
    expect(回應行網, '按確認應送出直接配發').not.toBeNull();
    expect(回應行網!.status(), `行網直接配發回應：${(await 回應行網!.text()).slice(0, 200)}`).toBeLessThan(300);

    // 4. 檢查：列表出現，Public Pool 已用 IP 增加
    await 開行網配發頁(page);
    await expect(行網配發列(page, sub30), `直接配發後列表應出現 ${sub30}`).toBeVisible();
    await expect.poll(() => api.mobilePoolUsed(net), { message: 'Public Pool 已用 IP 應增加', timeout: 30000 }).toBeGreaterThan(前已用 ?? 0);

    // 5. 清理：行網釋回 → 固網釋回
    await 行網畫面釋回(page, sub30, `${memo}-行網釋回`);
    await expect.poll(async () => (await api.mappings(sub30)).length, { message: '行網釋回後不應再有有效配發', timeout: 30000 }).toBe(0);

    await 固網畫面釋回(page, seg, `${memo}-固網釋回`);
    await expect.poll(async () => api.allocation(seg), { message: '固網釋回後不應再有有效配發', timeout: 30000 }).toBeUndefined();
  } finally {
    for (const x of await api.mappings(sub30)) await api.call('DELETE', `${IP}mappings/${x.id}/`);
    await api.releaseSeg(seg);
  }
});
