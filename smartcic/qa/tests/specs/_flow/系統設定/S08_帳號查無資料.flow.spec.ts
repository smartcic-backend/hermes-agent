// 流程：帳號管理 › 關鍵字查無資料｜代號：S08｜頁面：帳號管理
// S08 系統設定 › 帳號管理 › 關鍵字查無資料（畫面版）。API 版在 _api/系統設定/08_帳號查無資料.api.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S08（預期結果來自工單需求：查無資料時列表 0 筆、底下總筆數也是 0，不是全部筆數）。
// 唯讀：不建、不改、不刪任何資料。
import { test, expect } from '@playwright/test';
import { 帳號管理頁 } from '../../../../pom/pages/帳號管理頁';

test('S08 帳號查無資料：關鍵字 5678 查詢後列表 0 筆、總筆數 0，清掉關鍵字恢復', async ({ page }) => {
  test.setTimeout(240_000);
  const p = new 帳號管理頁(page);
  await p.開啟();
  const total = await p.讀取總筆數();
  expect(total, '查詢前應有帳號').toBeGreaterThan(0);

  // 照需求走「篩選」面板的關鍵字欄＋確認，不要用上方快速關鍵字框＋Enter：
  // 〔實測 11-25〕快速框那條路總筆數會變 0；篩選面板這條列表 0 筆、底下卻還是「共 477 列」——要抓的就是這個。
  await p.篩選文字('關鍵字', '5678');
  await expect(page.locator('.el-table__empty-text:visible').first()).toBeVisible();
  expect((await p.讀取資料列()).length, '列表應為 0 筆').toBe(0);

  // 直接讀畫面底下分頁文字（「1~N列 / 共M列」），不靠 POM 回傳值：查無資料時必須是「共 0 列」
  const 分頁文字 = page.getByRole('button', { name: /共\s*\d+\s*列/ }).filter({ visible: true }).first();
  await expect(分頁文字, `查無資料時底下分頁應顯示「共 0 列」，不是全部筆數（${total}）`).toHaveText(/共\s*0\s*列/, { timeout: 5_000 });

  await p.篩選文字('關鍵字', '');
  await expect(分頁文字, '清掉關鍵字後恢復全部筆數').toHaveText(new RegExp(`共\\s*${total}\\s*列`));
});
