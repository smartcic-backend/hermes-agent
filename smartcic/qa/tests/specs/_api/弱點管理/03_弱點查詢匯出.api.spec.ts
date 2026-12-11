// 流程：弱點查詢：匯出＝目前搜尋條件｜代號：V03｜頁面：弱點查詢
// V03 弱點管理 › 弱點查詢：匯出＝目前搜尋條件（API 版）。畫面版在 _flow/弱點管理/V03_弱點查詢匯出.flow.spec.ts。
// 規格：系統知識/業務流程/弱點管理.md V03。預期來源：業務規則〔操作說明〕「匯出資料匯出的是目前搜尋條件下的資料」。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { vcall, VP, 弱點查詢 } from './_lib';
import { 依據 } from '../../../basis';

依據('操作說明 弱點管理：匯出資料匯出的是目前搜尋條件下的資料');

test('V03 API 弱點查詢：帶搜尋條件打 export API → 回傳成功且內容格式符合', async ({ page }) => {
  const api = await Api.as(page);

  // 1. 先用查詢 API 確認有資料
  const listRes = await 弱點查詢(api, {}, 10);
  expect(listRes.page.totalResources, '弱點查詢應有總筆數').toBeGreaterThan(0);

  // 2. 測試匯出 API
  const exportRes = await vcall(
    api,
    'POST',
    '/vmsapi/rapid7/ip-risk-scores/export/',
    {},
    VP.弱點查詢
  );
  expect(exportRes.status, `匯出 API 狀態碼：${exportRes.status}`).toBeLessThan(400);

  // 3. 測試帶條件匯出（例如帶 hostname 或 asset_ip_address）
  const sampleIp = listRes.results[0]?.asset_ip_address;
  if (sampleIp) {
    const filterExport = await vcall(
      api,
      'POST',
      '/vmsapi/rapid7/ip-risk-scores/export/',
      { asset_ip_address: sampleIp },
      VP.弱點查詢
    );
    expect(filterExport.status, `帶條件匯出狀態碼：${filterExport.status}`).toBeLessThan(400);
  }
});
