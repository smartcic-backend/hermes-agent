// 流程：報表排程批量刪除｜代號：F40｜頁面：查詢與報表
// 流程：查詢與報表 → 報表排程管理：新增 3 筆 → 勾 2 筆刪除已選 → 刪剩下那筆｜代號：F40｜頁面：查詢與報表、報表排程管理
// F40 資產管理 › 查詢與報表 → 報表排程管理：設條件新增 3 筆報表 → 勾前 2 筆「刪除已選」→ 刪剩下那筆（畫面版）。
// API 版在 _api/資產管理/22_報表排程批量刪除.api.spec.ts。規格：系統知識/業務流程/資產管理.md F40（使用者工單描述）＋ F36 操作說明
// 「可勾選多筆資料後，一次對勾選的項目進行刪除已選操作」。條件／新增視窗的點法同 F25；勾選刪除用 pom/lib/批量刪除.ts。
import { test, expect, type Page } from '../../../fixtures';
import { Api, ADMIN, mark } from '../../_api/資產管理/_lib';
import { 報表排程管理頁 } from '../../../../pom/pages/報表排程管理頁';
import { 勾選後批量刪除 } from '../../../../pom/lib/批量刪除';

const API = '/esmanageapi/celery/send-mail/';
const P_TASK = '/assetsManager/IpStatusFilterTask';

async function 填報表(page: Page, dlg: ReturnType<報表排程管理頁['視窗']>, 名稱: string) {
  const item = (label: string) => dlg.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: new RegExp(`^\\s*\\*?\\s*${label}`) }) }).first();
  await item('名稱').locator('input').first().fill(名稱);
  await item('主旨').locator('input').first().fill(名稱);
  await item('收件者').locator('.el-select').first().click();
  await page.keyboard.type('qa_ipam_mobile');
  const opt = page.locator('.el-select-dropdown__item').filter({ visible: true }).first();
  if (await opt.isVisible({ timeout: 5_000 }).catch(() => false)) await opt.click(); else await page.keyboard.press('Enter');
  await dlg.locator('.el-form-item__label').first().click();
}

test('F40 查詢與報表 → 報表排程管理：新增 3 筆 → 勾 2 筆刪除已選 → 沒勾的還在 → 刪剩下那筆', async ({ page }) => {
  test.setTimeout(420_000);
  const api = await Api.as(page);
  const m = mark('F40UI');
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN, m, `${m}-H`)).status).toBe(201);
  const ids: number[] = [];
  const status = async (id: number) => (await api.get(`${API}${id}/`, P_TASK)).status;
  const mine = async () => ((await api.get(`${API}?ordering=`, P_TASK)).json as any[]).filter((x) => x.title.startsWith(m));
  try {
    // 1. 查詢與報表：設 Hostname 條件，連新增 3 筆報表
    for (const x of 'ABC') {
      await page.goto('about:blank');
      await page.goto('/assetsmanager/#/assetsManager/IpStatusFilter');
      await page.getByRole('button', { name: '搜尋條件' }).click();
      await page.getByText('請選擇參數名稱', { exact: true }).click();
      await page.getByRole('option', { name: 'Hostname', exact: true }).click();
      await page.getByText('請選擇運算子', { exact: true }).click();
      await page.getByText('包含', { exact: true }).click();
      await page.getByRole('textbox', { name: '請輸入字串' }).fill(`${m}-H`);
      await page.getByRole('button', { name: '搜尋', exact: true }).click();
      await expect(page.locator('#IpStatusFilter').getByText(/共\s*1\s*列/).first(), '條件應只查到自己那顆').toBeVisible({ timeout: 60_000 });
      await page.getByRole('button', { name: /新增報表/ }).filter({ visible: true }).first().click();
      const dlg = page.locator('div.panel, .el-dialog').filter({ visible: true }).filter({ has: page.getByRole('button', { name: '儲存' }) }).last();
      await 填報表(page, dlg, `${m}${x}`);
      const w = page.waitForResponse((r) => r.url().includes(API) && r.request().method() === 'POST', { timeout: 30_000 });
      await dlg.getByRole('button', { name: '儲存' }).click();
      const res = await w;
      expect(res.status(), `新增報表 ${x}：${(await res.text()).slice(0, 300)}`).toBeLessThan(300);
      ids.push((await res.json()).id);
    }
    expect(await mine(), '應有 3 筆').toHaveLength(3);

    // 2. 報表排程管理：mark 篩選 → 勾前 2 筆 → 刪除已選 → 確認
    const r = await 勾選後批量刪除(page, { url: '/assetsmanager/#/assetsManager/IpStatusFilterTask', 關鍵字欄: '關鍵字', 標記: m, 勾: [`${m}A`, `${m}B`] });
    expect(r.確認文字, '要先跳確認').toContain('確認刪除');
    expect(r.訊息, '刪除後要有成功訊息').toContain('成功');
    await expect.poll(async () => Promise.all(ids.map(status)), { timeout: 30_000, message: '勾的 2 筆 404、沒勾的第 3 筆 200' }).toEqual([404, 404, 200]);
    await expect(r.rows.filter({ hasText: `${m}C` })).toHaveCount(1);
    for (const x of 'AB') await expect(r.rows.filter({ hasText: `${m}${x}` }), `${m}${x} 還在列表`).toHaveCount(0);

    // 3. 畫面刪掉剩下那筆
    const 排程頁 = new 報表排程管理頁(page);
    await 排程頁.關鍵字搜尋(m);
    const w = page.waitForResponse((rr) => rr.url().includes(API) && rr.request().method() === 'DELETE', { timeout: 30_000 });
    await page.locator('.el-table__row').filter({ hasText: `${m}C` }).first().locator('button:has(.el-icon-delete)').click();
    await 排程頁.按視窗按鈕('提醒｜刪除', '確認');
    expect((await w).status()).toBeLessThan(300);
    await expect.poll(async () => (await mine()).length, { message: '清理後 3 筆都不留' }).toBe(0);
  } finally {
    for (const id of ids) if ((await status(id)) === 200) await api.call('DELETE', `${API}${id}/`, undefined, P_TASK).catch(() => {});
    await api.easyRevoke([ip]).catch(() => {});
  }
});
