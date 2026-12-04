// 流程：盤點：未啟用、已過期不能確認｜代號：F27｜頁面：資產盤點確認
// F27 資產管理 › 資產盤點確認：未啟用、已過期的盤點只能查看（畫面版）。API 版在 _api/資產管理/06_盤點.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F27：選它 → 確認／無法確認按鈕不見、畫面寫「只能查看」。
// 前置用 API：配發 1 顆（Hostname 用這次專用標記，好篩出那一列）→ 建未啟用／期間已過的盤點。
// 〔實測 11-17〕未啟用的盤點在畫面「資產盤點」下拉選不到＝畫面上本來就確認不了，算通過；
// 已知缺陷（Notion「資產管理_資產盤點確認_已停用或過期的盤點仍可操作」）只在直接打 API 時出現，由 API 版 06 驗。
import { test, expect } from '@playwright/test';
import { Api, ADMIN } from '../../_api/資產管理/_lib';
import { 建盤點, 刪盤點, 盤點日期 } from './_畫面共用';
import { 資產盤點確認頁 } from '../../../../pom/pages/資產盤點確認頁';
// @ts-ignore —— .mjs 沒有型別宣告；跟探索器共用同一份配方
import { enterConfirmCheck } from '../../../../pom/recipes/資產盤點.mjs';

for (const [kind, over] of [
  ['未啟用', { status: 'disabled' }],
  ['已過期', { remind_start_date: 盤點日期(-10), expiration_date: 盤點日期(-1) }],
] as const) {
  test(`F27 ${kind}的盤點：畫面寫「只能查看」、列上沒有可按的確認／無法確認`, async ({ page }) => {
    test.setTimeout(300_000);
    const api = await Api.as(page);
    const H = 'QAF27' + Date.now().toString(36).toUpperCase();
    const [ip] = await api.freeIps(1);
    expect((await api.allocate([ip], ADMIN, undefined, H)).status).toBe(201);
    let ctx: { id: number; name: string } | undefined;
    try {
      ctx = await 建盤點(api, `${H}${kind}盤點`, over);
      await page.goto('/assetsmanager/#/confirmCheck');
      try {
        await enterConfirmCheck(page, ctx);
      } catch (e) {
        if (kind === '未啟用' && /下拉選單裡沒有/.test(String(e))) {
          test.info().annotations.push({ type: '結果', description: '未啟用的盤點在下拉選不到，畫面上無法確認' });
          return;
        }
        throw e;
      }
      // 〔實測 11-17〕提示「此盤點已於 <日期> 到期，只能查看…」在選完盤點後才畫出來，用會重試的斷言等
      await expect.soft(page.getByText(/只能查看/).filter({ visible: true }).first(), `${kind}的盤點畫面應寫「只能查看」`).toBeVisible({ timeout: 15_000 });

      await new 資產盤點確認頁(page).篩選文字('請輸入Hostname', H);
      // 「功能」欄在右側固定表（table.fixedRight 之類），用 IP 文字找同一列：左右兩張表都按含 Hostname 的列篩
      const 列 = page.locator('tbody tr').filter({ hasText: H }).filter({ visible: true });
      await expect(列.first(), `${kind}盤點的清單裡找不到剛配發的 ${ip}`).toBeVisible({ timeout: 30_000 });
      const 功能列 = page.locator('tbody tr').filter({ has: page.getByRole('button', { name: /歷次盤點/ }) }).filter({ visible: true });
      await expect(功能列, '用 Hostname 篩選後應只剩這一列').toHaveCount(1);
      for (const 鈕 of ['確認', '無法確認']) {
        const 可按 = 功能列.getByRole('button', { name: 鈕, exact: true, disabled: false });
        expect.soft(await 可按.count(), `${kind}的盤點不應有可按的「${鈕}」`).toBe(0);
      }
    } finally {
      if (ctx) await 刪盤點(api, ctx.id).catch(() => {});
      await api.easyRevoke([ip]).catch(() => {});
    }
  });
}
