// V07 弱點管理 › 弱點描述管理：勾選多筆 → 刪除已選（畫面版）。API 版在 _api/弱點管理/07_弱點描述批量刪除.api.spec.ts。
// 頁面：弱點管理 › 弱點描述管理 (/vms/#/weaknessDesc)。規格：系統知識/業務流程/弱點管理.md V07。
// 預期結果來源：業務規則/弱點管理.md〔操作說明〕「可刪除」「刪除先跳確認視窗；刪除已選要先勾選才出現」。
// 自己建 3 筆（中文名稱帶同一個 mark），勾 2 筆刪，第 3 筆當對照組。共用動作 pom/lib/批量刪除.ts。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { 建弱點描述, 弱點描述狀態, 刪弱點描述 } from '../../_api/弱點管理/_lib';
import { 勾選後批量刪除 } from '../../../../pom/lib/批量刪除';
import { 依據 } from '../../../basis';

依據('操作說明 弱點管理：可刪除；刪除先跳確認視窗；刪除已選要先勾選才出現');

test('V07 弱點描述管理：勾 2 筆 → 刪除已選 → 這 2 筆刪掉、沒勾的還在', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const m = 'QAV07' + Date.now().toString(36).toUpperCase();
  const made: { id: number; text: string }[] = [];
  try {
    for (const x of 'ABC') made.push({ id: await 建弱點描述(api, `qa-flow-${m}${x}`.toLowerCase(), `QA-FLOW-${m}${x}`), text: `QA-FLOW-${m}${x}` });
    const r = await 勾選後批量刪除(page, { url: '/vms/#/weaknessDesc', 標記: '', 勾: made.slice(0, 2).map((x) => x.text),
      進頁後: async (p) => { await p.getByRole('textbox').first().waitFor().catch(() => {}); } });
    expect(r.確認文字, '要先跳確認').toMatch(/刪除/);
    expect(r.訊息, '刪除後要有成功訊息').toContain('成功');
    await expect.poll(async () => Promise.all(made.map(async (x) => (await 弱點描述狀態(api, x.id)) === 200)), { timeout: 30_000, message: '勾的 2 筆要刪掉、沒勾的第 3 筆要留著' })
      .toEqual([false, false, true]);
    await expect(r.rows.filter({ hasText: made[2].text })).toHaveCount(1);
    for (const x of made.slice(0, 2)) await expect(r.rows.filter({ hasText: x.text }), `${x.text} 還在列表`).toHaveCount(0);
  } finally {
    for (const x of made) await 刪弱點描述(api, x.id);
  }
});
