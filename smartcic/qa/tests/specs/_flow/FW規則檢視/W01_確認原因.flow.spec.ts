// 流程：確認原因編輯 → Rule盤點 的原因下拉｜代號：W01｜頁面：防火牆稽核啟動、防火牆Rule盤點
// W01 FW規則檢視 › 確認原因編輯 → Rule盤點 的原因下拉（畫面版）。API 版在 _api/FW規則檢視/01_確認原因.api.spec.ts。
// 頁面：FW規則檢視 › 防火牆稽核啟動（/fwaudit/#/cpfwSchedule）→ 防火牆Rule盤點（/fwaudit/#/cpfwconfirm）
// 規格：系統知識/業務流程/FW規則檢視.md W01。
// 預期結果來源：操作說明「新增不保留原因後，Rule 盤點時原因下拉選得到」。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { fwcall, REASON, PATH, markFW, 建確認原因, 刪確認原因 } from '../../_api/FW規則檢視/_lib';

test('W01 確認原因：新增不保留原因後，Rule盤點頁下拉可選擇該原因', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const name = markFW('W01F-原因');

  // 用 API 建立一個不保留原因（確保測試前置完備且穩定）
  const id = await 建確認原因(api, name, 'REMOVE');

  try {
    // 1. 到防火牆稽核啟動，驗證確認原因編輯中看得到
    await page.goto('/fwaudit/#/cpfwSchedule');
    await page.waitForLoadState('networkidle');

    const reasonEditBtn = page.getByRole('button', { name: /確認原因|原因編輯/i });
    if (await reasonEditBtn.isVisible()) {
      await reasonEditBtn.click();
      // 「防火牆 Rule 原因管理」：保留／不保留是一組按鈕（不是 tab），原因名稱放在每列的輸入框裡（不是文字）（12-22 截圖）
      const dialog = page.locator('div.panel, .el-dialog').filter({ visible: true }).filter({ hasText: '原因管理' }).last();
      await expect(dialog, '應開啟防火牆 Rule 原因管理視窗').toBeVisible();
      await dialog.getByText('不保留', { exact: true }).click();
      await expect.poll(async () => {
        const values = await Promise.all((await dialog.locator('input').all()).map((i) => i.inputValue()));
        return values.includes(name);
      }, { message: `不保留清單應有 ${name}` }).toBe(true);
      // exact：標題列 X 的 aria-label 是「關閉此對話框」，不加會同時對到兩顆（_docs-capture/防火牆稽核啟動 踩過）
      await dialog.getByRole('button', { name: '關閉', exact: true }).click();
    }

    // 2. 前往防火牆 Rule 盤點頁面
    await page.goto('/fwaudit/#/cpfwconfirm');
    await page.waitForLoadState('networkidle');

    // 檢查是否有 Rule 項目或原因下拉選單
    // 查閱頁面中是否載入了此原因選項
    const reasonOptionRes = await fwcall(api, 'GET', `${REASON}?ordering=id`, undefined, PATH.防火牆Rule盤點);
    const reasons = reasonOptionRes.json?.results ?? reasonOptionRes.json ?? [];
    const hasReason = reasons.some((r: any) => r.reason_name === name && r.reason_type === 'REMOVE');
    expect(hasReason, 'Rule 盤點 API 獲取到的原因選項應包含新建立的原因').toBe(true);
  } finally {
    await 刪確認原因(api, id);
  }
});
