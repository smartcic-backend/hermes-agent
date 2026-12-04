// 流程：角色：批次刪除只能刪未啟用｜代號：S03｜頁面：角色權限管理
// S03 系統設定 › 角色權限管理 › 批次刪除只能刪未啟用（畫面版）。API 版在 _api/系統設定/01_角色批次刪除.api.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S03。預期結果來源：操作說明「僅未啟用的角色可進行批次刪除」。
// 〔實測 11-13 probe〕啟用中那列的勾選框是 is-disabled（點不到）；未啟用的勾了出現「刪除已選」→ 提醒「確認刪除？」→ 每筆 DELETE role-perms/<id>/。
// 〔問〕QC-21「未啟用但還有帳號掛著的角色能不能刪」還沒回覆，這支只用沒有帳號的角色。
// 鐵律（系統設定.md）：只動自己建的 QA-FLOW 角色。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建角色, 角色狀態, 清角色 } from '../../_api/系統設定/_lib';
import { 勾選後批量刪除 } from '../../../../pom/lib/批量刪除';

test('S03 角色批次刪除：啟用中的勾不了；勾 1 個未啟用 → 刪除已選 → 它刪掉，啟用中與沒勾的還在', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const m = 'QA-FLOW-S03' + Date.now().toString(36).toUpperCase();
  const on = await 建角色(api, `${m}-啟用`, true);
  const offA = await 建角色(api, `${m}-停用A`, false);
  const offB = await 建角色(api, `${m}-停用B`, false);
  try {
    // 1. 啟用中那列勾選框不能點（操作說明：只能刪未啟用）
    await page.goto('about:blank');
    await page.goto('/basicsetting/#/system/roleManage');
    const rows = page.locator('.el-table__body-wrapper tbody tr:visible');
    await expect(rows.filter({ hasText: `${m}-啟用` }).locator('.el-checkbox').first(), '啟用中的角色不該能勾').toHaveClass(/is-disabled/);
    await expect(rows.filter({ hasText: `${m}-停用A` }).locator('.el-checkbox').first(), '未啟用的角色要能勾').not.toHaveClass(/is-disabled/);

    // 2. 勾停用A → 刪除已選 → 確認
    const r = await 勾選後批量刪除(page, { url: '/basicsetting/#/system/roleManage', 標記: '', 勾: [`${m}-停用A`] });
    expect(r.確認文字).toContain('確認刪除');
    expect(r.訊息).toContain('成功');

    // 3. 只有停用A 刪掉
    await expect.poll(async () => Promise.all([on, offA, offB].map((id) => 角色狀態(api, id))), { timeout: 30_000, message: '啟用中 200、停用A 404、停用B 200' })
      .toEqual([200, 404, 200]);
    await expect(rows.filter({ hasText: `${m}-停用A` })).toHaveCount(0);
  } finally {
    await 清角色(api, [on, offA, offB]);
  }
});
