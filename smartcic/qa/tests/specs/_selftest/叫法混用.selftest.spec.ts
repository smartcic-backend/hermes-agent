// 「測試的測試」：兩個版本叫法混用的檢查（pom/lib/同名.ts、pom/lib/叫法檢查.ts）真的抓得到、也不會誤報。
// 用 page.setContent 做假視窗，不連任何系統。執行：npx playwright test --project=agents-trial --no-deps _selftest
import { test, expect } from '@playwright/test';
import { 叫法混用, 名稱 } from '../../../pom/lib/同名';
import { 記叫法混用, 讀範圍文字 } from '../../../pom/lib/叫法檢查';

test.describe('叫法混用：規則', () => {
  test('同一個範圍新舊叫法都有＝混用，回出現的字', () => {
    expect(叫法混用(['新增資產負責人變更表單', '原一級維運', '新一級維運'])).toEqual({ 舊叫法: ['原一級維運', '新一級維運'], 新叫法: ['新增資產負責人變更表單'] });
    expect(叫法混用(['請選擇二級維運', '第二負責人：qa'])).not.toBeNull();
  });
  test('只有一種叫法不算混用（兩個版本各自都對）', () => {
    expect(叫法混用(['新增資產一級維運變更表單', '原一級維運', '原二級維運'])).toBeNull();
    expect(叫法混用(['新增資產負責人變更表單', '原負責人', '新第二負責人'])).toBeNull();
  });
  test('「第二負責人」不會被當成一級維運的「負責人」、「目前負責人」不算叫法', () => {
    expect(名稱('一級維運').test('第二負責人')).toBe(false);
    expect(名稱('一級維運').test('負責人')).toBe(true);
    // 舊版的「一級維運」配新版的「第二負責人」：不同組也是兩版混用
    expect(叫法混用(['第二負責人', '一級維運'])).not.toBeNull();
    expect(叫法混用(['目前負責人', '申請者/負責人類型', '一級維運'])).toBeNull();
  });
});

test.describe('叫法混用：讀畫面、記標註', () => {
  const 視窗 = (表頭: string) => `<div class="panel"><div class="panel-title">新增資產負責人變更表單</div>
    <table><tr><th>ip</th><th>${表頭}</th></tr></table><input placeholder="請輸入 IP 關鍵字"><button>送出申請</button>
    <th style="display:none">隱藏的一級維運</th></div>`;

  test('混用的視窗記一筆標註，同一個地方只記一次；測試本身不失敗', async ({ page }) => {
    await page.setContent(視窗('原一級維運'));
    const 字 = await 讀範圍文字(page.locator('div.panel'));
    expect(字).toEqual(expect.arrayContaining(['新增資產負責人變更表單', '原一級維運', '請輸入 IP 關鍵字', '送出申請']));
    expect(記叫法混用('「新增資產負責人變更表單」視窗', 字)).not.toBeNull();
    記叫法混用('「新增資產負責人變更表單」視窗', 字);
    expect(test.info().annotations.filter((a) => a.type === '叫法混用')).toHaveLength(1);
  });

  test('沒混用不記；看不到的字不算', async ({ page }) => {
    await page.setContent(視窗('原負責人'));
    const 字 = await 讀範圍文字(page.locator('div.panel'));
    expect(字).not.toContain('隱藏的一級維運');
    expect(記叫法混用('「新增資產負責人變更表單」視窗', 字)).toBeNull();
    expect(test.info().annotations.filter((a) => a.type === '叫法混用')).toHaveLength(0);
  });
});
