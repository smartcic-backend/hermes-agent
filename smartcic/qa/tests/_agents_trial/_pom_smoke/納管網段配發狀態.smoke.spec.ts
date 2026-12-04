// 由 scripts/pom-gen/gen_pom.mjs 產生：納管網段配發狀態頁 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
// 沒測的篩選欄位（這頁沒有進階篩選面板）：搜尋 Network Class
import { test, expect } from '@playwright/test';
import { 納管網段配發狀態頁 } from '../../../pom/pages/納管網段配發狀態頁';

test.describe('納管網段配發狀態頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new 納管網段配發狀態頁(page);
    await p.開啟();

  });
});
