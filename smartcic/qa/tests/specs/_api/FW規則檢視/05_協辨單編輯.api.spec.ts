// 流程：協辨單管理：編輯只能改負責人、備註｜代號：W05｜頁面：協辨單管理
// W05 FW規則檢視 › 協辨單管理：編輯只能改負責人、備註（API 版）。畫面版在 _flow/FW規則檢視/W05_協辨單編輯.flow.spec.ts。
// 規格：系統知識/業務流程/FW規則檢視.md W05。
// 預期結果來源：操作說明「編輯時僅能修改目前負責人與備註，其他欄位唯讀」。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { fwcall, FORMDATA, PATH, markFW, 建協辨單, 讀協辨單, 刪協辨單 } from './_lib';

test('W05 API 協辨單管理：編輯更新負責人與備註成功，讀回確認', async ({ page }) => {
  const api = await Api.as(page);
  const formid = markFW('FORM-W05A');
  const id = await 建協辨單(api, formid, 'W05 測試協辨單');

  try {
    const orig = await 讀協辨單(api, id);
    expect(orig.notes).toBe('QA-FLOW 備註');

    const newNotes = 'QA-FLOW 備註已修改_' + Date.now().toString(36);
    // PATCH 更新備註與負責人 (userid)
    const patchRes = await fwcall(api, 'PATCH', `${FORMDATA}${id}/`, {
      notes: newNotes,
      userid: 1, // admin
    }, PATH.協辨單管理);
    expect(patchRes.status, `PATCH 協辨單：${patchRes.text.slice(0, 200)}`).toBe(200);

    const updated = await 讀協辨單(api, id);
    expect(updated.notes, '備註應更新為新值').toBe(newNotes);
    expect(updated.userid, '負責人應更新為指定 userid').toBe(1);

    // 嘗試修改唯讀欄位（如 formid），確認不會被竄改
    const tamperRes = await fwcall(api, 'PATCH', `${FORMDATA}${id}/`, {
      formid: 'TAMPERED-ID',
    }, PATH.協辨單管理);
    const checkTamper = await 讀協辨單(api, id);
    expect(checkTamper.formid, '唯讀欄位 formid 不得被竄改').toBe(formid);
  } finally {
    await 刪協辨單(api, id);
  }
});
