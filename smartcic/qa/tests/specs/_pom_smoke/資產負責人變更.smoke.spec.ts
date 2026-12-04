// 由 scripts/pom-gen/gen_pom.mjs 產生：資產負責人變更頁 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
// 沒測的篩選欄位（錄製沒看過 API 參數）：查詢申請IP，請輸入完整IP
import { test, expect } from '@playwright/test';
import { 資產負責人變更頁 } from '../../../pom/pages/資產負責人變更頁';

test.describe('資產負責人變更頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new 資產負責人變更頁(page);
    await p.開啟();
    await test.step('分頁 申請中', async () => {
      await p.切換分頁("申請中");
      expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      const total = await p.讀取總筆數();
      const rows = await p.讀取資料列();
      expect(total).toBeGreaterThanOrEqual(rows.length);
    });
    await test.step('分頁 已變更', async () => {
      await p.切換分頁("已變更");
      expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      const total = await p.讀取總筆數();
      const rows = await p.讀取資料列();
      expect(total).toBeGreaterThanOrEqual(rows.length);
    });
    await test.step('分頁 已抽單', async () => {
      await p.切換分頁("已抽單");
      expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      const total = await p.讀取總筆數();
      const rows = await p.讀取資料列();
      expect(total).toBeGreaterThanOrEqual(rows.length);
    });
    await test.step('分頁 已退回', async () => {
      await p.切換分頁("已退回");
      expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      const total = await p.讀取總筆數();
      const rows = await p.讀取資料列();
      expect(total).toBeGreaterThanOrEqual(rows.length);
    });
  });

  test('文字篩選：用第一列的值篩、移除標籤', async ({ page }) => {
    const p = new 資產負責人變更頁(page);
    await p.開啟();
    const heads = await p.讀取表頭();
    for (const 欄位 of ["申請序號","申請說明","退回說明"] as const) {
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
    const p = new 資產負責人變更頁(page);
    await p.開啟();
    for (const 欄位 of ["申請人員","核準人員"] as const) {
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

  test('唯讀列操作：打開彈窗、讀標題、關閉', async ({ page }) => {
    const p = new 資產負責人變更頁(page);
    await p.開啟();
    for (const [分頁, 動作] of [["申請中","PDF"],["已變更","檢視"],["已抽單","檢視"],["已退回","檢視"]] as const) {
      await test.step(`${分頁} → ${動作}`, async () => {
        await p.切換分頁(分頁);
        const rows = await p.讀取資料列();
        test.skip(rows.length === 0, `${分頁} 沒有資料列`);
        await p.列操作(rows[0][0], 動作);
        expect((await p.讀取彈窗標題()).length).toBeGreaterThan(0);
        await p.關閉彈窗();
      });
    }
  });
});
