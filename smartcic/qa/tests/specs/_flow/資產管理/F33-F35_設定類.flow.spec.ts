// 流程：部門資產統計：郵件通知設定、寄送郵件｜代號：F33｜頁面：部門資產統計
// 流程：申請逾期通知設定：儲存｜代號：F34｜頁面：申請逾期通知設定
// 流程：外部資料清除設定：開關、儲存｜代號：F35｜頁面：外部資料清除設定
// F33～F35 資產管理 › 全系統共用一份的設定（畫面版）。API 版在 _api/資產管理/11_補齊.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F33～F35：畫面改一個值 → 存 → 重開畫面是新值；最後用 API 改回原值。
// 這三頁沒有頁面物件（部門資產統計的頁面物件沒有「郵件通知設定」視窗），定位器取自 11-05 只讀 probe（scripts/_wip/_probe_settings.mjs、_probe_expire.mjs）：
//   - 申請逾期通知設定：同一頁三段，標籤都一樣（標題、說明、主旨、天數…），API 欄位 apply_subject＝第一段的「主旨」；頁面底下一個「儲存」
//   - 外部資料清除設定：表格每列一個來源（nmap／agent／rapid7／snmp）＋開關＋天數，沒有儲存鈕（改了就存）。
//     **只改天數、不碰開關、不按立刻清除**：nmap 開關要維持關（11-04 決定）；snmp 打開可能清掉 .89 掃描來的真資料，清了補不回來
//   - 部門資產統計：頁面按鈕「郵件通知設定」開視窗（標題「提示」：主旨、關鍵字比對、帳號狀態、收件者、訊息；取消、儲存）、「寄送郵件」
import { test, expect, type Page } from '@playwright/test';
import { Api, AM } from '../../_api/資產管理/_lib';

/** 開資產管理的某一頁；剛啟動的主程式會把畫面導回主頁，被導走就再開一次 */
async function 開頁(page: Page, hash: string) {
  for (let i = 0; i < 2; i++) {
    await page.goto('about:blank');
    await page.goto(`/assetsmanager/#${hash}`);
    await page.locator('.mainContent').first().waitFor();
    await page.waitForLoadState('networkidle').catch(() => {});
    if (page.url().includes(hash)) return;
  }
  throw new Error(`開不到 ${hash}，一直被導走：${page.url()}`);
}
const 表單欄 = (root: ReturnType<Page['locator']>, label: string) =>
  root.locator('.el-form-item').filter({ has: root.page().locator('.el-form-item__label', { hasText: new RegExp(`^\\s*\\*?\\s*${label}\\s*$`) }) });
const 設定值 = async (api: Api, base: string, path: string) => (await api.get(`${AM}${base}/get_setting/`, path)).json;
const mark = () => 'QA-F3x-' + Date.now().toString().slice(-6);

test('F34 申請逾期通知設定：畫面改主旨 → 儲存 → 重開是新值', async ({ page }) => {
  const api = await Api.as(page);
  const [base, path] = ['expired-notify', '/appynotify'];
  const orig = await 設定值(api, base, path);
  const v = mark();
  try {
    await 開頁(page, '/appynotify');
    await 表單欄(page.locator('.mainContent'), '主旨').first().locator('input').fill(v);
    const saved = page.waitForResponse((r) => r.url().includes(`${base}/set_setting/`) && r.request().method() === 'POST', { timeout: 60_000 });
    await page.locator('.mainContent').getByRole('button', { name: /儲存/ }).click(); // 名稱前有上傳圖示字元，不能用 ^儲存$（〔實測 11-05〕）
    expect((await saved).status(), '儲存失敗').toBeLessThan(300);

    expect.soft((await 設定值(api, base, path)).apply_subject, '後端存的是畫面改的主旨').toBe(v);
    await 開頁(page, '/appynotify');
    await expect(表單欄(page.locator('.mainContent'), '主旨').first().locator('input'), '重開後主旨是新值').toHaveValue(v);
  } finally {
    await api.post(`${AM}${base}/set_setting/`, orig, path);
  }
});

test('F35 外部資料清除設定：畫面改 agent 天數 → 自動存 → 重開是新值（不碰開關、不按立刻清除）', async ({ page }) => {
  const api = await Api.as(page);
  const [base, path] = ['expired-source-destroy-task', '/assets/expireSetting'];
  const orig = await 設定值(api, base, path);
  try {
    await 開頁(page, '/assets/expireSetting');
    const 列 = page.locator('.mainContent tbody tr').filter({ has: page.locator('td', { hasText: /^\s*agent\s*$/ }) });
    const 天數 = 列.locator('input[type=number]');
    const v = String(Number(await 天數.inputValue()) + 1);
    const saved = page.waitForResponse((r) => r.url().includes(`${base}/set_setting/`) && r.request().method() === 'POST', { timeout: 30_000 });
    await 天數.fill(v);
    await 天數.press('Tab');
    const res = await saved.catch(() => null);
    expect(res, '改完天數沒有送出儲存（這頁沒有儲存鈕，改了應該自動存）').not.toBeNull();
    expect(res!.status(), '儲存失敗').toBeLessThan(300);

    await 開頁(page, '/assets/expireSetting');
    await expect(列.locator('input[type=number]'), '重開後 agent 天數是新值').toHaveValue(v);
    expect.soft(JSON.stringify(await 設定值(api, base, path)), '後端存的設定裡有新天數').toContain(`:${v}`);
  } finally {
    await api.post(`${AM}${base}/set_setting/`, orig, path);
  }
});

test('F33 部門資產統計：郵件通知設定 畫面改主旨 → 儲存 → 重開是新值；寄送郵件 → 確認 → 送出成功', async ({ page }) => {
  const api = await Api.as(page);
  const [base, path] = ['notification-asset-agents', '/assetsdashboard/dep'];
  const orig = await 設定值(api, base, path);
  const v = mark();
  const 打開設定 = async () => {
    await page.locator('.mainContent').getByRole('button', { name: /郵件通知設定/ }).click();
    const dlg = page.locator('.el-dialog, div.panel').filter({ visible: true }).filter({ has: page.locator('.el-form-item__label', { hasText: '關鍵字比對' }) }).last();
    await dlg.waitFor();
    return dlg;
  };
  try {
    await 開頁(page, '/assetsdashboard/dep');
    let dlg = await 打開設定();
    await 表單欄(dlg, '主旨').locator('input').fill(v);
    const saved = page.waitForResponse((r) => r.url().includes(`${base}/set_setting/`) && r.request().method() === 'POST', { timeout: 60_000 });
    await dlg.getByRole('button', { name: /^\s*儲存\s*$/ }).click();
    expect((await saved).status(), '儲存失敗').toBeLessThan(300);
    expect.soft((await 設定值(api, base, path)).subject, '後端存的是畫面改的主旨').toBe(v);

    await 開頁(page, '/assetsdashboard/dep');
    dlg = await 打開設定();
    await expect(表單欄(dlg, '主旨').locator('input'), '重開後主旨是新值').toHaveValue(v);
    await dlg.getByRole('button', { name: /^\s*取消\s*$/ }).click();

    // 寄送郵件：跳確認 → 確認 → send-mail 成功（信收不到，不驗內容）
    await page.locator('.mainContent').getByRole('button', { name: /寄送郵件/ }).click();
    const box = page.locator('.el-message-box, .el-dialog').filter({ visible: true }).last();
    const sent = page.waitForResponse((r) => r.url().includes(`${base}/send-mail/`) && r.request().method() === 'POST', { timeout: 60_000 });
    await box.getByRole('button', { name: /^\s*(確認|確定)\s*$/ }).click();
    expect((await sent).status(), '寄送郵件失敗').toBeLessThan(300);
  } finally {
    await api.post(`${AM}${base}/set_setting/`, orig, path);
  }
});
