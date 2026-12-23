// 流程：稽核啟動：新增排程 → 稽核事件｜代號：W03｜頁面：防火牆稽核啟動
// W03 FW規則檢視 › 稽核啟動：新增排程 → 稽核事件（畫面版）。API 版在 _api/FW規則檢視/03_稽核排程.api.spec.ts。
// 頁面：FW規則檢視 › 防火牆稽核啟動（/fwaudit/#/cpfwSchedule）
// 規格：系統知識/業務流程/FW規則檢視.md W03。
// 預期結果來源：操作說明「列表出現、狀態＝啟用中；任一必填空白存不了；排程通知關閉」。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { fwcall, SCHED, PATH, markFW, 刪稽核排程 } from '../../_api/FW規則檢視/_lib';

// 〔實測 2026-12-22〕「新增行程」視窗沒有「標題」欄：必填是 稽核事件（下拉）、稽核期間（日期區間）、稽核通知（天）、稽核次數；
// 描述選填，列表上會顯示，拿它放 QA-FLOW 標記找回這筆。兩個開關：「是否啟動」預設開、「排程通知」預設關。
// 以前的寫法：拿第一個文字框當標題（其實是稽核事件下拉的唯讀框，fill 等到逾時）、把所有開著的開關都關掉（關到的是「是否啟動」）。
// 已經有排程的稽核事件在下拉裡是停用的（一個事件只能一筆排程，畫面規則）；沒有空的事件就是前置資料不足。
test('W03 稽核啟動：畫面新增排程（通知關閉），列表出現啟用中', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const title = markFW('W03F');
  let createdId: number | null = null;

  try {
    await page.goto('/fwaudit/#/cpfwSchedule');
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: '新增' }).click();
    const dialog = page.locator('div.panel, .el-dialog').filter({ visible: true }).filter({ hasText: '新增行程' }).last();
    await expect(dialog, '彈出新增行程視窗').toBeVisible();
    const 欄 = (標籤: string) => dialog.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: 標籤 }) }).first();
    const saveBtn = dialog.getByRole('button', { name: '儲存', exact: true });

    // 必填空白按儲存：要被擋（出現必填提示、不送新增）
    let posted = false;
    const onReq = (q: import('@playwright/test').Request) => { if (q.url().includes('/fwauditstart-scheduler/') && q.method() === 'POST') posted = true; };
    page.on('request', onReq);
    await saveBtn.click();
    await expect(欄('稽核事件').locator('.el-form-item__error'), '稽核事件空白應提示必填').toBeVisible();
    expect(posted, '必填空白不應送出新增').toBe(false);
    page.off('request', onReq);

    // 稽核事件：選第一個還沒排程的（停用的不能選）
    await 欄('稽核事件').locator('.el-select').click();
    const 可選事件 = page.locator('.el-select-dropdown__item:visible:not(.is-disabled)');
    const 全部事件 = await page.locator('.el-select-dropdown__item:visible').allInnerTexts();
    expect(await 可選事件.count(), `前置資料不足：沒有還沒排程的稽核事件（現有 ${全部事件.join('、')} 都已有排程）`).toBeGreaterThan(0);
    await 可選事件.first().click();

    await 欄('描述').locator('input').fill(title);

    // 稽核期間：打開日期面板，選第一個可選日到它後面第 5 個
    await 欄('稽核期間').locator('input').first().click();
    const 日期 = page.locator('.el-date-range-picker:visible td.available:not(.disabled)');
    await 日期.first().click();
    await 日期.nth(5).click();
    await expect(欄('稽核期間').locator('input').first()).not.toHaveValue('');

    await 欄('稽核通知').locator('input').fill('7');
    await 欄('稽核次數').locator('input').fill('1');

    // 開關：是否啟動＝開、排程通知＝關（預設就是，確認一次）
    await expect(欄('是否啟動').locator('.el-switch'), '是否啟動應為開').toHaveClass(/is-checked/);
    await expect(欄('排程通知').locator('.el-switch'), '排程通知應為關').not.toHaveClass(/is-checked/);

    const postPromise = page.waitForResponse((r) => r.url().includes('/fwauditstart-scheduler/') && r.request().method() === 'POST');
    await saveBtn.click();
    const res = await postPromise;
    expect(res.status(), `新增排程：${await res.text()}`).toBe(201);
    createdId = (await res.json()).id;

    await expect(dialog).not.toBeVisible({ timeout: 15_000 });
    const row = page.locator('.el-table__body-wrapper tbody tr:visible').filter({ hasText: title });
    await expect(row, '列表中應出現新建立的排程').toBeVisible();
    await expect(row, '新排程狀態應為啟用中').toContainText('啟用中');
  } finally {
    if (createdId) {
      await 刪稽核排程(api, createdId);
    } else {
      // 送出了但沒拿到 id：用描述找回來清
      const listRes = await fwcall(api, 'GET', `${SCHED}?page=1&size=50`, undefined, PATH.防火牆稽核啟動);
      const items = listRes.json?.results ?? listRes.json ?? [];
      const match = items.find((x: any) => x.description === title || x.title === title);
      if (match?.id) await 刪稽核排程(api, match.id);
    }
  }
});
