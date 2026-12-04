// 流程：範本 → 比對查詢｜代號：G03｜頁面：資產組態範本管理
// G03 資產組態與風險 › 範本 → 比對查詢（API 版）。畫面版在 _flow/資產組態與風險/G03_範本比對.flow.spec.ts。
// 規格：系統知識/業務流程/資產組態與風險.md G03。
// 前置：建 QA-FLOW 範本；測試暫停 ↔ 啟動狀態切換，並讀回比對查詢 API。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { 建範本, 讀範本, 清範本, markG, gcb, TPL, PAGE } from './_lib';

test('G03 API 範本比對：建範本 → 暫停(is_active=false) → 啟動(is_active=true) → 比對查詢帶範本', async ({ page }) => {
  const api = await Api.as(page);
  const name = markG('G03A');
  const id = await 建範本(api, name, true);

  try {
    // 1. 讀回確認啟用中
    const t1 = await 讀範本(api, id);
    expect(t1.is_active, '初始狀態為啟用').toBe(true);

    // 2. 暫停範本
    const p = await gcb(api, 'PATCH', `${TPL}${id}/`, { is_active: false }, PAGE.範本);
    expect(p.status, `暫停範本：${p.text.slice(0, 200)}`).toBe(200);
    const t2 = await 讀範本(api, id);
    expect(t2.is_active, '暫停後 is_active 為 false').toBe(false);

    // 3. 重新啟動範本
    const s = await gcb(api, 'PATCH', `${TPL}${id}/`, { is_active: true }, PAGE.範本);
    expect(s.status, `啟動範本：${s.text.slice(0, 200)}`).toBe(200);
    const t3 = await 讀範本(api, id);
    expect(t3.is_active, '啟動後 is_active 為 true').toBe(true);

    // 4. 比對查詢帶範本（照前端 /compareCheck?id=<id> 實際送的，11-24 實測）：filter_syntax 帶 template_id
    const r = await gcb(api, 'POST', '/assetsmanagerapi/assetsmanager/assets-inspect-data/agg-query/?page=1&size=30', {
      search_source: 'ip-gcb',
      filter_syntax: `agent_fk__uuid != None and agent_fk__gcb_compare_results__id != None and agent_fk__gcb_compare_results__template_id = '${id}'`,
      sort: '', sort_by: 'desc', group_by: '', aggregation_syntax: '', aggregation_operate_columns: '',
    }, PAGE.比對);
    expect(r.status, `比對查詢 API 回應 200：${r.text.slice(0, 200)}`).toBe(200);
    // 新範本還沒跑過比對 → 結果是空的，只驗回應格式（不綁筆數）
    expect(Array.isArray(r.json?.results), '比對查詢回 results 陣列').toBe(true);
  } finally {
    await 清範本(api, [id]);
  }
});
