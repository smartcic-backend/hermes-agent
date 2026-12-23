// 流程：IP配發：選填欄位全開｜代號：F38｜頁面：IP配發申請、IP配發許可｜不用：API
// F38 資產管理 › IP配發申請：選填欄位全開（畫面版）——附件、圖片、二級維運、說明、SwitchPort 都填，之後每個看得到的地方都要帶得出來。
// 規格：系統知識/業務流程/資產管理.md F38。規則來源：使用者 11-17「新的錯都沒測到」——F01 只填必填，SwitchPort 按鈕壞了沒人發現；
//   選填欄位填了，申請中 › 編輯、IP配發許可 › 審核、已配發 › 檢視 都要看得到（同 F37「內容要可以查看」）。
// 核可用 API（畫面核可在 F01 測過；這支只看選填欄位一路有沒有掉）。SwitchPort 回覆、內容按鈕在 F37。
import { test, expect, type Page, type Locator } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { Api, ADMIN, mark } from '../../_api/資產管理/_lib';
import { IP配發申請頁 } from '../../../../pom/pages/IP配發申請頁';
import { IP配發許可頁 } from '../../../../pom/pages/IP配發許可頁';
import { 讀表單 } from '../../../../pom/lib/讀表單';
import { 關收據 } from './_畫面共用';
import { 名稱, 同名 } from '../../../../pom/lib/同名';

const 原附件 = path.resolve(__dirname, '../../../_共用附件/test_pdf.pdf');
const 原圖片 = path.resolve(__dirname, '../../../_共用附件/test_pic.png');
// 每次換檔名：同檔名的附件第二次上傳後端回 400「…test_pdf.pdf exists」（11-17 實測，Notion 待核對），不換這支只會測到那個問題
const top = (p: Page) => p.locator('div.panel, .el-dialog, .el-drawer').filter({ visible: true }).last();
const 欄 = (scope: Locator, label: string) => scope.locator('.el-form-item').filter({ has: scope.page().locator('.el-form-item__label', { hasText: 名稱(label) }) }).first();

/** 二級維運：選第一個可選的人（一級維運那個人會被停用）；回傳選到的帳號 */
async function 選二級維運(page: Page): Promise<string> {
  await 欄(top(page), '二級維運').locator('.el-select').click();
  const opt = page.locator('.el-select-dropdown__item:not(.is-disabled)').filter({ visible: true }).first();
  const text = (await opt.innerText()).trim();
  await opt.click();
  await page.keyboard.press('Escape');
  return text.split('(')[0];
}

/** 關掉開著的視窗（Esc 關不掉 div.panel，11-17 實測留著擋住下一頁）：一層一層按「取消」 */
async function 關視窗(page: Page) {
  const 開著 = () => page.locator('div.panel, .el-dialog, .el-drawer').filter({ visible: true }).count();
  for (let i = 0; i < 4 && (await 開著()); i++) {
    const n = await 開著();
    await top(page).getByRole('button', { name: /^(取消|關閉)$/ }).filter({ visible: true }).last().click();
    // 取消有時會再問一次「確定離開？」之類
    const ask = page.locator('.el-message-box').filter({ visible: true });
    if (await ask.isVisible({ timeout: 800 }).catch(() => false)) await ask.getByRole('button', { name: /確定|確認/ }).click();
    await expect.poll(開著, { timeout: 5_000 }).toBeLessThan(n);
  }
}
/** 圖片上傳 欄位顯示縮圖、不顯示檔名（11-17 實測）：看 src 含檔名的 img */
const 縮圖 = (page: Page, 名: string) => top(page).locator(`img[src*="${名}"]`).first();

/** 視窗第二步明細表第一列：表頭→值 */
async function 明細第一列(page: Page): Promise<Record<string, string>> {
  const d = top(page);
  const heads = (await d.locator('.el-table__header-wrapper th').allInnerTexts()).map((s) => s.trim());
  const cells = (await d.locator('.el-table__body-wrapper tbody tr').first().locator('td').allInnerTexts()).map((s) => s.trim());
  // 表頭換成這支用的叫法（兩個版本：二級維運／第二負責人，pom/lib/同名.ts）
  return Object.fromEntries(heads.map((h, i) => [同名('二級維運', h) ? '二級維運' : h, cells[i] ?? '']).filter(([h]) => h));
}

test('IP配發申請 選填欄位全開：附件、圖片、二級維運、說明、SwitchPort 一路帶得出來', async ({ page }) => {
  test.setTimeout(420_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const m = mark('F38');
  const 說明 = m + '-IP說明', SP說明 = m + '-SP說明';
  let code = '';
  const stamp = Date.now().toString().slice(-8);
  const 附件 = test.info().outputPath(`QA-F38-${stamp}.pdf`), 圖片 = test.info().outputPath(`QA-F38-${stamp}.png`);
  fs.copyFileSync(原附件, 附件); fs.copyFileSync(原圖片, 圖片);
  const 附件名 = path.basename(附件);
  try {
    // 1. 申請：第一步 申請說明＋檔案＋圖片
    const 申請 = new IP配發申請頁(page);
    await 申請.開啟();
    await 申請.按頁面按鈕('新增');
    await 申請.填視窗('新增IP配發申請表', { 申請說明: m });
    await 欄(top(page), '檔案上傳').locator('input[type=file]').setInputFiles(附件);
    await 欄(top(page), '圖片上傳').locator('input[type=file]').setInputFiles(圖片);
    await expect(top(page).getByText(附件名).first(), '檔案上傳後列出檔名').toBeVisible({ timeout: 30_000 });
    await 申請.按視窗按鈕('新增IP配發申請表', '下一步');
    // 明細：必填＋二級維運、說明、SwitchPort
    await 申請.按視窗按鈕('新增IP配發申請表', '新增');
    await 申請.填視窗('（無標題）｜新增', {
      一級維運: ADMIN, 設計人員: ADMIN, Hostname: 'QA-F38-' + ip.split('.')[3], 作業系統: 'QA-SEED-Windows',
      系統名稱: m, 機房位置: 'QA-SEED-機房A', 設備類型: '實體設備', 系統用途: m, 說明,
    });
    const 二級 = await 選二級維運(page);
    await 申請.填視窗('（無標題）｜新增', { SwitchPort: 'true' });
    await 申請.填視窗('（無標題）｜新增', { 'Switch Port使用說明': SP說明 });
    await 申請.按視窗按鈕('（無標題）｜新增', '新增單筆');
    const sent = page.waitForResponse((r) => /\/ip-apply\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 60_000 });
    await 申請.按視窗按鈕('新增IP配發申請表', '送出申請');
    const res = await sent;
    expect(res.status(), '送出申請失敗').toBe(201);
    code = (await res.json()).ApplyCode;
    test.info().annotations.push({ type: '單號', description: code });
    await 關收據(申請, 'IP配發申請表單-<單號>');

    // 2. 後端：每個選填欄位都存了
    const doc = (await api.applyDoc(code)).json;
    const d = doc.details[0];
    expect.soft(doc.Attachment?.length, '後端 附件').toBeGreaterThan(0);
    expect.soft(doc.Pictures?.length, '後端 圖片').toBeGreaterThan(0);
    expect.soft(d.SecondAdminName, '後端 二級維運').toBe(二級);
    expect.soft(d.ApplyNotes, '後端 說明').toBe(說明);
    expect.soft(d.SwitchPort, '後端 SwitchPort').toBe(true);
    expect.soft(d.SwitchPortDesc, '後端 SwitchPort 說明').toBe(SP說明);

    // 3. 申請中 › 編輯：第一步看得到附件、圖片；明細編輯帶回二級維運、說明、SwitchPort
    await 申請.開啟();
    await 申請.篩選文字('申請序號', code);
    await 申請.列操作(code, '編輯');
    await expect.soft(top(page).getByText(附件名).first(), '編輯 第一步 看得到附件').toBeVisible({ timeout: 15_000 });
    await expect.soft(縮圖(page, path.basename(圖片)), '編輯 第一步 看得到圖片').toBeVisible({ timeout: 5_000 });
    await top(page).getByRole('button', { name: '下一步' }).click();
    expect.soft((await 明細第一列(page))['二級維運'] || '', '編輯 第二步 明細列 二級維運').toContain(二級);
    await top(page).locator('.el-table__body-wrapper tbody tr').first().locator('button:has(.el-icon-edit), i.el-icon-edit').first().click();
    await expect.poll(async () => (await 讀表單(top(page)))['Hostname'], { timeout: 15_000 }).toBeTruthy();
    const f = await 讀表單(top(page));
    expect.soft(f['說明'], '編輯 明細 說明').toBe(說明);
    expect.soft(f['SwitchPort'], '編輯 明細 SwitchPort').toBe('開');
    expect.soft(f['Switch Port使用說明'], '編輯 明細 SwitchPort 說明').toBe(SP說明);
    await expect.soft(欄(top(page), '二級維運'), '編輯 明細 二級維運').toContainText(二級);
    await 關視窗(page);

    // 4. IP配發許可 › 審核：第一步附件、圖片；第二步明細列 二級維運
    const 許可 = new IP配發許可頁(page);
    await 許可.開啟();
    await 許可.列操作(code, '審核');
    await expect.soft(top(page).getByText(附件名).first(), '審核 第一步 看得到附件').toBeVisible({ timeout: 15_000 });
    await expect.soft(縮圖(page, path.basename(圖片)), '審核 第一步 看得到圖片').toBeVisible({ timeout: 5_000 });
    await 許可.按視窗按鈕('IP配發申請', '下一步');
    expect.soft((await 明細第一列(page))['二級維運'] || '', '審核 第二步 二級維運').toContain(二級);
    await 關視窗(page);

    // 5. 核可（API）→ 已配發 › 檢視、IP 上的二級維運
    expect((await api.approveApply(code, ip)).status).toBeLessThan(300);
    const row = await api.waitAllotted(ip, true, 90_000);
    expect.soft(row.secondipuserlink__username__username ?? '', 'IP 上 二級維運').toBe(二級);
    await 申請.開啟();
    await 申請.切換分頁('已配發');
    await 申請.篩選文字('申請序號', code);
    await 申請.列操作(code, '檢視');
    await expect.soft(top(page).getByText(附件名).first(), '已配發 檢視 看得到附件').toBeVisible({ timeout: 15_000 });
    await expect.soft(縮圖(page, path.basename(圖片)), '已配發 檢視 看得到圖片').toBeVisible({ timeout: 5_000 });
    await top(page).getByRole('button', { name: '下一步' }).click();
    expect.soft((await 明細第一列(page))['二級維運'] || '', '已配發 檢視 二級維運').toContain(二級);
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
    if (code) await api.draw(code).catch(() => {});
  }
});
