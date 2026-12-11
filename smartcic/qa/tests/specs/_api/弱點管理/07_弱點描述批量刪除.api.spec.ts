// V07 弱點管理 › 弱點描述管理：勾選多筆 → 刪除已選（API 版）。畫面版在 _flow/弱點管理/V07_弱點描述批量刪除.flow.spec.ts。
// 規格：系統知識/業務流程/弱點管理.md V07。預期結果來源：業務規則/弱點管理.md〔操作說明〕「可刪除」「刪除已選要先勾選」；
// 前端「刪除已選」＝每筆各送 DELETE <資源>/<id>/（沒有批次 API；同資產管理 F36、RAS R04）。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { 建弱點描述, 弱點描述狀態, 刪弱點描述, VULN_DESC_URL, VP, vcall } from './_lib';
import { 依據 } from '../../../basis';

依據('操作說明 弱點管理：可刪除；刪除已選要先勾選');

test('V07 API 弱點描述：連刪勾的 2 筆 → 讀回 404，沒勾的還在', async ({ page }) => {
  const api = await Api.as(page);
  const m = 'QAV07A' + Date.now().toString(36).toUpperCase();
  const ids: number[] = [];
  try {
    for (const x of 'ABC') ids.push(await 建弱點描述(api, `qa-flow-${m}${x}`.toLowerCase(), `QA-FLOW-${m}${x}`));
    for (const id of ids.slice(0, 2)) {
      const r = await vcall(api, 'DELETE', `${VULN_DESC_URL}${id}/`, undefined, VP.弱點描述管理);
      expect(r.status, `刪 ${id}：${r.text}`).toBeLessThan(300);
    }
    expect(await Promise.all(ids.map((id) => 弱點描述狀態(api, id))), '勾的 2 筆 404、沒勾的 200').toEqual([404, 404, 200]);
  } finally {
    for (const id of ids) await 刪弱點描述(api, id);
  }
});
