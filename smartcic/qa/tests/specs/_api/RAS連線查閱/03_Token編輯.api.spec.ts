// 流程：RAS Token 管理：編輯｜代號：R02｜頁面：RAS Token管理
// R02 RAS連線查閱 › RAS Token 管理：編輯（API 版）。畫面版在 _flow/RAS連線查閱/R02_Token編輯.flow.spec.ts。
// 規格：系統知識/業務流程/RAS連線查閱.md R02。
// 步驟：建一筆 Token → 編輯 狀態、移除時間 → 儲存。
// 檢查：讀回新值。
// 清理：finally 刪除 Token。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { RAS_CASES, ownerId, 建, 讀, 改, 刪 } from './_lib';

const c = RAS_CASES[0]; // RAS Token 管理

test('R02 API RAS Token 管理：編輯狀態與移除時間 → 讀回新值', async ({ page }) => {
  const api = await Api.as(page);
  const m = 'QA-FLOW-R02A' + Date.now().toString(36).toUpperCase();
  const owner = await ownerId(api);
  const id = await 建(api, c, m, owner);

  try {
    // 初始狀態：token_status=true, token_expiration_date=null
    const init = await 讀(api, c, id);
    expect(init.token_status, '初始狀態為保管中').toBe(true);

    // 編輯：改狀態為 false、設定移除時間
    const expDate = '2026-12-31';
    const patchRes = await 改(api, c, id, {
      token_status: false,
      token_expiration_date: expDate,
    });
    expect(patchRes.status, `編輯 Token：${patchRes.text.slice(0, 200)}`).toBe(200);

    // 驗證讀回
    const updated = await 讀(api, c, id);
    expect(updated.token_status, '編輯後狀態變更為 false').toBe(false);
    expect(updated.token_expiration_date, '編輯後移除時間已更新').toContain(expDate);
  } finally {
    await 刪(api, c, id);
  }
});
