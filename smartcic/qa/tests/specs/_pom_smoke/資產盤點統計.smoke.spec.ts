// 由 scripts/pom-gen/gen_chart_pom.mjs 產生：資產盤點統計頁 的冒煙測試，每個唯讀操作實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「操作做得到、讀得到值」，不檢查數字對錯。寄送郵件／郵件通知設定會寄信或改設定，不測。
import { test, expect } from '@playwright/test';
import { 資產盤點統計頁 } from '../../../pom/pages/資產盤點統計頁';

test.describe('資產盤點統計頁 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('圖表操作', async ({ page }) => {
    const p = new 資產盤點統計頁(page);
    await p.開啟();
    await test.step("下拉「資產盤點」：讀選項、換選一個", async () => {
      const opts = await p.讀取下拉選項("資產盤點");
      expect(opts.length).toBeGreaterThan(0);
      // 選一個跟目前不同的，才真的會重畫圖表
      const cur = await p.目前選擇("資產盤點");
      await p.選擇("資產盤點", opts.find((o) => o !== cur) ?? opts[0]);
      expect(await p.圖表數()).toBeGreaterThan(0);
    });
    await test.step("讀圖表：張數、長條圖的分類", async () => {
      expect(await p.圖表數()).toBeGreaterThan(0);
      expect((await p.讀取長條圖()).categories.length).toBeGreaterThan(0);
    });
    await test.step('部門查閱：點長條往下一層、再回到集團', async () => {
      const before = await p.讀取層級();
      await p.點長條(await p.最高長條的分類());
      expect((await p.讀取層級()).length).toBeGreaterThan(before.length);
      await p.回到層級('集團');
      expect(await p.讀取層級()).toEqual(before);
    });
    await test.step('圖表縮放：拖曳後出現「回復原本大小」、按了恢復', async () => {
      await p.縮放();
      await expect(p.回復按鈕()).toBeVisible();
      await p.回復原本大小();
      await expect(p.回復按鈕()).toBeHidden();
    });
    await test.step('圖表功能選單：打得開、有選項', async () => {
      expect((await p.打開圖表選單()).length).toBeGreaterThan(0);
      await p.關閉圖表選單();
    });
  });

  test('下載', async ({ page }) => {
    const p = new 資產盤點統計頁(page);
    await p.開啟();
    await test.step("下載 CSV", async () => {
      const d = await p.下載("下載 CSV");
      expect(d.suggestedFilename()).not.toBe('');
    });
  });
});
