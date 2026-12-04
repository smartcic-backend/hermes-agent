// 流程：IP配發：申請帶 SwitchPort → 核可回覆 → 查看｜代號：F37｜頁面：IP配發申請、IP配發許可
// F37 資產管理 › IP配發申請 → IP配發許可：申請帶 SwitchPort（畫面版）。API 版在 _api/資產管理/16_SwitchPort.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F37。
// 規則來源：使用者 11-17——配發許可 › 配發申請 的「配發回覆」要能填；配發完成、配發退回 的 SwitchPort「內容」要能查看。
// 實測（11-17 .89）：SwitchPort 開關只在 設備類型＝實體設備 時出現；配發回覆、內容 兩顆按鈕點了沒反應
//   → 缺陷 Notion「資產管理_IP配發許可_SwitchPort配發回覆與內容按鈕點了沒反應」、GitHub issue #703。
// 後三支斷言寫正確行為、標 test.fail：缺陷還在＝綠；修好會變紅→拿掉 test.fail（架構 §9、D22）。
import { test, expect, type Page } from '@playwright/test';
import { Api, AM, PATH, ADMIN, SEED_NET, mark } from '../../_api/資產管理/_lib';
import { IP配發申請頁 } from '../../../../pom/pages/IP配發申請頁';
import { IP配發許可頁 } from '../../../../pom/pages/IP配發許可頁';
import { 單筆配發, 確認配發 } from '../../../../pom/lib/配發IP';
import { 讀表單 } from '../../../../pom/lib/讀表單';
import { 關收據 } from './_畫面共用';

const 缺陷 = '待核對缺陷（Notion「資產管理_IP配發許可_SwitchPort配發回覆與內容按鈕點了沒反應」、issue #703）';
/** SwitchPort「配發回覆／內容」跳出的框（前端自寫 div.dialog，11-24 實測） */
const SP框 = (p: Page) => p.locator('div.dialog').filter({ has: p.getByRole('heading', { name: 'SwitchPort 申請需求' }) }).filter({ visible: true }).last();
const top = (p: Page) => p.locator('div.panel, .el-dialog, .el-drawer').filter({ visible: true }).last();
const 明細列 = (p: Page) => top(p).locator('.el-table__body-wrapper tbody tr').first();

/** API 建一張帶 SwitchPort 的配發申請（前置用；畫面申請在第一支測） */
async function 建SP單(api: Api, m: string, host: string) {
  const detail = { IP: true, IPDesc: '', SwitchPort: true, SwitchPortDesc: m + '-SP說明', Hostname: host, Location: 'QA-SEED-機房A', FunctionName: 'QA-系統名稱',
    FunctionDescript: 'QA-系統用途', OsType: 'QA-SEED-Windows', DeviceType: false, AdminName: ADMIN, SecondAdminName: '', ApplyNotes: '', design_username: ADMIN };
  const r = await api.post(`${AM}ip-apply/`, { details: [detail], ApplyName: ADMIN, ApplyReason: m, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '' }, PATH.配發申請);
  expect(r.status, r.text).toBe(201);
  return r.json.ApplyCode as string;
}

test('畫面申請 打開 SwitchPort：送出有存、申請中 › 編輯 帶得回來', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const m = mark('F37畫面');
  const 說明 = m + '-SP說明';
  let code = '';
  try {
    const 申請 = new IP配發申請頁(page);
    await 申請.開啟();
    await 申請.按頁面按鈕('新增');
    await 申請.填視窗('新增IP配發申請表', { 申請說明: m });
    await 申請.按視窗按鈕('新增IP配發申請表', '下一步');
    await 申請.按視窗按鈕('新增IP配發申請表', '新增');
    await 申請.填視窗('（無標題）｜新增', {
      一級維運: ADMIN, 設計人員: ADMIN, Hostname: 'QA-F37-UI', 作業系統: 'QA-SEED-Windows',
      系統名稱: m, 機房位置: 'QA-SEED-機房A', 設備類型: '實體設備', 系統用途: m,
    });
    await 申請.填視窗('（無標題）｜新增', { SwitchPort: 'true' });
    await 申請.填視窗('（無標題）｜新增', { 'Switch Port使用說明': 說明 });
    await 申請.按視窗按鈕('（無標題）｜新增', '新增單筆');
    const sent = page.waitForResponse((r) => /\/ip-apply\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 60_000 });
    await 申請.按視窗按鈕('新增IP配發申請表', '送出申請');
    const res = await sent;
    expect(res.status(), '送出申請失敗').toBe(201);
    code = (await res.json()).ApplyCode;
    test.info().annotations.push({ type: '單號', description: code });
    await 關收據(申請, 'IP配發申請表單-<單號>');

    const d = (await api.applyDoc(code)).json.details[0];
    expect.soft(d.SwitchPort, '後端 SwitchPort').toBe(true);
    expect.soft(d.SwitchPortDesc, '後端 SwitchPort 使用說明').toBe(說明);

    // 申請中 › 編輯 → 下一步 → 明細列 編輯：SwitchPort 開、說明帶回來
    await 申請.開啟();
    await 申請.篩選文字('申請序號', code);
    await 申請.列操作(code, '編輯');
    await top(page).getByRole('button', { name: '下一步' }).click();
    await 明細列(page).locator('button:has(.el-icon-edit), i.el-icon-edit').first().click();
    await expect.poll(async () => (await 讀表單(top(page)))['SwitchPort'], { timeout: 15_000, message: '編輯視窗 SwitchPort 沒有打開' }).toBe('開');
    expect.soft((await 讀表單(top(page)))['Switch Port使用說明'], '編輯視窗 SwitchPort 使用說明').toBe(說明);
  } finally {
    if (code) await api.draw(code).catch(() => {});
  }
});

test('IP配發許可 › 配發申請 › 審核：點「配發回覆」可以填管理者回覆', async ({ page }) => {
  // 11-24 .89 v26.10.00 實測：按鈕有反應了（框是自寫的 div.dialog，不是 el-dialog），拿掉 test.fail
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const code = await 建SP單(api, mark('F37回覆'), 'QA-F37-' + ip.split('.')[3]);
  test.info().annotations.push({ type: '單號', description: code });
  let allotted = false;
  try {
    const 許可 = new IP配發許可頁(page);
    await 許可.開啟();
    await 許可.列操作(code, '審核');
    await 許可.按視窗按鈕('IP配發申請', '下一步');
    await 單筆配發(page, 0, `${SEED_NET}.0`, ip.split('.')[3]);
    await 明細列(page).getByRole('button', { name: '配發回覆' }).click();
    // 正確行為：跳出可以輸入回覆的框
    const 回覆框 = SP框(page).locator('textarea:not([disabled])').first();
    await expect(回覆框, '點「配發回覆」沒有出現可以輸入的框').toBeVisible({ timeout: 10_000 });
    await expect(SP框(page).locator('textarea[disabled]').first(), '配發回覆框沒帶出申請說明').toHaveValue(/-SP說明$/);
    const 回覆 = mark('F37畫面回覆');
    await 回覆框.fill(回覆);
    await expect(SP框(page).getByRole('button', { name: '確定' }), '填了回覆「確定」還不能按').toBeEnabled();
    // 11-24 使用者：畫面填完回覆、送出配發後再點開看要顯示得出來
    await SP框(page).getByRole('button', { name: '確定' }).click();
    await expect(SP框(page), '按確定後回覆框沒關').toBeHidden();
    await 確認配發(page, mark('F37畫面核可'));
    allotted = true;
    const row = await api.waitAllotted(ip, true, 90_000);
    const d = (await api.applyDoc(code)).json.details[0];
    expect.soft(d.SwitchPortAdminDesc, '後端：畫面填的配發回覆沒存進單子').toBe(回覆);
    expect.soft(row.applydetail__SwitchPortAdminDesc, '後端：IP 上沒有配發回覆').toBe(回覆);
    // 配發完成 › 檢視 → 下一步 → 內容：看得到申請說明和剛填的回覆
    await page.keyboard.press('Escape').catch(() => {});
    await 許可.開啟();
    await 許可.切換分頁('配發完成');
    await 許可.篩選文字('申請序號', code);
    await 許可.列操作(code, '檢視');
    await top(page).getByRole('button', { name: '下一步' }).click();
    await 明細列(page).getByRole('button', { name: '內容' }).click();
    await expect(SP框(page).locator('textarea').nth(0), '配發完成 › 內容 看不到申請說明').toHaveValue(/-SP說明$/, { timeout: 10_000 });
    await expect(SP框(page).locator('textarea').nth(1), '配發完成 › 內容 看不到畫面填的配發回覆').toHaveValue(回覆);
  } finally {
    if (allotted) await api.easyRevoke([ip]).catch(() => {});
    else await api.draw(code).catch(() => {});
  }
});

for (const 分頁 of ['配發完成', '配發退回'] as const) {
  test(`IP配發許可 › ${分頁} › 檢視：點 SwitchPort「內容」看得到申請說明${分頁 === '配發完成' ? '和配發回覆' : ''}`, async ({ page }) => {
    // 11-24 .89 實測：「內容」有反應了，拿掉 test.fail；說明、回覆放在 textarea 的值裡，用 toHaveValue 讀
    test.setTimeout(300_000);
    const api = await Api.as(page);
    const m = mark('F37' + 分頁);
    const [ip] = 分頁 === '配發完成' ? await api.freeIps(1) : ['192.0.2.0'];
    const code = await 建SP單(api, m, 'QA-F37-VIEW');
    test.info().annotations.push({ type: '單號', description: code });
    const 回覆 = m + '-SP回覆';
    try {
      if (分頁 === '配發完成') {
        const doc = (await api.applyDoc(code)).json;
        const now = new Date();
        const ok = await api.post(`${AM}network-ip-status-update/allocate-ips/`, {
          ...doc, ApplyStatus: 'approve', AllocateTime: new Date(now.getTime() - 6e4 * now.getTimezoneOffset()), AllocateName: ADMIN, ApplyCode: code, approve_reason: m,
          details: doc.details.map((x: any) => ({ ...x, IPAddress: ip, Mask: '255.255.255.0', Gateway: ip.split('.').slice(0, 3).join('.') + '.1', SwitchPortAdminDesc: 回覆 })),
        }, PATH.配發許可);
        expect(ok.status, ok.text).toBeLessThan(300);
        await api.waitAllotted(ip, true, 90_000);
      } else {
        expect((await api.cancel(code, m)).status).toBeLessThan(300);
      }
      const 許可 = new IP配發許可頁(page);
      await 許可.開啟();
      await 許可.切換分頁(分頁);
      await 許可.篩選文字('申請序號', code);
      await 許可.列操作(code, '檢視');
      await top(page).getByRole('button', { name: '下一步' }).click();
      await 明細列(page).getByRole('button', { name: '內容' }).click();
      await expect(SP框(page).locator('textarea').nth(0), '看不到 SwitchPort 使用說明').toHaveValue(m + '-SP說明', { timeout: 10_000 });
      if (分頁 === '配發完成') await expect(SP框(page).locator('textarea').nth(1), '看不到配發回覆').toHaveValue(回覆);
    } finally {
      if (分頁 === '配發完成') await api.easyRevoke([ip]).catch(() => {});
    }
  });
}
