// 流程：查詢與報表 → 報表排程管理｜代號：F25｜頁面：查詢與報表
// F25 資產管理 › 查詢與報表 → 報表排程管理（畫面版）。API 版在 _api/資產管理/19_查詢與報表排程.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F25：設條件（Hostname＝自己那顆）→ 新增報表 → 報表排程管理 搜名稱 → 暫停 → 啟動 → 複製（新的一筆、原本的不變）→ 刪除。
// 搜尋條件的點法同 tests/_agents_trial/查詢與報表/Hostname篩選.spec.ts；報表排程管理的列操作、視窗用頁面物件。
// 前置（指派一顆、Hostname 帶 mark）與兜底清理用 API。
import { test, expect, type Page } from '../../../fixtures';
import { Api, ADMIN, mark } from '../../_api/資產管理/_lib';
import { 報表排程管理頁 } from '../../../../pom/pages/報表排程管理頁';

const API = '/esmanageapi/celery/send-mail/';
const P_TASK = '/assetsManager/IpStatusFilterTask';
const 寫入 = (page: Page, method: string) => page.waitForResponse((r) => r.url().includes(API) && r.request().method() === method, { timeout: 30_000 });

/** 新增／複製視窗：填名稱、主旨（複製時收件者已帶入）→ 儲存 */
async function 填報表(page: Page, dlg: ReturnType<報表排程管理頁['視窗']>, 名稱: string, 收件者: boolean) {
  const item = (label: string) => dlg.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: new RegExp(`^\\s*\\*?\\s*${label}`) }) }).first();
  await item('名稱').locator('input').first().fill(名稱);
  await item('主旨').locator('input').first().fill(名稱);
  if (收件者) {
    await item('收件者').locator('.el-select').first().click();
    await page.keyboard.type('qa_ipam_mobile');
    const opt = page.locator('.el-select-dropdown__item').filter({ visible: true }).first();
    if (await opt.isVisible({ timeout: 5_000 }).catch(() => false)) await opt.click(); else await page.keyboard.press('Enter');
    await dlg.locator('.el-form-item__label').first().click(); // 收下拉
  }
}

test('F25 查詢與報表：Hostname 條件 → 新增報表 → 報表排程管理 暫停／啟動 → 複製 → 刪除', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const m = mark('F25UI');
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN, m, `${m}-H`)).status).toBe(201);
  const ids: number[] = [];
  try {
    // 1. 查詢與報表：搜尋條件 Hostname 包含 mark → 只剩自己那顆
    await page.goto('about:blank'); // 前置停在 /assetsmanager/（只到 commit），直接改 hash 偶爾整頁沒載入（11-20 第 2 次卡在找不到「搜尋條件」）
    await page.goto('/assetsmanager/#/assetsManager/IpStatusFilter');
    await page.getByRole('button', { name: '搜尋條件' }).click();
    await page.getByText('請選擇參數名稱', { exact: true }).click();
    await page.getByRole('option', { name: 'Hostname', exact: true }).click();
    await page.getByText('請選擇運算子', { exact: true }).click();
    await page.getByText('包含', { exact: true }).click();
    await page.getByRole('textbox', { name: '請輸入字串' }).fill(`${m}-H`);
    await page.getByRole('button', { name: '搜尋', exact: true }).click();
    await expect(page.locator('#IpStatusFilter').getByText(/共\s*1\s*列/).first(), '條件應只查到自己那顆').toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('cell', { name: ip, exact: true }).first()).toBeVisible();

    // 2. 新增報表 → 填名稱、主旨、收件者 → 儲存
    await page.getByRole('button', { name: /新增報表/ }).filter({ visible: true }).first().click();
    const 排程頁 = new 報表排程管理頁(page);
    const dlg = page.locator('div.panel, .el-dialog').filter({ visible: true }).filter({ has: page.getByRole('button', { name: '儲存' }) }).last();
    await 填報表(page, dlg, m, true);
    let w = 寫入(page, 'POST');
    await dlg.getByRole('button', { name: '儲存' }).click();
    let res = await w;
    expect(res.status(), `新增報表：${(await res.text()).slice(0, 300)}`).toBeLessThan(300);
    const created = await res.json();
    ids.push(created.id);
    expect(created.query_body, '報表沒有帶上查詢條件').toContain(`${m}-H`);

    // 3. 報表排程管理：搜得到 → 暫停 → 啟動
    await 排程頁.開啟();
    await 排程頁.關鍵字搜尋(m);
    await expect(page.locator('.el-table__row').filter({ hasText: m }), '報表排程管理找不到剛新增的報表').toHaveCount(1, { timeout: 30_000 });
    for (const [動作, 狀態] of [['暫停', 'disabled'], ['啟動', 'active']] as const) {
      w = 寫入(page, 'PATCH');
      await page.locator('.el-table__row').filter({ hasText: m }).locator(`button:has(.${動作 === '暫停' ? 'el-icon-video-pause' : 'el-icon-video-play'})`).click();
      const box = page.locator('.el-message-box').filter({ visible: true });
      if (await box.isVisible({ timeout: 2_000 }).catch(() => false)) await box.getByRole('button', { name: /確認|確定/ }).click();
      expect((await w).status(), `${動作}失敗`).toBeLessThan(300);
      await expect.poll(async () => (await api.get(`${API}${ids[0]}/`, P_TASK)).json.status, { message: `${動作}後狀態` }).toBe(狀態);
    }

    // 4. 複製：視窗帶入原設定 → 改名稱 → 儲存
    const orig = (await api.get(`${API}${ids[0]}/`, P_TASK)).json;
    await 排程頁.列操作(m, '複製');
    const cdlg = 排程頁.視窗('新增報表排程');
    await expect(cdlg.locator('input').first(), '複製視窗應帶入原名稱').toHaveValue(m);
    await 填報表(page, cdlg, `${m}-複製`, false);
    w = 寫入(page, 'POST');
    await cdlg.getByRole('button', { name: '儲存' }).click();
    res = await w;
    expect(res.status(), `複製：${(await res.text()).slice(0, 300)}`).toBeLessThan(300);
    const copied = await res.json();
    ids.push(copied.id);
    expect(copied.query_body, '複製出來的條件不一樣').toBe(orig.query_body);
    const still = (await api.get(`${API}${ids[0]}/`, P_TASK)).json;
    expect(still.title, '複製後原本那筆被改到').toBe(m);
    expect(still.updated_at).toBe(orig.updated_at);

    // 5. 畫面刪除兩筆
    for (const name of [`${m}-複製`, m]) {
      await 排程頁.開啟();
      await 排程頁.關鍵字搜尋(name);
      w = 寫入(page, 'DELETE');
      await page.locator('.el-table__row').filter({ has: page.getByRole('cell', { name, exact: true }) }).first().locator('button:has(.el-icon-delete)').click();
      await 排程頁.按視窗按鈕('提醒｜刪除', '確認');
      expect((await w).status(), `刪除 ${name}`).toBeLessThan(300);
    }
    expect(((await api.get(`${API}?ordering=`, P_TASK)).json as any[]).filter((x) => x.title.startsWith(m)), '刪除後還在').toHaveLength(0);
    ids.length = 0;
  } finally {
    for (const id of ids) await api.call('DELETE', `${API}${id}/`, undefined, P_TASK).catch(() => {});
    await api.easyRevoke([ip]).catch(() => {});
  }
});
