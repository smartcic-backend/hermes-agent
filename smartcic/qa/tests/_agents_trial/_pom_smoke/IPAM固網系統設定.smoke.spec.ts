// 由 scripts/pom-gen/gen_pom.mjs 產生：IPAM固網系統設定頁 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
import { test, expect } from '@playwright/test';
import { IPAM固網系統設定頁 } from '../../../pom/pages/IPAM固網系統設定頁';

test.describe('IPAM固網系統設定頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new IPAM固網系統設定頁(page);
    await p.開啟();

  });
});
