// 流程：無法確認原因 → 盤點確認下拉｜代號：F28｜頁面：資產盤點建立、資產盤點確認
// F28 資產管理 › 資產盤點建立 › 無法確認原因編輯 → 資產盤點確認 的原因下拉（畫面版）。API 版在 _api/資產管理/11_補齊.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F28：畫面新增原因 → 盤點確認按「無法確認」的下拉選得到；畫面刪掉 → 選不到。
// 〔實測 11-05 只讀 probe（scripts/_wip/_probe_reason.mjs）〕「無法確認原因管理」視窗是一張表：每列一個輸入框（提示「不可為空白」）＋「刪除」，
// 最下面「＋」（el-icon-plus）新增一列。盤點確認要有進行中的盤點：用 API 建一個、測完刪（_畫面共用.ts 的 建盤點）；
// 選盤點、移除一級維運標籤用 pom/recipes/資產盤點.mjs 的 enterConfirmCheck。
// 只打開「請選擇無法確認原因」看下拉，不按送出，不會留下盤點紀錄。
import { test, expect, type Page } from '@playwright/test';
import { Api, AM, PATH, mark } from '../../_api/資產管理/_lib';
import { 建盤點, 刪盤點 } from './_畫面共用';
// @ts-ignore —— .mjs 沒有型別宣告；跟探索器共用同一份配方
import { enterConfirmCheck } from '../../../../pom/recipes/資產盤點.mjs';

const REASON_API = '/cant-check-reason-enum/';

/** 開資產管理的某一頁；剛啟動的主程式會把畫面導回主頁，被導走就再開一次 */
async function 開頁(page: Page, hash: string) {
  for (let i = 0; i < 2; i++) {
    await page.goto('about:blank');
    await page.goto(`/assetsmanager/#${hash}`);
    await page.locator('.mainContent').first().waitFor();
    await page.waitForLoadState('networkidle').catch(() => {});
    if (page.url().includes(hash)) return;
  }
  throw new Error(`開不到 ${hash}，一直被導走：${page.url()}`);
}
async function 開原因管理(page: Page) {
  await 開頁(page, '/confirmRequest');
  await page.locator('.mainContent').getByRole('button', { name: /無法確認原因編輯/ }).click();
  const dlg = page.getByRole('dialog', { name: '無法確認原因管理' });
  await dlg.locator('input').first().waitFor();
  return dlg;
}
/** 盤點確認 › 任一列「無法確認」→ 讀原因下拉 → 按 X 關掉（不送出） */
async function 原因下拉選項(page: Page, ctx: unknown): Promise<string[]> {
  await page.goto('/assetsmanager/#/confirmCheck');
  const r = await enterConfirmCheck(page, ctx);
  expect(r.readonly, '自建的盤點期限還沒到，不應該是「只能查看」').toBe(false);
  await page.getByRole('button', { name: '無法確認', exact: true, disabled: false }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog', { name: '請選擇無法確認原因' });
  // Element Plus 的下拉要點外框 .el-select（2026-10-05 實測）
  await dialog.locator('.el-select').click();
  const opts = page.locator('.el-select-dropdown__item').filter({ visible: true });
  await opts.first().waitFor();
  const texts = (await opts.allInnerTexts()).map((t) => t.trim());
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: /關閉此對話框|Close/ }).click();
  await dialog.waitFor({ state: 'hidden' });
  return texts;
}

test('F28 無法確認原因：畫面新增 → 盤點確認的原因下拉選得到 → 畫面刪除 → 選不到', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const m = mark('F28畫面');
  const ctx = await 建盤點(api, mark('F28盤點'));
  try {
    // 1. 無法確認原因管理 → ＋ → 填新原因 → 存
    let dlg = await 開原因管理(page);
    await dlg.locator('button:has(.el-icon-plus)').click();
    const 新格 = dlg.locator('input').last();
    const created = page.waitForResponse((r) => r.url().includes(REASON_API) && r.request().method() === 'POST', { timeout: 15_000 }).catch(() => null);
    await 新格.fill(m);
    await 新格.press('Enter');
    let res = await created;
    if (!res) {
      // Enter 沒送出就換離開欄位（blur）再等一次
      const again = page.waitForResponse((r) => r.url().includes(REASON_API) && r.request().method() === 'POST', { timeout: 15_000 }).catch(() => null);
      await 新格.press('Tab');
      res = await again;
    }
    expect(res, '新增原因後沒有送出（Enter、離開欄位都沒打 POST cant-check-reason-enum）').not.toBeNull();
    expect(res!.status(), '新增原因失敗').toBeLessThan(300);

    // 2. 盤點確認 › 無法確認 的下拉選得到
    expect.soft(await 原因下拉選項(page, ctx), `新增後，「請選擇無法確認原因」下拉應有 ${m}`).toContain(m);

    // 3. 無法確認原因管理 → 那一列「刪除」
    dlg = await 開原因管理(page);
    // Vue 綁的是 input 的 value property、不是 HTML 屬性，input[value=...] 找不到；逐列讀 inputValue()
    const rows = dlg.locator('tbody tr');
    let 列 = null as ReturnType<typeof rows.nth> | null;
    for (let i = 0, n = await rows.count(); i < n; i++) {
      const input = rows.nth(i).locator('input');
      if ((await input.count()) && (await input.first().inputValue()) === m) { 列 = rows.nth(i); break; }
    }
    expect(列, `原因管理裡找不到 ${m}`).not.toBeNull();
    const deleted = page.waitForResponse((r) => r.url().includes(REASON_API) && r.request().method() === 'DELETE', { timeout: 30_000 });
    await 列!.getByRole('button', { name: '刪除' }).click();
    // 刪除可能先跳確認框
    const box = page.locator('.el-message-box').filter({ visible: true });
    if (await box.waitFor({ timeout: 3_000 }).then(() => true, () => false)) await box.getByRole('button', { name: /^\s*(確認|確定)\s*$/ }).click();
    expect((await deleted).status(), '刪除原因失敗').toBeLessThan(300);

    // 4. 刪掉後選不到
    expect.soft(await 原因下拉選項(page, ctx), `刪除後，「請選擇無法確認原因」下拉不應再有 ${m}`).not.toContain(m);
  } finally {
    const left = ((await api.get(`${AM}cant-check-reason-enum/`, PATH.盤點建立).catch(() => ({ json: null }))).json ?? []) as any[];
    for (const x of (Array.isArray(left) ? left : (left as any).results ?? []).filter((x: any) => x.reason_name === m))
      await api.call('DELETE', `${AM}cant-check-reason-enum/${x.id}/`, undefined, PATH.盤點建立).catch(() => {});
    await 刪盤點(api, ctx.id).catch(() => {});
  }
});
