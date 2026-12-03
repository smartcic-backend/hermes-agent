// 流程：確認原因編輯 → Rule盤點 的原因下拉｜代號：W01｜頁面：防火牆稽核啟動、防火牆Rule盤點
// W01 FW規則檢視 › 確認原因編輯 → Rule盤點 的原因下拉（API 版）。畫面版在 _flow/FW規則檢視/W01_確認原因.flow.spec.ts。
// 規格：系統知識/業務流程/FW規則檢視.md W01。
// 預期結果來源：操作說明「新增不保留原因後，Rule 盤點時原因下拉選得到」。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { fwcall, REASON, PATH, markFW, 建確認原因, 讀確認原因, 刪確認原因 } from './_lib';

test('W01 API 確認原因：新增不保留原因成功，列表列出，刪除後確認清理', async ({ page }) => {
  const api = await Api.as(page);
  const name = markFW('W01A-原因');

  // 1. 新增「不保留」確認原因 (REMOVE)
  const id = await 建確認原因(api, name, 'REMOVE');

  try {
    // 2. 讀回確認欄位正確
    const detail = await 讀確認原因(api, id);
    expect(detail.reason_name, '名稱應相符').toBe(name);
    expect(detail.reason_type, '類型應為 REMOVE').toBe('REMOVE');

    // 3. 在原因列表查詢中確認存在
    const listRes = await fwcall(api, 'GET', `${REASON}?ordering=id`, undefined, PATH.防火牆稽核啟動);
    const list = listRes.json?.results ?? listRes.json ?? [];
    const found = list.find((x: any) => x.id === id);
    expect(found, '列表中應找得到剛建立的原因').toBeTruthy();
    expect(found.reason_name).toBe(name);
  } finally {
    // 4. 清理刪除
    await 刪確認原因(api, id);
    const afterDel = await fwcall(api, 'GET', `${REASON}${id}/`, undefined, PATH.防火牆稽核啟動);
    expect(afterDel.status, '刪除後應回傳 404').toBe(404);
  }
});
