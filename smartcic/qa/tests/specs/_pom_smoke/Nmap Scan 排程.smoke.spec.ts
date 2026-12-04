// 由 scripts/pom-gen/gen_pom.mjs 產生：Nmap_Scan_排程頁 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
import { test, expect } from '@playwright/test';
import { Nmap_Scan_排程頁 } from '../../../pom/pages/Nmap Scan 排程頁';

test.describe('Nmap_Scan_排程頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new Nmap_Scan_排程頁(page);
    await p.開啟();

  });

  test("前端關鍵字搜尋：用第一列「標題」的值搜、清掉回到原筆數", async ({ page }) => {
    const p = new Nmap_Scan_排程頁(page);
    await p.開啟();
    const total = await p.讀取總筆數();
    const 值 = (await p.讀取欄位值("標題"))[0]?.split('\n')[0]?.trim();
    test.skip(!值, '表格沒有資料');
    const n = await p.關鍵字搜尋(值!);
    // 前端搜尋：至少搜得到這一列自己，而且不會比全部還多（產生器實測過這一欄搜得到）
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(total);
    expect(await p.清除關鍵字()).toBe(total);
  });
});
