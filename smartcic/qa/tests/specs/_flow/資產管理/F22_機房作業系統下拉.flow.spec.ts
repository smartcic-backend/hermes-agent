// 流程：機房、作業系統 → 申請明細下拉｜代號：F22｜頁面：IP配發申請
// F22 資產管理 › 機房地點管理、作業系統管理 → IP配發申請 明細下拉（畫面版）。API 版在 _api/資產管理/11_補齊.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F22：新增後申請明細的下拉選得到；刪掉後選不到。新增、刪除、看下拉都用畫面。
import { test, expect, type Page } from '@playwright/test';
import { Api, AM, mark } from '../../_api/資產管理/_lib';
import { 機房地點管理頁 } from '../../../../pom/pages/機房地點管理頁';
import { 作業系統管理頁 } from '../../../../pom/pages/作業系統管理頁';
import { IP配發申請頁 } from '../../../../pom/pages/IP配發申請頁';

/**
 * IP配發申請 › 新增 → 下一步 → 明細「新增」，讀明細視窗的機房位置、作業系統下拉，回傳有沒有含關鍵字的選項。
 * 看完導到 about:blank 把兩層視窗整個丟掉（〔實測 11-05〕Escape 只收下拉、視窗還在，下一次開會卡住）。
 */
async function 明細下拉選得到(page: Page, 關鍵字: string): Promise<{ 機房位置: boolean; 作業系統: boolean }> {
  const 申請 = new IP配發申請頁(page);
  await 申請.開啟();
  await 申請.按頁面按鈕('新增');
  await 申請.填視窗('新增IP配發申請表', { 申請說明: 關鍵字 });
  await 申請.按視窗按鈕('新增IP配發申請表', '下一步');
  await 申請.按視窗按鈕('新增IP配發申請表', '新增');
  const out = { 機房位置: false, 作業系統: false };
  for (const 欄位 of ['機房位置', '作業系統'] as const) {
    const item = 申請.視窗('（無標題）｜新增').locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: new RegExp(`^\\s*\\*?\\s*${欄位}\\s*$`) }) }).first();
    await item.locator('.el-select').first().click();
    // 不打字篩選：作業系統下拉可以自己輸入新值，打進去的字本身會變成一個選項（〔實測 11-05〕刪除後還「選得到」是假的）。
    // 選項全部都在 DOM 裡（機房兩百多筆也是），直接讀
    const opts = page.locator('.el-select-dropdown__item').filter({ visible: true });
    await opts.first().waitFor({ timeout: 10_000 });
    out[欄位] = (await opts.allInnerTexts()).some((t) => t.includes(關鍵字));
    await page.keyboard.press('Escape');
  }
  await page.goto('about:blank');
  return out;
}

test('F22 機房、作業系統：畫面新增 → 申請明細下拉選得到 → 畫面刪除 → 選不到', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const m = mark('F22畫面');
  const 機房 = new 機房地點管理頁(page);
  const 作業系統 = new 作業系統管理頁(page);
  try {
    // 1. 機房地點管理 › 新增
    await 機房.開啟();
    await 機房.按頁面按鈕('新增');
    await 機房.填視窗('新增機房位置', { 代號: m, 名稱: m, 地點: 'QA', 描述: m });
    const dc = page.waitForResponse((r) => r.url().includes('/data-center/') && r.request().method() === 'POST', { timeout: 60_000 });
    await 機房.按視窗按鈕('新增機房位置', '儲存');
    expect((await dc).status(), '新增機房失敗').toBeLessThan(300);

    // 2. 作業系統管理 › 新增
    await 作業系統.開啟();
    await 作業系統.按頁面按鈕('新增');
    await 作業系統.填視窗('新增作業系統', { 名稱: m, 供應商: 'QA', 類別: 'Windows', 描述: m });
    const os = page.waitForResponse((r) => r.url().includes('/device-os/') && r.request().method() === 'POST', { timeout: 60_000 });
    await 作業系統.按視窗按鈕('新增作業系統', '儲存');
    expect((await os).status(), '新增作業系統失敗').toBeLessThan(300);

    // 3. 申請明細下拉選得到
    const 新增後 = await 明細下拉選得到(page, m);
    expect.soft(新增後.機房位置, `新增後，申請明細的機房位置應選得到 ${m}`).toBe(true);
    expect.soft(新增後.作業系統, `新增後，申請明細的作業系統應選得到 ${m}`).toBe(true);

    // 4. 畫面刪除兩筆
    await 機房.開啟();
    await 機房.關鍵字搜尋(m);
    await 機房.列操作(m, '刪除');
    const d1 = page.waitForResponse((r) => /\/data-center\/\d+\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'DELETE', { timeout: 60_000 });
    await 機房.按視窗按鈕('提醒｜刪除', '確認');
    expect((await d1).status(), '刪除機房失敗').toBeLessThan(300);
    await 作業系統.開啟();
    await 作業系統.關鍵字搜尋(m);
    await 作業系統.列操作(m, '刪除');
    const d2 = page.waitForResponse((r) => /\/device-os\/\d+\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'DELETE', { timeout: 60_000 });
    await 作業系統.按視窗按鈕('提醒｜刪除', '確認');
    expect((await d2).status(), '刪除作業系統失敗').toBeLessThan(300);

    // 5. 刪掉後選不到
    const 刪除後 = await 明細下拉選得到(page, m);
    expect.soft(刪除後.機房位置, `刪除後，申請明細的機房位置不應再有 ${m}`).toBe(false);
    expect.soft(刪除後.作業系統, `刪除後，申請明細的作業系統不應再有 ${m}`).toBe(false);
  } finally {
    // 畫面刪除失敗時用 API 補刪（只刪這次 mark 的）
    for (const [url, key] of [[`${AM}data-center/`, 'code'], [`${AM}device-os/`, 'name']] as const) {
      const rows = ((await api.get(`${url}?page=1&size=500`, '/').catch(() => ({ json: null }))).json?.results ?? []) as any[];
      for (const r of rows.filter((x) => x[key] === m)) await api.call('DELETE', `${url}${r.id}/`).catch(() => {});
    }
  }
});
