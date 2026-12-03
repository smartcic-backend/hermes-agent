// 流程：資產負責人變更：選填欄位全開（一級、二級、設計人員都換）｜代號：F10b｜頁面：資產負責人變更
// F10b 資產管理 › 資產負責人變更：選填欄位全開（畫面版）——一級維運、二級維運、設計人員三格都換人。F10 只換一級。
// 規格：系統知識/業務流程/資產管理.md F10b。規則：F10 規格「二級變更只換二級、一級不動」；使用者 11-17 選填欄位填了每個看得到的地方都要帶得出來。
// 選人用 pom/lib/選負責人.ts。新負責人：一級 qa_no_ipam（EMP）、二級 qa_ipam_mobile、設計人員 qa_no_ipam（seed_basicsetting 建的 QA 帳號）。
import { test, expect, type Page } from '@playwright/test';
import { Api, PATH, ADMIN, EMP, mark } from '../../_api/資產管理/_lib';
import { 資產負責人變更頁 } from '../../../../pom/pages/資產負責人變更頁';
import { 資產負責人核可頁 } from '../../../../pom/pages/資產負責人核可頁';
import { 搜負責人變更IP, 選新負責人 } from '../../../../pom/lib/選負責人';
import { 關收據, 收據開著 } from './_畫面共用';

const 二級人 = 'qa_ipam_mobile';
const top = (p: Page) => p.locator('div.panel, .el-dialog, .el-drawer').filter({ visible: true }).last();
/** 視窗裡含這顆 IP 的那一列：文字＋輸入框的值（編輯視窗的新負責人放在 input 裡，innerText 讀不到；11-17 實測） */
async function 列文字(page: Page, ip: string) {
  const tr = top(page).locator('tr').filter({ has: page.getByText(ip, { exact: true }) }).first();
  await tr.waitFor({ timeout: 15_000 }).catch(() => {});
  return tr.evaluate((e) => `${(e as HTMLElement).innerText} ${[...e.querySelectorAll('input')].map((i) => (i as HTMLInputElement).value).join(' ')}`.replace(/\s+/g, ' ')).catch(() => '');
}

test('資產負責人變更 選填全開：一級、二級、設計人員都換，申請中編輯／審核／變更完成檢視都看得到，核可後三個都換掉', async ({ page }) => {
  test.setTimeout(360_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  let code = '';
  try {
    const 申請 = new 資產負責人變更頁(page);
    await 申請.開啟();
    await 申請.按頁面按鈕('新增');
    await 申請.填視窗('新增資產一級維運變更表單', { 申請說明: mark('F10b畫面') });
    await 搜負責人變更IP(page, ip);
    await 選新負責人(page, ip, '新一級維運', EMP);
    await 選新負責人(page, ip, '新二級維運', 二級人);
    await 選新負責人(page, ip, '新設計人員', EMP);
    const sent = page.waitForResponse((r) => /\/ip-admin-swap\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 60_000 });
    await 申請.按視窗按鈕('新增資產一級維運變更表單', '送出申請');
    const res = await sent;
    const body = await res.json().catch(() => ({}));
    expect(res.status(), JSON.stringify(body)).toBe(201);
    code = body.SwapCode;
    test.info().annotations.push({ type: '單號', description: code });
    test.info().annotations.push({ type: '送出的 SwapDetail', description: JSON.stringify(body.SwapDetail) });
    await 關收據(申請, '資產一級維運變更表單-<單號>');

    // 後端：三個角色都在單子上
    const to = (role: string) => (body.SwapDetail || []).find((x: any) => x.SwapTarget === ip && x.SwapRole === role)?.SwapTo;
    expect.soft(to('first'), '單子 新一級維運').toBe(EMP);
    expect.soft(to('second'), '單子 新二級維運').toBe(二級人);
    expect.soft((body.SwapDetail || []).filter((x: any) => x.SwapTarget === ip).length, '單子上這顆 IP 的變更筆數（一級、二級、設計人員）').toBe(3);

    // 申請中 › 編輯：這顆 IP 那列看得到三個新的人
    await 申請.開啟();
    await 申請.篩選文字('申請序號', code);
    await 申請.列操作(code, '編輯');
    const 編輯列 = await 列文字(page, ip);
    test.info().annotations.push({ type: '編輯列', description: 編輯列 });
    expect.soft(編輯列, '編輯 新一級維運').toContain(EMP);
    expect.soft(編輯列, '編輯 新二級維運').toContain(二級人);
    await top(page).getByRole('button', { name: /^(取消|關閉)$/ }).filter({ visible: true }).last().click();
    await expect(top(page)).toHaveCount(0, { timeout: 10_000 });

    // 資產負責人核可 › 變更申請 › 審核：看得到三個新的人 → 核可
    const 核可 = new 資產負責人核可頁(page);
    await 核可.開啟();
    await 核可.篩選文字('申請序號', code);
    await 核可.列操作(code, '審核');
    const 審核列 = await 列文字(page, ip);
    test.info().annotations.push({ type: '審核列', description: 審核列 });
    expect.soft(審核列, '審核 新一級維運').toContain(EMP);
    expect.soft(審核列, '審核 新二級維運').toContain(二級人);
    await 核可.按視窗按鈕('資產一級維運變更申請', '確認核可');
    await 核可.填視窗('提醒｜確認核可', { 核可說明: mark('F10b核可') });
    const done = page.waitForResponse((r) => /admin-swap-ips\//.test(r.url()) && r.request().method() === 'POST', { timeout: 60_000 });
    await 核可.按視窗按鈕('提醒｜確認核可', '核可');
    expect((await done).status(), '核可送出失敗').toBeLessThan(300);

    // 核可後 IP：三個都換掉
    await expect.poll(async () => (await api.ip(ip)).firstipuserlink__username__username, { timeout: 30_000, message: '核可後一級維運' }).toBe(EMP);
    const row = await api.ip(ip);
    expect.soft(row.secondipuserlink__username__username ?? '', '核可後二級維運').toBe(二級人);
    // 設計人員在 designipuserlink（applydetail__design_username 是原配發單上的，不會跟著變更，11-17 實測）
    expect.soft(row.designipuserlink__username__username ?? '', '核可後設計人員').toBe(EMP);
    test.info().annotations.push({ type: '核可後 IP', description: JSON.stringify(Object.fromEntries(Object.entries(row).filter(([k]) => /user|design/i.test(k)))) });

    // 變更完成 › 檢視：看得到三個新的人
    if (await 收據開著(核可, '資產一級維運變更表單-<單號>')) await 關收據(申請, '資產一級維運變更表單-<單號>');
    await 核可.開啟();
    await 核可.切換分頁('變更完成');
    await 核可.篩選文字('申請序號', code);
    await 核可.列操作(code, '檢視');
    const 檢視列 = await 列文字(page, ip);
    test.info().annotations.push({ type: '檢視列', description: 檢視列 });
    expect.soft(檢視列, '變更完成檢視 新一級維運').toContain(EMP);
    expect.soft(檢視列, '變更完成檢視 新二級維運').toContain(二級人);
  } finally {
    if (code) await api.draw(code, PATH.變更申請).catch(() => {});
    await api.easyRevoke([ip]).catch(() => {});
  }
});
