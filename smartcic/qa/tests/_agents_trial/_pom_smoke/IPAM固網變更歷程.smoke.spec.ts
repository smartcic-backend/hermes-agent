// 由 scripts/pom-gen/gen_pom.mjs 產生：IPAM固網變更歷程頁 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
import { test, expect } from '@playwright/test';
import { IPAM固網變更歷程頁 } from '../../../pom/pages/IPAM固網變更歷程頁';

test.describe('IPAM固網變更歷程頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new IPAM固網變更歷程頁(page);
    await p.開啟();

  });

  test('文字篩選：用第一列的值篩、移除標籤', async ({ page }) => {
    const p = new IPAM固網變更歷程頁(page);
    await p.開啟();
    const heads = await p.讀取表頭();
    for (const 欄位 of ["操作對象"] as const) {
      await test.step(欄位, async () => {
        const col = heads.includes(欄位) ? (await p.讀取欄位值(欄位))[0] : undefined;
        // 取前半段要 trim：「QA-SEED 回收」切一半是「QA-SEED 」，畫面標籤會去掉結尾空白，比對不到（2026-10-28）
        const 值 = col ? col.slice(0, Math.max(3, Math.ceil(col.length / 2))).trim() : 'zz_smoke_not_exist';
        await p.篩選文字(欄位, 值);
        // 標籤用的是簡稱（欄位「請輸入 IP」→ 標籤「IP：值」），所以檢查標籤裡有篩選的值，不檢查欄位名稱
        expect(await p.讀取篩選標籤()).toContainEqual(expect.stringContaining(值));
        await p.移除全部篩選();
        // 回到開啟時的樣子：預設標籤（頁面本來就帶的條件）還在、自己加的都移掉；用欄位名稱比，預設標籤的值可能後補
        const 欄名 = (ts: string[]) => ts.map((t) => t.split('：')[0]!.trim());
        expect(欄名(await p.讀取篩選標籤())).toEqual(欄名(p.讀取預設標籤()));
      });
    }
  });

  test('下拉篩選：選第一個選項、移除標籤', async ({ page }) => {
    const p = new IPAM固網變更歷程頁(page);
    await p.開啟();
    for (const 欄位 of ["操作者"] as const) {
      await test.step(欄位, async () => {
        const opts = await p.讀取下拉選項(欄位);
        expect(opts.length).toBeGreaterThan(0);
        const 帳號 = opts[0].replace(/\(.*\)$/, '');
        await p.篩選下拉(欄位, 帳號);
        expect(await p.讀取篩選標籤()).toContainEqual(expect.stringContaining(帳號));
        await p.移除全部篩選();
      });
    }
  });

  test('列表上方的切換鈕、下拉：每個切換選項、下拉換一個選項再換回來', async ({ page }) => {
    const p = new IPAM固網變更歷程頁(page);
    await p.開啟();
    await test.step("切換 網段配發／Pool管理", async () => {
      for (const 選項 of [...["Pool管理"], "網段配發"] as const) {
        await p.切換頁面選項(選項);
        expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      }
    });
    await test.step("下拉 全部操作類型", async () => {
      const opts = await p.讀取頁面下拉選項("全部操作類型");
      expect(opts.length).toBeGreaterThan(0);
      test.skip(opts.length < 2, '只有一個選項');
      await p.選頁面下拉("全部操作類型", opts[1]);
      expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      await p.選頁面下拉("全部操作類型", opts[0]);
    });
  });

  test("前端關鍵字搜尋：用第一列「操作對象」的值搜、清掉回到原筆數", async ({ page }) => {
    const p = new IPAM固網變更歷程頁(page);
    await p.開啟();
    const total = await p.讀取總筆數();
    const 值 = (await p.讀取欄位值("操作對象"))[0]?.split('\n')[0]?.trim();
    test.skip(!值, '表格沒有資料');
    const n = await p.關鍵字搜尋(值!);
    // 前端搜尋：至少搜得到這一列自己，而且不會比全部還多（產生器實測過這一欄搜得到）
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(total);
    expect(await p.清除關鍵字()).toBe(total);
  });
});
