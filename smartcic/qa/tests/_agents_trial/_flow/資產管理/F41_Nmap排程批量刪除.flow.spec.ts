// F41 資產管理 › Scan 參數、Nmap Scan 排程：建參數 → 新增 3 筆排程 → 勾前 2 筆「刪除已選」→ 刪剩下那筆（畫面版）。
// API 版在 _api/資產管理/23_Nmap排程批量刪除.api.spec.ts。規格：系統知識/業務流程/資產管理.md F41（使用者工單描述）＋ F36 操作說明。
// 新增參數／排程的點法同 F31；勾選刪除用 pom/lib/批量刪除.ts。
import { test, expect } from '../../../fixtures';
import { Api, AM, mark, 排程 } from '../../_api/資產管理/_lib';
import { Scan_參數頁 } from '../../../../pom/pages/Scan 參數頁';
import { Nmap_Scan_排程頁 } from '../../../../pom/pages/Nmap Scan 排程頁';
import { 勾選後批量刪除 } from '../../../../pom/lib/批量刪除';
import { 選Scan參數, 選掃瞄範圍 } from './_畫面共用';

const P_PARAM = '/scan/parameter';

test('F41 Nmap Scan 排程：新增 3 筆 → 勾 2 筆刪除已選 → 沒勾的還在 → 刪剩下那筆 → 清參數', async ({ page }) => {
  test.setTimeout(420_000);
  const api = await Api.as(page);
  const m = mark('F41UI');
  const A = 排程.nmap.api;
  const path = 排程.nmap.path;
  const status = async (id: number) => (await api.get(`${A}${id}/`, path)).status;
  const mine = async () => {
    const r = (await api.get(`${A}?size=1000&search=${m}`, path)).json;
    return ((Array.isArray(r) ? r : r?.results ?? []) as any[]).filter((x) => String(x.title).startsWith(m));
  };
  const ids: number[] = [];
  let paramId: number | undefined;
  const 參數頁 = new Scan_參數頁(page);
  const nmap頁 = new Nmap_Scan_排程頁(page);
  try {
    // 1. Scan 參數 › 新增
    await 參數頁.開啟();
    await 參數頁.按頁面按鈕('新增');
    const pd = 參數頁.視窗('新增scanParameter');
    await pd.getByRole('textbox', { name: '* 名稱 ：' }).fill(m);
    const nmapInput = pd.getByRole('textbox', { name: '* Nmap ：' });
    await nmapInput.click();
    await nmapInput.fill('');
    await nmapInput.pressSequentially('-sn', { delay: 50 });
    await nmapInput.evaluate((el: HTMLInputElement) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.blur(); });
    const sug = page.locator('.el-autocomplete-suggestion li, .el-select-dropdown__item').filter({ visible: true });
    if (await sug.count() > 0) await sug.first().click();
    await pd.getByRole('textbox', { name: '描述 ：' }).fill(m);
    const pw = page.waitForResponse((r) => r.url().includes('/scan-parameter/') && r.request().method() === 'POST', { timeout: 30_000 });
    await 參數頁.按視窗按鈕('新增scanParameter', '儲存');
    const pres = await pw;
    expect(pres.status(), `新增 Scan 參數：${(await pres.text()).slice(0, 300)}`).toBeLessThan(300);
    paramId = (await pres.json()).id;

    // 2. Nmap Scan 排程 › 新增 3 筆（掃描模式選剛建的參數）
    for (const x of 'ABC') {
      const t = `${m}${x}`;
      await nmap頁.開啟();
      await nmap頁.按頁面按鈕('新增');
      const dlg = nmap頁.視窗('新增 scan 排程');
      await dlg.getByRole('textbox', { name: '* 名稱 ：' }).fill(t);
      await dlg.getByRole('textbox', { name: '描述 ：' }).fill(t);
      // 掃描模式 custom → 掃描參數選剛建的；掃瞄範圍穿梭框選種子網段（_畫面共用.ts，同 F31，11-26 重測）
      await 選Scan參數(page, dlg, m);
      await 選掃瞄範圍(page, dlg);
      const w = page.waitForResponse((r) => r.url().includes('/celery/nmap-result-stored/') && r.request().method() === 'POST', { timeout: 30_000 });
      await dlg.getByRole('button', { name: '儲存' }).click();
      const res = await w;
      expect(res.status(), `新增排程 ${x}：${(await res.text()).slice(0, 300)}`).toBeLessThan(300);
      ids.push((await res.json()).id);
    }
    expect(await mine(), '應有 3 筆').toHaveLength(3);

    // 3. mark 篩選 → 勾前 2 筆 → 刪除已選 → 確認
    const r = await 勾選後批量刪除(page, { url: '/assetsmanager/#/scan/ScanTask', 關鍵字欄: '關鍵字', 標記: m, 勾: [`${m}A`, `${m}B`] });
    expect(r.確認文字, '要先跳確認').toContain('確認刪除');
    expect(r.訊息, '刪除後要有成功訊息').toContain('成功');
    await expect.poll(async () => Promise.all(ids.map(status)), { timeout: 30_000, message: '勾的 2 筆 404、沒勾的第 3 筆 200' }).toEqual([404, 404, 200]);
    await expect(r.rows.filter({ hasText: `${m}C` })).toHaveCount(1);
    for (const x of 'AB') await expect(r.rows.filter({ hasText: `${m}${x}` }), `${m}${x} 不該還在列表`).toHaveCount(0);

    // 4. 畫面刪掉剩下那筆
    const w = page.waitForResponse((rr) => rr.url().includes('/celery/nmap-result-stored/') && rr.request().method() === 'DELETE', { timeout: 30_000 });
    await page.locator('.el-table__row').filter({ hasText: `${m}C` }).first().locator('.el-icon-delete').first().click();
    await nmap頁.按視窗按鈕('提醒｜刪除', '確認');
    expect((await w).status()).toBeLessThan(300);
    await expect.poll(async () => (await mine()).length, { message: '清理後 3 筆都不留' }).toBe(0);

    // 5. 清 Scan 參數
    await 參數頁.開啟();
    const dw = page.waitForResponse((rr) => rr.url().includes('/scan-parameter/') && rr.request().method() === 'DELETE', { timeout: 30_000 });
    await page.locator('.el-table__row').filter({ hasText: m }).first().locator('.el-icon-delete').first().click();
    await 參數頁.按視窗按鈕('提醒｜刪除', '確認');
    expect((await dw).status()).toBeLessThan(300);
    paramId = undefined;
  } finally {
    for (const id of ids) if ((await status(id)) === 200) await api.call('DELETE', `${A}${id}/`, undefined, path).catch(() => {});
    if (paramId) await api.call('DELETE', `${AM}scan-parameter/${paramId}/`, undefined, P_PARAM).catch(() => {});
  }
});
