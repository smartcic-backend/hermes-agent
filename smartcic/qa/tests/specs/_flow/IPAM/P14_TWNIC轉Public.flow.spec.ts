// 流程：行網 TWNIC Pool → Public Pool（行網配發）｜代號：P14｜頁面：IPAM行網IP Pool管理｜模組：IPAM固網管理、IPAM行動網路管理
// P14 行網 TWNIC Pool → Public Pool — IPAM行動網路管理 › TWNIC Pool 管理 › 行動網路 → IP Pool管理 › Public Pool（畫面版）。API 版 _api/IPAM/05_行網設定與編輯.api.spec.ts（P14）。
// 規格：系統知識/業務流程/IPAM.md P14（新增 Pool → Public Pool 出現、來源標「行網配發」）；業務規則/IPAM.md 頁面表（使用者 10-15 截圖確認標籤）。
// 〔實測 11-24 probe〕行動網路頁整頁是 iframe（.RouterIframe → /ipamFixed/#/ipPool/mobile?is_iframe=true）：「新增Pool」→ 對話框
//   IP Pool（placeholder「請輸入網段」）／ CIDR／業務部門下拉／備註／申請時間 → 確定（POST /ipamapi/ipam/public-ip-pools/，pool_type Mobile）。
// 網段：198.18.4.0/24（文件專用、種子與其他測試沒用到）。清理：API DELETE public-ip-pools/<id>/。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP，屬誤判（見 業務規則/IPAM.md）。
import { test, expect, type FrameLocator, type Locator } from '@playwright/test';
import { Ipam, IP } from '../../_api/IPAM/_lib';
import { 依據 } from '../../../basis';
import { 沒這頁就略過 } from '../../../../pom/lib/有這頁';

依據('使用者 2026-10-15 回答：新增 Pool 後 Public Pool 出現、來源標「行網配發」');

const NET = '198.18.4.0', CIDR = 24;

async function 框內下拉選(f: FrameLocator, sel: Locator, 值: RegExp) {
  const 選項 = f.locator('.el-select-dropdown__item:visible');
  await expect.poll(async () => {
    if (!(await 選項.first().isVisible().catch(() => false))) await sel.click();
    await 選項.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    return 選項.filter({ hasText: 值 }).count();
  }, { timeout: 60_000, message: `下拉選不到 ${值}` }).toBeGreaterThan(0);
  await 選項.filter({ hasText: 值 }).first().click();
}
const 清 = async (api: Ipam) => { for (const p of (await api.pools('Mobile')).filter((x) => x.subnet === NET && x.cidr === CIDR)) await api.call('DELETE', `${IP}public-ip-pools/${p.id}/`); };

test('P14 行網 TWNIC Pool › 行動網路 新增 Pool → IP Pool管理 › Public Pool 出現、來源標「行網配發」', async ({ page }) => {
  test.setTimeout(300_000);
  await 沒這頁就略過(page, '/ipamMobile/#/twnicpool/mobile', '行網 TWNIC Pool › 行動網路');
  const api = await Ipam.as(page);
  await 清(api);
  const 備註 = `QA-FLOW-P14-${Date.now().toString().slice(-6)}`;
  try {
    await page.goto('about:blank');
    await page.goto('/ipamMobile/#/twnicpool/mobile');
    const f = page.frameLocator('iframe.RouterIframe');
    await f.getByText(/新增\s*Pool/).first().click();
    const 框 = f.locator('.el-dialog:visible, div.panel:visible, .el-drawer:visible').last();
    await expect(框, '應打開新增 Pool 對話框').toContainText('IP Pool');
    await 框.locator('input[placeholder="請輸入網段"]').fill(NET);
    await 框.locator('input[placeholder="CIDR"]').fill(String(CIDR));
    await 框內下拉選(f, 框.locator('.el-form-item').filter({ hasText: '業務部門' }).locator('.el-select').first(), /^\s*TWM\s*$/);
    await 框.locator('input[placeholder="請輸入備註"]').fill(備註);
    const 日期 = 框.locator('input[placeholder="請選擇申請時間"]');
    if (!(await 日期.inputValue())) { await 日期.fill(new Date().toLocaleDateString('sv-SE')); await 日期.press('Enter'); }
    const 送出 = page.waitForResponse((r) => /\/ipamapi\/ipam\/public-ip-pools\/$/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 });
    await 框.getByRole('button', { name: /^確定$/ }).click();
    const res = await 送出;
    test.info().annotations.push({ type: '前端送出', description: res.request().postData() ?? '' });
    expect(res.status(), `新增 Pool API：${(await res.text()).slice(0, 200)}`).toBe(201);

    // IP Pool管理 › Public Pool：出現這段、卡片標「行網配發」
    const done = page.waitForResponse((r) => r.url().includes('/ipam_mobile/public-ip-pool/ipv4/'), { timeout: 60_000 });
    await page.goto('about:blank');
    await page.goto('/ipamMobile/#/pool');
    await done;
    const 卡 = page.locator('.mainContent').locator('div').filter({ has: page.getByText(`${NET}/${CIDR}`, { exact: true }) }).filter({ hasText: /已配發/ }).last();
    await expect(卡, `Public Pool 應出現 ${NET}/${CIDR}`).toBeVisible();
    await expect(卡, '來源應標「行網配發」').toContainText('行網配發');
  } finally {
    await 清(api);
  }
});
