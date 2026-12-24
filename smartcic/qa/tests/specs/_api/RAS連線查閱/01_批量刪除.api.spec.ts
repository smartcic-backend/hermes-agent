// 流程：列表頁批量刪除（勾選 → 刪除已選）｜代號：R04｜頁面：RAS Token管理、RASToken同步排程、Splunk關鍵字設定
// R04 RAS連線查閱 › 列表頁批量刪除（API 版）。畫面版在 _flow/RAS連線查閱/R04_批量刪除.flow.spec.ts。
// 規格：系統知識/業務流程/RAS連線查閱.md R04。前端「刪除已選」＝每筆各送 DELETE <資源>/<id>/（同資產管理 F36，11-13 畫面版實測）；
// tokenagent/batch_delete 是「批次拿掉代理人」，不是刪 Token，不在這裡測。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { RAS_CASES, ownerId, 建, 狀態, 刪 } from './_lib';

for (const c of RAS_CASES) {
  test(`R04 API ${c.頁}：連刪勾的 2 筆 → 讀回 404，沒勾的還在`, async ({ page }) => {
    const api = await Api.as(page);
    const m = 'QAR04A' + Date.now().toString(36).toUpperCase();
    const owner = await ownerId(api);
    const ids: number[] = [];
    try {
      for (const x of 'ABC') ids.push(await 建(api, c, m + x, owner));
      for (const id of ids.slice(0, 2)) {
        const s = (await 刪(api, c, id)).status;
        expect(s, `刪除失敗：[${s}] DELETE /${c.資源}/${id}/`).toBeLessThan(300); // 這個寫法工單會去比環境限制表
      }
      expect(await Promise.all(ids.map((id) => 狀態(api, c, id))), '勾的 2 筆 404、沒勾的 200').toEqual([404, 404, 200]);
    } finally {
      for (const id of ids) if ((await 狀態(api, c, id)) === 200) await 刪(api, c, id);
    }
  });
}
