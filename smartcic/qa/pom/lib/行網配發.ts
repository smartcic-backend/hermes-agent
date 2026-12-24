// IPAM行動網路管理 › 行動網路配發：新增配發表單（一般／直接／內部）的畫面動作。手寫（11-20），這裡不放 expect 斷言以外的業務判斷。
// 〔實測 11-20 probe〕表單是 div.panel：上方「一般配發／直接配發／內部配發」切換；網段群組、NE 區域、PGW、APN 是 el-form-item 下拉；
//   外部網路 .poolBlock.publicIp、內部網路 .poolBlock.privateIp：各有 Pool 下拉 → 「/28」或「其他CIDR」下拉選大小 → 網段卡片 .ipsBlock[value="<網段>"]；
//   備註 placeholder「備註說明」；按鈕「確認」→ POST /ipamapi/ipam/mappings/batch_create/。
// 下拉選項是非同步載入（common-configs 等），後端限流時會短暫是空的：打開後等到有文字的選項才點。
import { expect, type Page, type Locator, type Response } from '@playwright/test';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
export const 配發表單 = (p: Page): Locator => p.locator('div.panel:visible, .el-dialog:visible, .el-drawer:visible').last();
const 選項 = (p: Page) => p.locator('.el-select-dropdown__item:visible');

/** 打開下拉、等到選項有字（空的就關掉稍後再開），點文字完全相同的那項 */
export async function 下拉選(p: Page, select: Locator, 值: string | RegExp) {
  const re = typeof 值 === 'string' ? new RegExp('^\\s*' + esc(值) + '\\s*$') : 值;
  await expect.poll(async () => {
    if (!(await 選項(p).first().isVisible().catch(() => false))) await select.click();
    await 選項(p).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    const n = await 選項(p).filter({ hasText: re }).count();
    if (!n) { await p.keyboard.press('Escape'); await p.waitForTimeout(2000); } // 選項還沒載入：關掉等一下再開（等資料，不是等畫面）
    return n;
  }, { timeout: 60_000, message: `下拉選不到 ${值}` }).toBeGreaterThan(0);
  await 選項(p).filter({ hasText: re }).first().click();
  await expect(p.locator('.el-select-dropdown:visible'), '選完下拉應收起').toHaveCount(0);
}

/** 下拉目前所有選項文字（讀完關掉）；等到選項載入 */
export async function 讀下拉(p: Page, select: Locator): Promise<string[]> {
  let t: string[] = [];
  await expect.poll(async () => {
    if (!(await 選項(p).first().isVisible().catch(() => false))) await select.click();
    await 選項(p).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    t = (await 選項(p).allInnerTexts()).map((s) => s.trim()).filter(Boolean);
    if (!t.length) { await p.keyboard.press('Escape'); await p.waitForTimeout(2000); }
    return t.length;
  }, { timeout: 60_000 }).toBeGreaterThan(0);
  await p.keyboard.press('Escape');
  await expect(p.locator('.el-select-dropdown:visible')).toHaveCount(0);
  return t;
}

export const 欄位下拉 = (p: Page, label: string): Locator =>
  配發表單(p).locator('.el-form-item:visible')
    .filter({ has: p.locator('.el-form-item__label', { hasText: new RegExp('^[\\s*]*' + esc(label) + '[\\s：:]*$') }) })
    .first().locator('.el-select').first();

export async function 開行網配發頁(p: Page) {
  const done = p.waitForResponse((r) => r.url().includes('/ipamapi/ipam/mappings/') && r.request().method() === 'GET', { timeout: 60_000 });
  await p.goto('about:blank');
  await p.goto('/ipamMobile/#/mobileAllocate/v4'); // 12-24 起不寫 /v4 會開到 IP v6
  await done;
  await expect(p.locator('.mainContent button:visible').filter({ hasText: /新增配發/ }).first()).toBeVisible();
}

/** 新增配發 → 切到指定頁籤 → 填網段群組／NE 區域／PGW／APN */
export async function 開新增配發(p: Page, 頁籤: '一般配發' | '直接配發' | '內部配發', v: { 網段群組: string; NE區域: string; PGW: string; APN?: string }) {
  await p.locator('.mainContent button:visible').filter({ hasText: /新增配發/ }).first().click();
  await expect(配發表單(p), '應打開新增配發表單').toBeVisible();
  await 配發表單(p).getByText(頁籤, { exact: true }).first().click();
  await 下拉選(p, 欄位下拉(p, '網段群組'), v.網段群組);
  await 下拉選(p, 欄位下拉(p, 'NE 區域'), v.NE區域);
  await 下拉選(p, 欄位下拉(p, 'PGW'), v.PGW);
  if (v.APN) await 下拉選(p, 欄位下拉(p, 'APN'), v.APN);
}

/** 外部（publicIp）或內部（privateIp）區塊：選 Pool（選項開頭是 pool 網段）→ 選大小 → 點網段卡片 */
export async function 選網段(p: Page, 區塊: '外部' | '內部', pool: string, cidr: number, 網段: string) {
  const blk = 配發表單(p).locator(區塊 === '外部' ? '.poolBlock.publicIp' : '.poolBlock.privateIp');
  const sels = blk.locator('.poolSelectSection .el-select');
  await 下拉選(p, sels.first(), new RegExp('^\\s*' + esc(pool)));
  const 預設 = blk.locator('.customRadio', { hasText: new RegExp(`^\\s*/${cidr}\\s*$`) });
  if (await 預設.count()) await 預設.first().click();
  else await 下拉選(p, sels.nth(1), new RegExp(`^\\s*/?${cidr}\\s*$`));
  const 卡片 = blk.locator(`.ipsBlock[value="${網段}"]`);
  await expect(卡片, `${區塊}網路應列出可配的 ${網段}`).toBeVisible({ timeout: 30_000 });
  await 卡片.click();
}

/** 填備註 → 確認；回傳 batch_create 的回應（沒送出就 null） */
export async function 送出配發(p: Page, 備註: string): Promise<Response | null> {
  await 配發表單(p).locator('input[placeholder="備註說明"]').fill(備註);
  const 送出 = p.waitForResponse((r) => /\/ipamapi\/ipam\/mappings\/batch_create\//.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 }).catch(() => null);
  await 配發表單(p).getByRole('button', { name: /^確認$/ }).last().click();
  return 送出;
}

/** 列表上含 text 的那一列 */
export const 配發列 = (p: Page, text: string) => p.locator('.mainContent .el-table__body tr.el-table__row').filter({ hasText: text }).first();

/** 列上「釋回」→ 填原因 → 確認。不用 force 點：表格還在重畫時會點空（12-24 P12、P19） */
export async function 畫面釋回(p: Page, 網段: string, 原因: string) {
  await 開行網配發頁(p);
  await 配發列(p, 網段).locator('.icon-recycle').first().click();
  const 確認框 = p.locator('.el-message-box:visible, .el-dialog:visible').last();
  await expect(確認框.getByText('釋回確認'), '應跳出釋回確認框').toBeVisible();
  await 確認框.locator('input, textarea').first().fill(原因).catch(() => {});
  await 確認框.getByRole('button', { name: /^(確認|確定)$/ }).last().click();
  await expect(確認框, '按確認後釋回確認框應關閉').toBeHidden();
}
