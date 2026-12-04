// 流程：行網系統設定 → Private Pool｜代號：P21｜頁面：IPAM行網系統設定、IPAM行網IP Pool管理｜模組：IPAM行動網路管理
// P21 行網系統設定 → Private Pool — IPAM行動網路管理 › 系統設定 → IP Pool管理 › Private Pool（畫面版）。API 版 _api/IPAM/05_行網設定與編輯.api.spec.ts（P21）。
// 規格：系統知識/業務流程/IPAM.md P21（系統設定新增網段群組 QA-FLOW → Private Pool 左側清單出現；清理刪掉）；業務規則問題 #12（新增後馬上出現）。
// 〔實測 11-24 probe〕系統設定預設在「網段群組」：新增資料 → 對話框「項目」「備註」→ 確定（POST /assetsmanagerapi/syscodes/ {value, description, parent:<網段群組 id>…}）；
//   列上刪除＝.el-icon-delete → 確認框 → DELETE syscodes/<id>/。Private Pool 左側清單是每個網段群組一塊（名稱＋已配發%）。
// 不建網段，只建群組。
import { test, expect, type Page } from '@playwright/test';
import { Ipam, rows } from '../../_api/IPAM/_lib';

const SYS = '/assetsmanagerapi/syscodes/';
const 對話框 = (p: Page) => p.locator('.el-dialog:visible').last();
async function 開設定(p: Page) {
  const done = p.waitForResponse((r) => /syscodes\/\?parent=\d+/.test(r.url()), { timeout: 60_000 });
  await p.goto('about:blank');
  await p.goto('/ipamMobile/#/mobileSetting');
  await done;
  await expect(p.locator('.mainContent button:visible').filter({ hasText: /新增資料/ }).first()).toBeVisible();
}
async function 開Private(p: Page) {
  await p.goto('about:blank');
  await p.goto('/ipamMobile/#/pool');
  const done = p.waitForResponse((r) => r.url().includes('/private-ip-pool/ipv4/'), { timeout: 60_000 });
  await p.getByText('Private Pool', { exact: true }).first().click();
  await done;
}
async function 清殘留(api: Ipam) {
  for (const x of rows((await api.get(`${SYS}?sys_table=ipam_mapping&sys_column=IP_TABLE_NAME&size=200`)).json).filter((x) => String(x.value).startsWith('QA-FLOW-P21')))
    await api.call('DELETE', `${SYS}${x.id}/`);
}

test('P21 行網系統設定 新增網段群組 → IP Pool管理 › Private Pool 左側清單出現 → 刪掉後消失', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Ipam.as(page);
  await 清殘留(api);
  const 名 = `QA-FLOW-P21-${Date.now().toString().slice(-6)}`;
  try {
    await 開設定(page);
    await page.locator('.mainContent button:visible').filter({ hasText: /新增資料/ }).first().click();
    await expect(對話框(page)).toContainText('新增資料');
    await 對話框(page).locator('.el-form-item').filter({ hasText: '項目' }).locator('input').first().fill(名);
    await 對話框(page).locator('.el-form-item').filter({ hasText: '備註' }).locator('input').first().fill(名);
    const 送出 = page.waitForResponse((r) => r.url().includes(SYS) && r.request().method() === 'POST', { timeout: 30_000 });
    await 對話框(page).getByRole('button', { name: /^確定$/ }).click();
    expect((await 送出).status(), '新增網段群組 API 應回 201').toBe(201);
    await expect(page.locator('.mainContent .el-table__body tr').filter({ hasText: 名 }), '系統設定列表應出現新群組').toBeVisible();

    await 開Private(page);
    await expect(page.locator('.mainContent').getByText(名, { exact: true }), 'Private Pool 左側清單應出現新網段群組').toBeVisible();

    // 清理（畫面刪除）→ 左側清單不再有
    await 開設定(page);
    const 那列 = page.locator('.mainContent .el-table__body tr').filter({ hasText: 名 }).first();
    await 那列.locator('.el-icon-delete').click();
    const 確認 = page.locator('.el-message-box:visible, .el-dialog:visible').last();
    const 刪除 = page.waitForResponse((r) => r.url().includes(SYS) && r.request().method() === 'DELETE', { timeout: 30_000 });
    await 確認.getByRole('button', { name: /^(確定|確認)$/ }).last().click();
    expect((await 刪除).status(), '刪除網段群組 API 應回 204').toBe(204);
    await 開Private(page);
    await expect(page.locator('.mainContent').getByText(名, { exact: true }), '刪掉後 Private Pool 左側清單不應再有').toHaveCount(0);
  } finally {
    await 清殘留(api);
  }
});
