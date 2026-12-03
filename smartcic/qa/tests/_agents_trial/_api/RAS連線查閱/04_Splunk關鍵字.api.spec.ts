// 流程：Splunk 關鍵字設定：新增 → 停用｜代號：R03｜頁面：Splunk關鍵字設定
// R03 RAS連線查閱 › Splunk 關鍵字設定：新增 → 停用（API 版）。畫面版在 _flow/RAS連線查閱/R03_Splunk關鍵字.flow.spec.ts。
// 規格：系統知識/業務流程/RAS連線查閱.md R03。
// 步驟：新增 QA-FLOW（POST /fwauditapi/vpntoken/splunk_presearch/）→ 停用（PATCH status: false）。
// 檢查：列表出現、狀態跟著變。
// 清理：finally 刪除。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { APP, FW, RAS_CASES, ownerId, 讀, 刪 } from './_lib';

const c = RAS_CASES[1]; // Splunk 關鍵字設定

test('R03 API Splunk 關鍵字設定：新增 (啟用) → 讀回 → 停用 → 讀回 status=false', async ({ page }) => {
  const api = await Api.as(page);
  const m = 'QA-FLOW-R03A' + Date.now().toString(36).toUpperCase();
  const owner = await ownerId(api);

  // 1. 新增（status: true 啟用）
  const createRes = await api.call('POST', `${FW}${c.資源}/`, {
    title: m,
    descript: m,
    search_field: 'qa_flow_field',
    search_value: m,
    logic: 'AND',
    status: true,
    order: 990,
  }, c.path, APP);
  expect(createRes.status, `新增關鍵字：${createRes.text.slice(0, 200)}`).toBe(201);
  const id = createRes.json.id;

  try {
    // 2. 驗證新增成功且 status 為 true
    const init = await 讀(api, c, id);
    expect(init.status, '新增後狀態為啟用 (true)').toBe(true);

    // 3. 停用 (status: false)
    const patchRes = await api.call('PATCH', `${FW}${c.資源}/${id}/`, { status: false }, c.path, APP);
    expect(patchRes.status, `停用關鍵字：${patchRes.text.slice(0, 200)}`).toBe(200);

    // 4. 驗證讀回 status 為 false
    const updated = await 讀(api, c, id);
    expect(updated.status, '停用後狀態為 false').toBe(false);
  } finally {
    await 刪(api, c, id);
  }
});
