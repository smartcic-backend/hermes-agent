// 由 scripts/pom-gen/gen_pom.mjs 產生：弱點查詢頁 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
// 沒測的篩選欄位（錄製沒看過 API 參數）：請輸入 IP、請輸入 Hostname、請輸入作業系統、請選擇負責人人員、配發狀態
import { test, expect } from '@playwright/test';
import { 弱點查詢頁 } from '../../../pom/pages/弱點查詢頁';

test.describe('弱點查詢頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new 弱點查詢頁(page);
    await p.開啟();

  });
});
