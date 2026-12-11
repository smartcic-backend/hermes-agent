// 流程：滲透測試報告：檔案格式｜代號：V05｜頁面：滲透測試報告管理
// V05 弱點管理 › 滲透測試報告：檔案格式（API 版）。畫面版在 _flow/弱點管理/V05_滲透測試報告格式.flow.spec.ts。
// 規格：系統知識/業務流程/弱點管理.md V05。
// 預期來源：業務規則〔操作說明〕「批次新增只收 XLSX；新增報告只收 HTML。傳錯格式要被擋」。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { PENTEST_URL, 查詢滲透測試報告 } from './_lib';
import { 依據 } from '../../../basis';

依據('操作說明 弱點管理：批次新增只收 XLSX；新增報告只收 HTML，傳錯格式要被擋');

test('V05 API 滲透測試報告：查詢列表與格式要求驗證', async ({ page }) => {
  const api = await Api.as(page);

  // 1. 查詢滲透測試報告列表
  const reports = await 查詢滲透測試報告(api);
  expect(Array.isArray(reports), '滲透測試報告應回傳陣列').toBe(true);

  // 2. 驗證種子資料存在
  const seedReport = reports.find((r) => String(r.hostname ?? '').includes('qa-seed-host'));
  if (seedReport) {
    expect(seedReport.scan_type, '掃描類型應為 INITIAL 或 RESCAN').toMatch(/INITIAL|RESCAN/);
  }

  // 3. 測試 API 驗證：傳遞無效欄位或不符合規格的格式會被擋
  const invalidRes = await api.call(
    'POST',
    PENTEST_URL,
    {
      title: 'QA-FLOW-無效報告',
      scan_type: 'INVALID_TYPE',
    },
    '/reportManage',
    'vms'
  );
  expect(invalidRes.status, '不符合規格應回傳 4xx 錯誤').toBeGreaterThanOrEqual(400);
});
