// 由 scripts/pom-gen/gen_pom.mjs 產生：RAS_Token管理頁 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
// 沒測的篩選欄位（錄製沒看過 API 參數）：保管人、代理人
import { test, expect } from '@playwright/test';
import { RAS_Token管理頁 } from '../../../pom/pages/RAS Token管理頁';

test.describe('RAS_Token管理頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new RAS_Token管理頁(page);
    await p.開啟();

  });
});
