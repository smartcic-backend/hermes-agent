// 流程：IP回收：預回收｜代號：F09｜頁面：IP回收申請
// F09 資產管理 › IP回收申請：預回收（畫面版，也是 IP回收 的「選填欄位全開」——回收表單唯一的選填是 預回收＋預回收時間）。
// API 版：_api/資產管理/10_鎖情境.api.spec.ts「預回收申請中（IP 被鎖）」。
// 規格：系統知識/業務流程/資產管理.md F09。規則：使用者 11-03 送出預回收就鎖住 IP；使用者 11-17 選填欄位填了每個看得到的地方都要帶得出來。
// 核可後何時真的回收待問開發，這支不核可，只看到審核視窗為止。
import { test, expect, type Page } from '@playwright/test';
import { Api, PATH, ADMIN, mark } from '../../_api/資產管理/_lib';
import { IP回收申請頁 } from '../../../../pom/pages/IP回收申請頁';
import { IP回收許可頁 } from '../../../../pom/pages/IP回收許可頁';
import { 選回收IP } from '../../../../pom/lib/回收IP';
import { 讀表單 } from '../../../../pom/lib/讀表單';
import { 關收據 } from './_畫面共用';

const top = (p: Page) => p.locator('div.panel, .el-dialog, .el-drawer').filter({ visible: true }).last();
const 日 = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });

test('IP回收 預回收：開預回收＋時間 → 送出，IP 被鎖；編輯、審核都看得到預回收和時間', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  const 時間 = 日(new Date(Date.now() + 7 * 86400e3));
  let code = '';
  try {
    // 1. 新增：預回收 開、時間 7 天後、申請說明、選 IP → 確認送出
    const 申請 = new IP回收申請頁(page);
    await 申請.開啟();
    await 申請.按頁面按鈕('新增');
    await 申請.填視窗('新增IP回收表單', { 申請說明: mark('F09畫面'), 預回收: 'true' });
    await 申請.填視窗('新增IP回收表單', { 預回收時間: 時間 });
    await 選回收IP(page, [ip]);
    const sent = page.waitForResponse((r) => /\/ip-revoke\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 60_000 });
    await 申請.按視窗按鈕('新增IP回收表單', '確認送出');
    const res = await sent;
    const body = await res.json().catch(() => ({}));
    expect(res.status(), JSON.stringify(body)).toBe(201);
    code = body.RevokeCode;
    test.info().annotations.push({ type: '單號', description: code });
    await 關收據(申請, 'IP回收申請-<單號>');

    // 2. 後端：預回收、時間有存；IP 仍已配發、被這張單鎖住
    const doc = (await api.revokeDoc(code)).json;
    expect.soft(doc.pre_revoke_mode, '後端 預回收').toBe(true);
    expect.soft(String(doc.pre_revoke_time || ''), '後端 預回收時間').toContain(時間);
    const row = await api.ip(ip);
    expect.soft(row.allotted, '預回收申請中 IP 仍已配發').toBe(true);
    expect.soft(row.locked_by, `預回收申請中 IP 被 ${code} 鎖住`).toBe(code);

    // 3. 申請中 › 編輯：預回收 開、時間帶回來
    await 申請.開啟();
    await 申請.篩選文字('申請序號', code);
    await 申請.列操作(code, '編輯');
    await expect.poll(async () => (await 讀表單(top(page)))['預回收'], { timeout: 15_000, message: '編輯視窗 預回收 沒有打開' }).toBe('開');
    expect.soft(String((await 讀表單(top(page)))['預回收時間'] || ''), '編輯視窗 預回收時間').toContain(時間);
    await top(page).getByRole('button', { name: /^(取消|關閉)$/ }).filter({ visible: true }).last().click();
    await expect(top(page)).toHaveCount(0, { timeout: 10_000 });

    // 4. IP回收許可 › 回收申請 › 審核：看得到預回收和時間
    const 許可 = new IP回收許可頁(page);
    await 許可.開啟();
    await 許可.篩選文字('申請序號', code);
    await 許可.列操作(code, '審核');
    const f = await 讀表單(top(page));
    test.info().annotations.push({ type: '審核視窗欄位', description: JSON.stringify(f) });
    expect.soft(f['預回收'], '審核視窗 預回收').toBe('開');
    expect.soft(String(f['預回收時間'] || ''), '審核視窗 預回收時間').toContain(時間);
  } finally {
    if (code) await api.draw(code, PATH.回收申請).catch(() => {});
    await api.easyRevoke([ip]).catch(() => {});
  }
});
