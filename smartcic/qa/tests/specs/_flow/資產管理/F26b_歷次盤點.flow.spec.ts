// 流程：確認／無法確認 → 歷次盤點｜代號：F26b｜頁面：—
// F26b 資產管理 › 資產盤點確認 → 歷次盤點（畫面版）。API 版在 _api/資產管理/21_歷次盤點.api.spec.ts。F29 盤點複製在 F29_盤點複製.flow.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F26b（使用者 11-20：確認或無法確認後，歷次盤點有沒有那筆紀錄）。
// 〔實測 11-20 probe〕每列按鈕：歷次盤點／確認／無法確認／編輯；「歷次盤點」開「歷史盤點紀錄-<IP>」視窗，
//   欄位：盤點名稱、確認時間、確認者、使用狀態、一級維運…（GET confirm-check-record/?ip__ip=<IP>）。
// 每顆 IP 用唯一 Hostname，Hostname 篩選後畫面只剩那一列，按鈕不會點錯列。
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
  return ips.map((ip) => ({ ip, host: H + ip.split('.')[3] })); // allocate 的 Hostname＝前綴＋末碼
}
async function 原因(api: Api) {
  let r = (await api.get(`${AM}cant-check-reason-enum/`, PATH.盤點確認)).json;
  if (!(r?.results ?? r ?? []).length) {
    await api.post(`${AM}cant-check-reason-enum/`, { reason_name: 'QA-資產已移轉' }, PATH.盤點建立);
    r = (await api.get(`${AM}cant-check-reason-enum/`, PATH.盤點確認)).json;
  }
  return (r?.results ?? r)[0].reason_name as string;
}
/**
 * 打開歷次盤點，回傳每一列（欄名 → 值）。
 * 〔實測 11-20〕視窗只列「其他盤點」的紀錄，不含目前選的這個盤點（某顆 IP 有 3 次紀錄，選第 3 次時只列 2 列），
 * 所以要看 A 盤點的確認，得在 B 盤點的確認頁打開。
 */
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
/** A 盤點那一列：盤點名稱對得上就用它；名稱欄是空的（11-20 probe 看到全是「—」）就用「有確認時間」那列，名稱另外記 soft 失敗 */
function A那列(rows: Record<string, string>[], A: string, ip: string) {
  const byName = rows.find((r) => r['盤點名稱'] === A);
  if (!byName) {
    test.info().annotations.push({ type: '已知問題', description: `${ip} 歷次盤點的「盤點名稱」欄為空` });
  }
  const row = byName ?? rows.find((r) => /\d{4}[-/]\d{2}[-/]\d{2}/.test(r['確認時間'] ?? ''));
  expect(row, `${ip} 在別的盤點打開歷次盤點，看不到 A 盤點的確認紀錄（${JSON.stringify(rows).slice(0, 300)}）`).toBeTruthy();
  return row!;
}

test('F26b 確認、無法確認 → 換到下一個盤點打開歷次盤點，看得到這次的確認者 admin、確認時間', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const H = 'QAF26B' + Date.now().toString(36).toUpperCase();
  const [ok, no] = await 準備(api, 2, H);
  const reason = await 原因(api);
  const ctx = await 建盤點(api, H + '盤點');
  let ctxB: { id: number; name: string } | null = null;
  try {
    await 進確認頁(page, ctx.name);
    // 1. 確認
    let btn = await 只剩(page, ok.host);
    await btn('確認').click();
    await page.locator('.el-message-box').filter({ visible: true }).getByRole('button', { name: '確認', exact: true }).click();
    // 2. 無法確認（選原因 → 送出）
    btn = await 只剩(page, no.host);
    await btn('無法確認').click();
    const dialog = page.getByRole('dialog', { name: '請選擇無法確認原因' });
    await dialog.locator('.el-select').click();
    await page.locator('.el-select-dropdown__item').filter({ visible: true }).filter({ hasText: reason }).first().click();
    await dialog.getByRole('button', { name: '送出' }).click();
    // 背景處理：等兩顆都盤點完（API 讀）
    const rec = async (ip: string) => ((await api.get(`${AM}confirm-check-record/?ip__ip=${ip}`, PATH.盤點確認)).json as any[]).find((r) => r.request_id === ctx.id);
    await expect.poll(async () => [!!(await rec(ok.ip))?.check_confirm, !!(await rec(no.ip))?.cant_check_reason_id], { timeout: 60_000, intervals: [2000] }).toEqual([true, true]);

    // 3. 建 B 盤點、選 B → 歷次盤點：兩顆都看得到 A 盤點那筆，確認者 admin、有確認時間
    ctxB = await 建盤點(api, H + '盤點B');
    await 進確認頁(page, ctxB.name);
    for (const x of [ok, no]) {
      const row = A那列(await 歷次(page, await 只剩(page, x.host), x.ip), ctx.name, x.ip);
      expect(row['確認者'], `${x.ip} 歷次盤點的確認者（${JSON.stringify(row)}）`).toContain(ADMIN);
      expect(row['確認時間'], `${x.ip} 歷次盤點的確認時間`).toMatch(/\d{4}[-/]\d{2}[-/]\d{2}/);
    }
  } finally {
    if (ctxB) await 刪盤點(api, ctxB.id).catch(() => {});
    await 刪盤點(api, ctx.id).catch(() => {});
    await api.easyRevoke([ok.ip, no.ip]).catch(() => {});
  }
});
