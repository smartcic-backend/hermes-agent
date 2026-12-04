// 流程：盤點複製、歷次盤點｜代號：F29｜頁面：資產盤點確認
// F29 資產管理 › 資產盤點建立 › 複製 → 資產盤點確認（畫面版）。API 版在 _api/資產管理/06_盤點.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F29。預期來源：操作說明「複製盤點後重新產生清單，全部未盤點；歷次盤點選原盤點紀錄還在」。
// 〔實測 11-20 probe〕原盤點那列按「複製」→ 改名稱 → 儲存 → 等 build_status=success → 新盤點確認頁此 IP 未確認（「確認」按鈕可按）
//   打開「歷次盤點」視窗看得到原盤點確認紀錄（有確認者 admin、確認時間）。
import { test, expect, type Page } from '../../../fixtures';
import { Api, AM, PATH, ADMIN } from '../../_api/資產管理/_lib';
import { 建盤點, 刪盤點 } from './_畫面共用';
import { 資產盤點確認頁 } from '../../../../pom/pages/資產盤點確認頁';
import { 資產盤點建立頁 } from '../../../../pom/pages/資產盤點建立頁';
// @ts-ignore —— .mjs 沒有型別宣告；跟探索器共用同一份配方
import { enterConfirmCheck } from '../../../../pom/recipes/資產盤點.mjs';

async function 進確認頁(page: Page, name: string) {
  await page.goto('about:blank');
  await page.goto('/assetsmanager/#/confirmCheck');
  const r = await enterConfirmCheck(page, { name });
  expect(r.readonly, '自建的盤點期限還沒到，不應該是「只能查看」').toBe(false);
}

/** Hostname 篩到剩一列，回傳那一列的按鈕 */
async function 只剩(page: Page, host: string) {
  await new 資產盤點確認頁(page).篩選文字('請輸入Hostname', host);
  await expect(page.locator('table.fixedLeft tbody tr'), `Hostname「${host}」應剛好 1 列`).toHaveCount(1);
  return (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
}

async function 準備(api: Api, n: number, H: string) {
  const ips = await api.freeIps(n);
  expect((await api.allocate(ips, ADMIN, H, H)).status).toBe(201);
  return ips.map((ip) => ({ ip, host: H + ip.split('.')[3] }));
}

/** 打開歷次盤點，回傳每一列（欄名 → 值） */
async function 歷次(page: Page, btn: (n: string) => any, ip: string) {
  const 回來 = page.waitForResponse((r) => r.url().includes('/confirm-check-record/') && r.url().includes(`ip__ip=${ip}`), { timeout: 15_000 });
  await btn('歷次盤點').click();
  const dlg = page.getByRole('dialog', { name: `歷史盤點紀錄-${ip}` });
  await expect(dlg).toBeVisible({ timeout: 15_000 });
  await 回來;
  const heads = (await dlg.locator('.el-table__header th').allInnerTexts()).map((s) => s.trim());
  const rows: Record<string, string>[] = [];
  for (const tr of await dlg.locator('.el-table__body tr').all()) {
    const cells = (await tr.locator('td').allInnerTexts()).map((s) => s.trim());
    if (cells.length > 1) rows.push(Object.fromEntries(heads.map((h, i) => [h, cells[i] ?? ''])));
  }
  await dlg.getByRole('button', { name: /關閉此對話框|Close|取消/ }).first().click().catch(() => page.keyboard.press('Escape'));
  return rows;
}

/** A 盤點那一列：盤點名稱對得上就用它；名稱欄是空的就用「有確認時間」那列 */
function A那列(rows: Record<string, string>[], A: string, ip: string) {
  const byName = rows.find((r) => r['盤點名稱'] === A);
  if (!byName) {
    test.info().annotations.push({ type: '已知問題', description: `${ip} 歷次盤點的「盤點名稱」欄為空（同 F26b）` });
  }
  const row = byName ?? rows.find((r) => /\d{4}[-/]\d{2}[-/]\d{2}/.test(r['確認時間'] ?? ''));
  expect(row, `${ip} 在別的盤點打開歷次盤點，看不到 A 盤點的確認紀錄（${JSON.stringify(rows).slice(0, 300)}）`).toBeTruthy();
  return row!;
}

test('F29 盤點複製：畫面複製 → 新盤點這顆未確認；原盤點的確認還在（歷次盤點看得到）', async ({ page }) => {
  test.setTimeout(400_000);
  const api = await Api.as(page);
  const H = 'QAF29' + Date.now().toString(36).toUpperCase();
  const [x] = await 準備(api, 1, H);
  const ctx = await 建盤點(api, H + '盤點');
  const 新名 = H + '複製';
  let copyId = 0;
  try {
    const rec = async (ip: string, id: number) => ((await api.get(`${AM}confirm-check-record/?ip__ip=${ip}`, PATH.盤點確認)).json as any[]).find((r) => r.request_id === id);
    expect((await api.post(`${AM}confirm-check-record/check/${(await rec(x.ip, ctx.id)).id}/`, {}, PATH.盤點確認)).status).toBeLessThan(300);

    // 1. 資產盤點建立 › 原盤點那列「複製」→ 改名稱 → 儲存
    const p = new 資產盤點建立頁(page);
    await p.開啟();
    await p.列操作(ctx.name, '複製');
    const dlg = page.locator('.el-dialog, div.panel').filter({ visible: true }).filter({ has: page.getByRole('button', { name: '儲存' }) }).last();
    const title = dlg.getByRole('textbox').first();
    await expect(title, '複製視窗應帶入原盤點名稱').toHaveValue(new RegExp(ctx.name));
    await title.fill(新名);
    const sent = page.waitForResponse((r) => r.url().includes('/celery/asset-confirm-request/') && r.request().method() === 'POST', { timeout: 30_000 });
    await dlg.getByRole('button', { name: '儲存' }).click();
    const res = await sent;
    expect(res.status(), `複製失敗：${(await res.text()).slice(0, 200)}`).toBeLessThan(300);
    copyId = (await res.json()).id;
    await expect.poll(async () => (await api.get(`/assetsmanagerapi/celery/asset-confirm-request/${copyId}/`, PATH.盤點建立)).json?.build_status, { timeout: 120_000, intervals: [2000] }).toBe('success');

    // 2. 新盤點：這顆在、而且未確認（畫面上「確認」按得下去）
    await 進確認頁(page, 新名);
    const btn = await 只剩(page, x.host);
    await expect(btn('確認'), '新盤點這顆應該還沒確認').toBeEnabled();

    // 3. 在新盤點打開歷次盤點：原盤點那筆確認還在
    const 原 = A那列(await 歷次(page, btn, x.ip), ctx.name, x.ip);
    expect(原['確認者'], `原盤點的確認紀錄不見了（${JSON.stringify(原)}）`).toContain(ADMIN);
    expect((await rec(x.ip, copyId))?.check_confirm, '新盤點帶了原盤點的確認').toBe(false);
  } finally {
    if (copyId) await 刪盤點(api, copyId).catch(() => {});
    await 刪盤點(api, ctx.id).catch(() => {});
    await api.easyRevoke([x.ip]).catch(() => {});
  }
});
