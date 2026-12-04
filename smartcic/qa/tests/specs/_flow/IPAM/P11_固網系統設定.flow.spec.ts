// 流程：固網系統設定 → 配發下拉｜代號：P11｜頁面：IPAM固定網路配發、IPAM固網系統設定｜模組：IPAM固網管理
// IPAM固網管理 › 系統設定 → IPAM固網管理 › 固定網路配發：P11 新增服務子類別 → 新增配發的子類別下拉選得到（畫面版）。
// API 版 _api/IPAM/06_固網WAN與設定.api.spec.ts。規格：系統知識/業務流程/IPAM.md P11。
// 〔實測 11-24 probe〕系統設定左側頁籤 #SysSetting .tabs「服務子類別」→「新增資料」對話框（項目、備註）→ 確定（POST syscodes/）；
//   列上刪除＝紅色圓鈕（.el-button--danger）→「提醒 確認刪除？」→ 確認（DELETE syscodes/<id>/）。
//   固定網路配發 › 新增配發 的「子類別」下拉列出全部 SUB_TYPE 代碼。
import { test, expect, type Page } from '@playwright/test';
import { Ipam } from '../../_api/IPAM/_lib';

const 表單 = (p: Page) => p.locator('div.panel:visible, .el-dialog:visible').last();
const 欄 = (p: Page, l: string) => 表單(p).locator('.el-form-item').filter({ has: p.locator('.el-form-item__label', { hasText: l }) }).first();
const 設定列 = (p: Page, v: string) => p.locator('.mainContent .el-table__body tr').filter({ hasText: v });

async function 開子類別設定(p: Page) {
  const done = p.waitForResponse((r) => r.url().includes('/syscodes/?parent=') && r.request().method() === 'GET', { timeout: 60000 });
  await p.goto('about:blank');
  await p.goto('/ipamFixed/#/fixedSetting');
  await p.locator('#SysSetting .tabs').filter({ hasText: '服務子類別' }).click();
  await done;
  await p.locator('.mainContent .el-table__body-wrapper').first().waitFor();
}
async function 子類別選項(p: Page): Promise<string[]> {
  await p.goto('about:blank');
  await p.goto('/ipamFixed/#/allocate');
  await p.locator('.mainContent button:visible').filter({ hasText: /新增配發/ }).first().click();
  // 11-24 實測：對話框剛開時下拉的資料還沒載完（點開是「無資料」），選完服務類別後子類別欄又會重畫；
  // 所以「點開 → 看到要的選項才算數，沒看到就再點一次」
  const 選項 = p.locator('.el-select-dropdown__item:visible');
  const 點開直到看到 = async (select: ReturnType<Page['locator']>, 要看到: RegExp | string) => {
    await expect(async () => {
      if (!(await 選項.filter({ hasText: 要看到 }).count())) await select.click(); // 點一下開／關切換，直到開著且有資料
      await expect(選項.filter({ hasText: 要看到 }).first()).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 45000 });
  };
  // label 要整字比對：上方還有「服務類別查詢」
  const 服務類別 = 表單(p).locator('.el-form-item').filter({ has: p.locator('.el-form-item__label', { hasText: /^\s*\*?\s*服務類別\s*$/ }) }).first().locator('.el-select').first();
  await 點開直到看到(服務類別, /^\s*TFN\s*$/);
  const tfn = 選項.filter({ hasText: /^\s*TFN\s*$/ }).first();
  await tfn.click();
  await tfn.waitFor({ state: 'hidden' });
  await 點開直到看到(欄(p, '子類別').locator('.el-select').first(), 'WAN'); // 種子子類別 WAN 出現＝清單畫好了
  return (await 選項.allInnerTexts()).map((s) => s.trim());
}

test('P11 固網系統設定 新增服務子類別 → 新增配發的子類別下拉有它 → 刪除後沒有', async ({ page }) => {
  test.setTimeout(300000);
  page.setDefaultTimeout(30000);
  const api = await Ipam.as(page);
  const 名 = `QA-FLOW-P11-${Date.now().toString().slice(-6)}`;
  let 新id: number | undefined;
  try {
    await 開子類別設定(page);
    await page.locator('.mainContent button:visible').filter({ hasText: '新增資料' }).click();
    await 欄(page, '項目').locator('input').fill(名);
    await 欄(page, '備註').locator('input').fill('QA-FLOW-P11');
    const 送出 = page.waitForResponse((r) => r.url().includes('/syscodes/') && r.request().method() === 'POST', { timeout: 15000 });
    await 表單(page).getByRole('button', { name: '確定' }).click();
    const r = await 送出;
    expect(r.status(), '新增代碼應回 201').toBe(201);
    新id = (await r.json()).id;
    await expect(設定列(page, 名).first(), '服務子類別列表應出現').toBeVisible();

    expect(await 子類別選項(page), '固定網路配發 › 新增配發 的子類別下拉應選得到').toContain(名);

    await 開子類別設定(page);
    const 列 = 設定列(page, 名).first();
    await 列.hover();
    await 列.locator('.el-button--danger').click();
    const 確認框 = page.locator('.el-message-box:visible');
    await expect(確認框).toContainText('確認刪除');
    const 刪 = page.waitForResponse((r) => r.url().includes('/syscodes/') && r.request().method() === 'DELETE', { timeout: 15000 });
    await 確認框.getByRole('button', { name: '確認' }).click();
    expect((await 刪).status(), '刪除應回 204').toBe(204);
    新id = undefined;
    await expect(設定列(page, 名), '刪除後列表不再有').toHaveCount(0);

    // 刪除後的下拉改讀它的資料來源（同一支 GET，畫面版第二次開下拉在 .89 不穩，11-24）
    const 下拉來源 = await api.get('/assetsmanagerapi/syscodes/?sys_table=ipam_subnet&sys_column=SUB_TYPE&parent__isnull=false');
    expect((下拉來源.json ?? []).map((x: any) => x.value), '刪除後子類別下拉不該再有').not.toContain(名);
  } finally {
    if (新id) await api.call('DELETE', `/assetsmanagerapi/syscodes/${新id}/`);
  }
});
