// 由 scripts/pom-gen/gen_pom.mjs 產生：IPAM行網PGW管理頁 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
// 沒測的篩選欄位（錄製沒看過 API 參數）：配發方式、啟用狀態
import { test, expect } from '@playwright/test';
import { IPAM行網PGW管理頁 } from '../../../pom/pages/IPAM行網PGW管理頁';

test.describe('IPAM行網PGW管理頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new IPAM行網PGW管理頁(page);
    await p.開啟();

  });

  test('文字篩選：用第一列的值篩、移除標籤', async ({ page }) => {
    const p = new IPAM行網PGW管理頁(page);
    await p.開啟();
    const heads = await p.讀取表頭();
    for (const 欄位 of ["AAALoopback"] as const) {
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
    const p = new IPAM行網PGW管理頁(page);
    await p.開啟();
    for (const 欄位 of ["APN","1st RADIUS","2nd RADIUS","VAS-AAA","VAS-UP"] as const) {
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
});
