// 流程：滲透測試報告：檔案格式｜代號：V05｜頁面：滲透測試報告管理
// V05 弱點管理 › 滲透測試報告：檔案格式（畫面版）。API 版在 _api/弱點管理/05_滲透測試報告格式.api.spec.ts。
// 頁面：弱點管理 › 滲透測試報告管理 (/vms/#/reportManage)
// 規格：系統知識/業務流程/弱點管理.md V05。
// 預期來源：業務規則〔操作說明〕「批次新增只收 XLSX；新增報告只收 HTML。傳錯格式要被擋」。
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { 滲透測試報告管理頁 } from '../../../../pom/pages/滲透測試報告管理頁';
import { 依據 } from '../../../basis';

依據('操作說明 弱點管理：批次新增只收 XLSX；新增報告只收 HTML，傳錯格式要被擋');

test('V05 滲透測試報告：新增報告僅收 HTML、批次新增僅收 XLSX，傳錯格式要被擋', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  // 〔實測 2026-12-22〕兩顆按鈕按下都直接開選檔，選檔視窗沒設 accept（什麼檔都選得到）；
  // 選完才檢查副檔名，錯的跳「僅能上傳Html檔」「僅能上傳Excel檔」、不送任何請求。所以丟一個 .txt 驗證有被擋。
  // 保險：這支期間寫入請求一律攔掉，萬一沒擋住也不會真的上傳到 .89；有攔到就是沒擋住
  const 送出: string[] = [];
  await page.route('**/*', (r) => {
    const q = r.request();
    if (['GET', 'OPTIONS'].includes(q.method())) return r.continue();
    送出.push(`${q.method()} ${q.url()}`);
    return r.abort();
  });
  const 錯檔 = testInfo.outputPath('qa_wrong_format.txt');
  fs.writeFileSync(錯檔, 'not html / not xlsx');

  const p = new 滲透測試報告管理頁(page);
  await p.開啟();
  await page.waitForLoadState('networkidle');

  for (const [按鈕, 訊息] of [['新增報告', /僅能上傳\s*Html\s*檔/i], ['批次新增', /僅能上傳\s*Excel\s*檔/i]] as const) {
    await test.step(按鈕, async () => {
      送出.length = 0;
      const btn = page.locator(`button:has-text("${按鈕}")`).first();
      await expect(btn, `應有${按鈕}按鈕`).toBeVisible();
      const chooser = page.waitForEvent('filechooser');
      await btn.click();
      await (await chooser).setFiles(錯檔);
      await expect(page.locator('.el-message, .el-notification').filter({ hasText: 訊息 }).first(), `${按鈕}傳 .txt 應被擋`).toBeVisible();
      expect(送出, `${按鈕}傳錯格式不應送出請求`).toEqual([]);
    });
  }
});
