// 流程：列表頁批量刪除（勾選 → 刪除已選）｜代號：R04｜頁面：RAS Token管理、RASToken同步排程、Splunk關鍵字設定
// R04 RAS連線查閱 › 列表頁批量刪除（畫面版）。API 版在 _api/RAS連線查閱/01_批量刪除.api.spec.ts。
// 規格：系統知識/業務流程/RAS連線查閱.md R04。預期結果來源：操作說明「可勾選多筆資料後，一次對勾選的項目進行『刪除已選』操作」。
// 每頁自己建 3 筆（名稱帶同一個 mark），勾 2 筆刪，第 3 筆當對照組。共用動作 pom/lib/批量刪除.ts（11-13 資產管理 F36 實測）。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { RAS_CASES, ownerId, 建, 狀態, 刪, 要刪得掉 } from '../../_api/RAS連線查閱/_lib';
import { 勾選後批量刪除 } from '../../../../pom/lib/批量刪除';

for (const c of RAS_CASES) {
  test(`R04 ${c.頁}：勾 2 筆 → 刪除已選 → 這 2 筆刪掉、沒勾的還在`, async ({ page }) => {
    test.setTimeout(240_000);
    const api = await Api.as(page);
    await 要刪得掉(api, c);
    const m = 'QAR04' + Date.now().toString(36).toUpperCase();
    const owner = await ownerId(api);
    const made: { id: number; text: string }[] = [];
    try {
      for (const x of 'ABC') made.push({ id: await 建(api, c, m + x, owner), text: c.text(m + x) });
      const r = await 勾選後批量刪除(page, { url: c.url, 關鍵字欄: c.關鍵字欄 ?? undefined, 標記: c.關鍵字欄 ? m : '', 勾: made.slice(0, 2).map((x) => x.text) });
      expect(r.確認文字, '要先跳確認').toMatch(/刪除/);
      expect(r.訊息, '刪除後要有成功訊息').toContain('成功');
      await expect.poll(async () => Promise.all(made.map(async (x) => (await 狀態(api, c, x.id)) === 200)), { timeout: 30_000, message: '勾的 2 筆要刪掉、沒勾的第 3 筆要留著' })
        .toEqual([false, false, true]);
      await expect(r.rows.filter({ hasText: made[2].text })).toHaveCount(1);
      for (const x of made.slice(0, 2)) await expect(r.rows.filter({ hasText: x.text }), `${x.text} 還在列表`).toHaveCount(0);
    } finally {
      for (const x of made) if ((await 狀態(api, c, x.id)) === 200) await 刪(api, c, x.id);
    }
  });
}
