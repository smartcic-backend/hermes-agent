// 流程：角色：批次刪除只能刪未啟用｜代號：S03｜頁面：角色權限管理
// S03 系統設定 › 角色權限管理 › 批次刪除只能刪未啟用（API 版）。畫面版在 _flow/系統設定/S03_角色批次刪除.flow.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S03。前端「刪除已選」＝每筆各送 DELETE role-perms/<id>/（11-13 實測）。
// 啟用中的角色畫面上勾不了；後端直接 DELETE 啟用中的角色要不要擋：畫面會擋、只有打 API 才碰得到，
// 照使用者規則（API-only 檢查）沒擋算「優化」不算缺陷，所以這裡只記錄、不斷言（annotation「後端擋啟用中角色」）。
// 〔問〕QC-21 有帳號掛著的角色：等回覆，這支只用沒有帳號的角色。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { 建角色, 角色狀態, 刪角色, 清角色 } from './_lib';

test('S03 API 角色批次刪除：連刪 2 個未啟用 → 讀回 404，沒勾的、啟用中的還在', async ({ page }) => {
  const api = await Api.as(page);
  const m = 'QA-FLOW-S03A' + Date.now().toString(36).toUpperCase();
  const ids = [await 建角色(api, `${m}-停用A`, false), await 建角色(api, `${m}-停用B`, false), await 建角色(api, `${m}-停用C`, false)];
  const on = await 建角色(api, `${m}-啟用`, true);
  try {
    for (const id of ids.slice(0, 2)) expect((await 刪角色(api, id)).status, `刪未啟用角色 ${id}`).toBeLessThan(300);
    expect(await Promise.all([...ids, on].map((id) => 角色狀態(api, id))), '勾的 2 個 404、沒勾的、啟用中的 200').toEqual([404, 404, 200, 200]);

    // 後端對啟用中角色：只記錄
    const d = await 刪角色(api, on);
    test.info().annotations.push({ type: '後端擋啟用中角色', description: d.status < 300 ? `沒擋（DELETE 回 ${d.status}；畫面勾不了，API-only＝優化）` : `有擋（${d.status}）` });
  } finally {
    await 清角色(api, [...ids, on]);
  }
});
