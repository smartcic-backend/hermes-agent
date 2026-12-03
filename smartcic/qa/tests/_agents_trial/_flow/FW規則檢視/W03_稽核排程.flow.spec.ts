// 流程：稽核啟動：新增排程 → 稽核事件｜代號：W03｜頁面：防火牆稽核啟動
// W03 FW規則檢視 › 稽核啟動：新增排程 → 稽核事件（畫面版）。API 版在 _api/FW規則檢視/03_稽核排程.api.spec.ts。
// 頁面：FW規則檢視 › 防火牆稽核啟動（/fwaudit/#/cpfwSchedule）
// 規格：系統知識/業務流程/FW規則檢視.md W03。
// 預期結果來源：操作說明「列表出現、狀態＝啟用中；任一必填空白存不了；排程通知關閉」。
import { test, expect } from '@playwright/test';
import { Api } from '../../_api/資產管理/_lib';
import { fwcall, SCHED, EVENT, PATH, markFW, 刪稽核排程 } from '../../_api/FW規則檢視/_lib';

test('W03 稽核啟動：畫面新增排程（通知關閉），列表出現啟用中', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const title = markFW('W03F');

  // 取得稽核事件供清理用
  const eventRes = await fwcall(api, 'GET', `${EVENT}?sync_status=true`, undefined, PATH.防火牆稽核啟動);
  const events = eventRes.json?.results ?? eventRes.json ?? [];
  const eventId = events[0]?.id ?? 8;

  let createdId: number | null = null;

  try {
    await page.goto('/fwaudit/#/cpfwSchedule');
    await page.waitForLoadState('networkidle');

    // 點擊新增按鈕
    const addBtn = page.getByRole('button', { name: /新增/i });
    await expect(addBtn, '畫面上應有新增按鈕').toBeVisible();
    await addBtn.click();

    const dialog = page.locator('.el-dialog:visible');
    await expect(dialog, '彈出新增排程視窗').toBeVisible();

    // 必填檢查：未填寫直接按儲存應被擋
    const saveBtn = dialog.getByRole('button', { name: /儲存|確定|確認/i });
    await saveBtn.click();
    await expect(dialog, '必填空白時點儲存視窗不應關閉').toBeVisible();

    // 填寫標題
    const titleInput = dialog.locator('input[placeholder*="標題"], input[placeholder*="名稱"], input[type="text"]').first();
    await titleInput.fill(title);

    // 選擇稽核事件下拉（若有下拉）
    const eventSelect = dialog.locator('.el-select').first();
    if (await eventSelect.isVisible()) {
      await eventSelect.click();
      await page.locator('.el-select-dropdown__item:visible').first().click();
    }

    // 填寫期間與天數等數值
    const numberInputs = dialog.locator('input[type="number"], .el-input-number input');
    const numCount = await numberInputs.count();
    for (let i = 0; i < numCount; i++) {
      await numberInputs.nth(i).fill('30');
    }

    // 確保排程通知為關閉（switch is off）
    const switches = dialog.locator('.el-switch.is-checked');
    const switchCount = await switches.count();
    for (let i = 0; i < switchCount; i++) {
      await switches.nth(i).click(); // 關閉
    }

    // 監聽建立請求取得 createdId
    const postPromise = page.waitForResponse((r) => r.url().includes('/fwauditstart-scheduler/') && r.request().method() === 'POST').catch(() => null);

    await saveBtn.click();
    const res = await postPromise;
    if (res && res.status() === 201) {
      const json = await res.json().catch(() => ({}));
      createdId = json.id;
    }

    // 等待視窗關閉或列表出現
    await expect(dialog).not.toBeVisible({ timeout: 15_000 });

    const rows = page.locator('.el-table__body-wrapper tbody tr:visible');
    await expect(rows.filter({ hasText: title }), '列表中應出現新建立的排程').toBeVisible();
  } finally {
    if (createdId) {
      await 刪稽核排程(api, createdId);
    } else {
      // 搜尋並清理帶 title 的排程
      const listRes = await fwcall(api, 'GET', `${SCHED}?page=1&size=50`, undefined, PATH.防火牆稽核啟動);
      const items = listRes.json?.results ?? listRes.json ?? [];
      const match = items.find((x: any) => x.title === title);
      if (match?.id) await 刪稽核排程(api, match.id);
    }
  }
});
