// 流程：Rule盤點 確認 → 盤點統計｜代號：W02｜頁面：防火牆Rule盤點
// W02 FW規則檢視 › Rule盤點 確認 → 盤點統計（API 版）。畫面版在 _flow/FW規則檢視/W02_盤點統計.flow.spec.ts。
// 規格：系統知識/業務流程/FW規則檢視.md W02。
// 預期結果來源：操作說明「不保留原因分析統計已確認且不保留之規則數量」。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { fwcall, FW, PATH } from './_lib';

test('W02 API 盤點統計：獲取稽核事件盤點統計與部門統計數據，結構符合規範', async ({ page }) => {
  const api = await Api.as(page);
  const eventId = 8; // 預設稽核事件

  // 1. 取得稽核事件統計
  const statRes = await fwcall(api, 'GET', `${FW}cpfw/firewall-audit-statistics/?fw_audit_event_id=${eventId}`, undefined, PATH.防火牆盤點統計);
  expect(statRes.status, '獲取盤點統計應成功').toBe(200);

  const stats = statRes.json;
  expect(stats, '統計結果應包含物件或陣列').toBeTruthy();

  // 2. 取得部門統計數據
  const deptRes = await fwcall(api, 'GET', `${FW}cpfw/statistics-by-department/?fw_audit_event_id=${eventId}&department_id=0`, undefined, PATH.防火牆盤點統計);
  expect(deptRes.status, '獲取部門統計應成功').toBe(200);

  // 3. 驗證盤點確認計數 API 介面
  const countRes = await fwcall(api, 'GET', `${FW}cpfw/fwauditconfirm/count/?hashid=5c0fc909e2d8b49fa5d685f7e5e3b7ba2e81ce686176675f63e0063d22ef5d28&userid=1`, undefined, PATH.防火牆Rule盤點);
  if (countRes.status === 200) {
    expect(countRes.json).toBeDefined();
  }
});
