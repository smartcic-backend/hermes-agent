// 流程：SD 私有網路配發：新增 Pool → 部門列表出現｜代號：P22｜頁面：IPAM行網SD私有網路配發｜模組：IPAM行動網路管理
// P22 IPAM行動網路管理 › SD 私有網路配發：新增 Pool → 左邊選該部門，列表出現新增的網段（畫面版）。API 版在 _api/IPAM/07_釋回擋與SD配發.api.spec.ts。
// 規格：系統知識/業務流程/IPAM.md P22。預期結果來源：使用者 11-24（「左邊就是它的部門」）。
// 〔實測 11-24 probe〕admin 現在打得開 #/sdAllocate（11-13 會 404）；部門頁籤 IP網路部…Other；「新增 Pool」開「新增 SD Private Pool」視窗：
//   * 部門（下拉）、* 起始網段、/8 /16 /24 單選、網段數量、說明 → 儲存。網段 100.94.0.0 起 2 段 /24（同 API 版）。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判（見 業務規則/IPAM.md）。
import { test, expect } from '@playwright/test';
import { Ipam, mark } from '../../_api/IPAM/_lib';
import { 依據 } from '../../../basis';
import { 沒這頁就略過 } from '../../../../pom/lib/有這頁';

依據('使用者 2026-11-24 回答：左邊就是它的部門');

const SD = '/ipamapi/ipam_internal/internal-service-pools/';
const rowsOf = (j: any) => (Array.isArray(j) ? j : j?.results ?? []);

test('P22 新增 SD Private Pool（IP網路部、100.94.0.0、/24、2 段）→ IP網路部 列表出現這 2 段', async ({ page }) => {
  test.setTimeout(240_000);
  await 沒這頁就略過(page, '/ipamMobile/#/sdAllocate', 'SD 私有網路配發');
  const api = await Ipam.as(page);
  const mine = async () => rowsOf((await api.get(`${SD}?page=1&size=200&department_code=${encodeURIComponent('IP網路部')}`)).json).filter((x: any) => String(x.subnet).startsWith('100.94.'));
  expect(await mine(), '100.94.* 有殘留（上次沒清乾淨），先清掉再跑').toEqual([]);
  const m = mark('P22');
  try {
    await page.goto('/ipamMobile/#/sdAllocate');
    await page.getByRole('button', { name: '新增 Pool' }).click();
    // 〔實測〕視窗不是 el-dialog，欄位在頁面上唯一，直接用 page 找
    await expect(page.getByText('新增 SD Private Pool')).toBeVisible();
    const 視窗 = page;
    await page.locator('.el-select__wrapper:visible, .el-select:visible').filter({ hasText: '請選擇' }).last().click({ timeout: 15_000 });
    await page.locator('.el-select-dropdown__item:visible').filter({ hasText: 'IP網路部' }).first().click();
    await page.keyboard.press('Escape');
    await 視窗.getByRole('textbox', { name: /起始網段/ }).fill('100.94.0.0');
    await 視窗.getByText('/24', { exact: true }).click();
    await 視窗.getByRole('textbox', { name: '網段數量' }).fill('2');
    await 視窗.getByRole('textbox', { name: /說明/ }).fill(m);
    await expect(page.getByRole('heading', { name: /總計 2 個網段/ }), '分配預覽要算出 2 個網段').toBeVisible();
    await 視窗.getByRole('button', { name: '儲存' }).click();
    await expect(page.getByText('新增 SD Private Pool')).toBeHidden({ timeout: 30_000 });

    await page.getByText('IP網路部', { exact: true }).first().click();
    for (const s of ['100.94.0.0/24', '100.94.1.0/24'])
      await expect(page.locator('.el-table__body tr').filter({ hasText: s }).first(), `IP網路部 列表要出現 ${s}`).toBeVisible({ timeout: 30_000 });
    expect((await mine()).every((x: any) => x.remark === m), '說明是填的值').toBe(true);
  } finally {
    const left = (await mine()).map((x: any) => x.id);
    if (left.length) await api.post(`${SD}batch-delete/`, { ids: left });
  }
});
