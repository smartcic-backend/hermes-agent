// 流程：盤點：建立 → 確認／無法確認 → 統計｜代號：F26｜頁面：資產盤點建立、資產盤點統計、資產盤點確認
// F26 資產管理 › 資產盤點確認 › 批量確認（畫面版）。API 版在 _api/資產管理/06_盤點.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F26。確認、無法確認、統計頁比對已由 資產盤點/盤點數字.spec.ts 在畫面做，這支只補「批量確認」。
// 〔實測 11-05 probe（scripts/_wip/_probe_batch_check.mjs）〕表格左邊固定欄（table.fixedLeft）每列有勾選框；勾了之後上方多出
// 「確認已選項目」「已選項目回報無法確認」；按「確認已選項目」跳「提醒｜是否進行資產盤點確認？」→ 確認。
// 提醒裡一定會寫「Hostname 欄位空白，系統無法進行盤點確認，請先修改資產Hostname」——勾的列都有 Hostname 也一樣（11-05 實測兩次），
// 是固定提示、不是說勾到的有問題，不拿來斷言。前置的 3 顆還是都給 Hostname（照提示，空白的確認不了）。
// 批量要驗「沒勾的不會被確認」：3 顆勾 2 顆，第 3 顆當對照。
// 3 顆的 Hostname 改成這次專用的標記，用 Hostname 篩選剛好只剩這 3 列（freeIps 挑的不一定連號，用 IP 篩會篩出上百列）。
import { test, expect, type Page } from '@playwright/test';
import { Api, AM, PATH, ADMIN } from '../../_api/資產管理/_lib';
import { 建盤點, 刪盤點 } from './_畫面共用';
import { 資產盤點確認頁 } from '../../../../pom/pages/資產盤點確認頁';
// @ts-ignore —— .mjs 沒有型別宣告；跟探索器共用同一份配方
import { enterConfirmCheck, readCounts } from '../../../../pom/recipes/資產盤點.mjs';

/** 盤點確認頁選好盤點、移除一級維運篩選後，讀綠＋紅＝藍（沒有其他篩選，是整個盤點的數字） */
async function 進確認頁(page: Page, ctx: { name: string }) {
  await page.goto('about:blank');
  await page.goto('/assetsmanager/#/confirmCheck');
  const r = await enterConfirmCheck(page, ctx);
  expect(r.readonly, '自建的盤點期限還沒到，不應該是「只能查看」').toBe(false);
  return readCounts(page) as Promise<{ done: number; todo: number; total: number; text: string }>;
}

test('F26 盤點批量確認：勾 2 顆 → 確認已選項目 → 這 2 顆已確認、沒勾的不變，已盤點 +2', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const ips = await api.freeIps(3);
  expect((await api.allocate(ips, ADMIN)).status).toBe(201);
  const H = 'QAF26' + Date.now().toString(36).toUpperCase();
  const hosts = ['A', 'B', 'C'].map((x) => H + x);
  for (const [i, ip] of ips.entries()) {
    const row = await api.ip(ip);
    const body = { Hostname: hosts[i], Location: '', FunctionName: '', FunctionDescript: '', OsType: '', DeviceType: false, is_antivirus: false, Antivirus: '' };
    expect((await api.call('PATCH', `${AM}apply-detail/${row.ip_apply_detail_id}/`, body, PATH.明細變更)).status, `改 ${ip} 的 Hostname`).toBe(200);
  }
  const ctx = await 建盤點(api, H + '盤點');
  const record = async (ip: string) =>
    ((await api.get(`${AM}confirm-check-record/?page=1&size=10&request=${ctx.id}&ip__ip=${ip}`, PATH.盤點確認)).json?.results ?? []).find((r: any) => (r.ip__ip ?? r.ip) === ip);
  try {
    for (const ip of ips) expect(await record(ip), `${ip} 不在新盤點的資產清單`).toBeTruthy();
    const c0 = await 進確認頁(page, ctx);

    // 1. 用 Hostname 篩出這 3 列，勾前 2 顆
    await new 資產盤點確認頁(page).篩選文字('請輸入Hostname', H);
    const rows = page.locator('table.fixedLeft tbody tr');
    await expect(rows, `用 Hostname「${H}」篩選應剛好剩 3 列`).toHaveCount(3);
    for (const h of hosts.slice(0, 2)) await rows.filter({ hasText: h }).locator('.el-checkbox').click();

    // 2. 確認已選項目 → 提醒 → 確認
    await page.getByRole('button', { name: '確認已選項目' }).click();
    const box = page.locator('.el-message-box').filter({ visible: true });
    await expect(box).toContainText('是否進行資產盤點確認');
    const sent = page.waitForResponse((r) => r.url().includes('/confirm-check-record/batch-check/') && r.request().method() === 'POST', { timeout: 30_000 });
    await box.getByRole('button', { name: '確認', exact: true }).click();
    expect((await sent).status(), '批量確認失敗').toBeLessThan(300);

    // 3. 勾的 2 顆已確認、沒勾的那顆沒有（可能背景處理，最多等 60 秒）
    await expect.poll(async () => Promise.all(ips.map(async (ip) => !!(await record(ip))?.check_confirm)), { timeout: 60_000, intervals: [2000], message: '勾的 2 顆要變已確認、沒勾的不變' })
      .toEqual([true, true, false]);

    // 4. 重新進確認頁（沒有 Hostname 篩選）：已盤點 +2、總數不變、綠＋紅＝藍
    const c1 = await 進確認頁(page, ctx);
    expect(c1.total, '批量確認不會改變資產總數').toBe(c0.total);
    expect(c1.done, `批量確認 2 顆後已盤點要 +2（${c0.text} → ${c1.text}）`).toBe(c0.done + 2);
    expect(c1.done + c1.todo, `批量確認後：${c1.text}`).toBe(c1.total);
  } finally {
    await 刪盤點(api, ctx.id).catch(() => {});
    await api.easyRevoke(ips).catch(() => {});
  }
});
