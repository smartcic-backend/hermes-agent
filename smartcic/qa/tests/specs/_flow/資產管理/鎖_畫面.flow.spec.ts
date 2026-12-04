// 資產管理 › IP 鎖：畫面版。API 版在 _api/資產管理/10_鎖情境.api.spec.ts。
// 規則來源：系統知識/業務流程/資產管理.md「3.5 鎖的規則」（使用者 11-03 確認），斷言寫正確行為（架構 §9）：
//   - 管理者直接變更負責人、直接回收（IP資產指派/回收 列上「變更」「回收」）：擋，畫面說是哪張單（11-03 晚改）
//   - 改明細（IP資產明細變更 › 編輯）、清除使用（IP清除使用 列上）：擋，畫面跳訊息說是哪張單鎖住
//   - 再送負責人變更（資產負責人變更 › 新增）：擋，畫面說是哪張單
// 前置、清理用 API（_lib.ts 的 Api）；動作用畫面點。失敗＝系統跟規則不符。
import { test, expect, type Page } from '@playwright/test';
import { Api, AM, PATH, ADMIN, OTHER, mark } from '../../_api/資產管理/_lib';
import { IP資產指派_回收頁 } from '../../../../pom/pages/IP資產指派_回收頁';
import { IP清除使用頁 } from '../../../../pom/pages/IP清除使用頁';
import { IP資產明細變更頁 } from '../../../../pom/pages/IP資產明細變更頁';
import { 資產負責人變更頁 } from '../../../../pom/pages/資產負責人變更頁';

/** 畫面上跳出的訊息（el-message 提示、通知、確認框內文），最多等 10 秒 */
async function 讀訊息(page: Page): Promise<string> {
  const box = page.locator('.el-message, .el-notification, .el-message-box__message').filter({ visible: true });
  await box.first().waitFor({ timeout: 10_000 }).catch(() => {});
  return (await box.allInnerTexts()).join(' / ').replace(/\s+/g, ' ');
}
/** 做動作的同時等某支寫入 API 回來；回傳狀態碼和畫面訊息 */
async function 送出並等(page: Page, api: RegExp, 動作: () => Promise<void>) {
  const resp = page.waitForResponse((r) => api.test(r.url()) && r.request().method() !== 'GET', { timeout: 60_000 });
  await 動作();
  const r = await resp;
  const 訊息 = await 讀訊息(page);
  test.info().annotations.push({ type: '結果', description: `HTTP ${r.status()} ${new URL(r.url()).pathname}｜畫面訊息：${訊息 || '（沒有）'}` });
  return { status: r.status(), 訊息 };
}

let api: Api;
let ip = '';
let code = '';

test.beforeEach(async ({ page }) => {
  test.setTimeout(240_000);
  api = await Api.as(page);
  [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  const c = await api.newSwap(ip, ADMIN, OTHER, mark('鎖畫面'));
  expect(c.status, c.text).toBe(201);
  code = c.json.SwapCode;
  expect((await api.ip(ip)).locked_by, `${ip} 應該被 ${code} 鎖住`).toBe(code);
});
test.afterEach(async () => {
  if (code) await api.draw(code, PATH.變更申請);
  if (ip) await api.easyRevoke([ip]);
  ip = code = '';
});

// 使用者 11-03 晚：管理者直接變更、直接回收碰到被鎖的 IP 要擋，跳訊息說是哪張單（以現在系統行為為準）
test('IP資產指派/回收 › 變更：鎖住的 IP 要擋，畫面說是哪張單，一級維運不變', async ({ page }) => {
  const p = new IP資產指派_回收頁(page);
  await p.開啟();
  await p.篩選文字('請輸入 IP', ip);
  await p.列操作(ip, '變更負責人');
  await p.填視窗('（無標題）｜變更', { 一級維運: OTHER, 變更原因: mark('鎖畫面直接變更') });
  const r = await 送出並等(page, /admin-swap\/easy-admin-swap\//, () => p.按視窗按鈕('（無標題）｜變更', '送出'));
  expect.soft(r.status, `鎖住時管理者直接變更應該被擋，畫面訊息：${r.訊息}`).toBeGreaterThanOrEqual(400);
  expect.soft(r.訊息, `被擋時畫面要說是 ${code} 鎖住`).toContain(code);
  expect.soft((await api.ip(ip)).firstipuserlink__username__username, '被擋時一級維運不應該變').toBe(ADMIN);
  expect.soft((await api.swapDoc(code)).json?.SwapStatus, `原單 ${code} 應該還在申請中`).toBe('apply');
});

test('IP資產指派/回收 › 回收：鎖住的 IP 要擋，畫面說是哪張單，IP 仍已配發', async ({ page }) => {
  const p = new IP資產指派_回收頁(page);
  await p.開啟();
  await p.篩選文字('請輸入 IP', ip);
  await p.列操作(ip, '回收');
  await p.填視窗('提醒｜回收', { 回收原因: mark('鎖畫面直接回收') });
  const r = await 送出並等(page, /revoke\/easy-revoke\//, () => p.按視窗按鈕('提醒｜回收', '確認'));
  expect.soft(r.status, `鎖住時管理者直接回收應該被擋，畫面訊息：${r.訊息}`).toBeGreaterThanOrEqual(400);
  expect.soft(r.訊息, `被擋時畫面要說是 ${code} 鎖住`).toContain(code);
  expect.soft((await api.ip(ip)).allotted, '被擋時 IP 應該仍已配發').toBe(true);
  expect.soft((await api.swapDoc(code)).json?.SwapStatus, `原單 ${code} 應該還在申請中`).toBe('apply');
});

test('IP清除使用 › 清除使用：鎖住的 IP 要擋，畫面說是哪張單', async ({ page }) => {
  const p = new IP清除使用頁(page);
  await p.開啟();
  await p.篩選文字('請輸入 IP', ip);
  // 〔實測 11-03〕IP清除使用 只列「有掃描到在使用」的 IP；.89 沒有掃描資料，自己指派的 IP 不會出現（共 0 列）
  test.skip((await p.讀取總筆數()) === 0, `.89 沒有掃描資料，${ip} 不在 IP清除使用 列表上，畫面點不到（API 版已測：沒擋）`);
  await p.列操作(ip, '清除使用');
  const r = await 送出並等(page, /clear-used\//, () => p.按視窗按鈕('提醒｜icon-clear-use', '確認'));
  expect.soft(r.status, `鎖住時清除使用應該被擋，畫面訊息：${r.訊息}`).toBeGreaterThanOrEqual(400);
  expect.soft(r.訊息, `被擋時畫面要說是 ${code} 鎖住`).toContain(code);
});

test('IP資產明細變更 › 編輯：鎖住的 IP 要擋，Hostname 不變，畫面說是哪張單', async ({ page }) => {
  test.fail(true, '使用者 11-03：鎖住時還能改明細可接受，列為優化。系統改成會擋時這支會變紅→拿掉這行');
  const before = (await api.ip(ip)).hostname;
  const p = new IP資產明細變更頁(page);
  await p.開啟();
  await p.篩選文字('IP', ip);
  await p.列操作(ip, '編輯');
  await p.填視窗('更改 Network Ip Status', { Hostname: 'QA-LOCKUI-' + Date.now().toString().slice(-5) });
  const r = await 送出並等(page, /apply-detail\//, () => p.按視窗按鈕('更改 Network Ip Status', '儲存'));
  expect.soft(r.status, `鎖住時改明細應該被擋，畫面訊息：${r.訊息}`).toBeGreaterThanOrEqual(400);
  expect.soft(r.訊息, `被擋時畫面要說是 ${code} 鎖住`).toContain(code);
  expect.soft((await api.ip(ip)).hostname, '鎖住時 Hostname 不應該被改掉').toBe(before);
});

test('資產負責人變更 › 新增：鎖住的 IP 不能再申請，畫面說是哪張單', async ({ page }) => {
  const p = new 資產負責人變更頁(page);
  await p.開啟();
  await p.按頁面按鈕('新增');
  await p.填視窗('新增資產一級維運變更表單', { '請輸入 IP 關鍵字': ip });
  await page.keyboard.press('Enter');
  // 〔實測 11-03〕被鎖的 IP：那一列的新一級／二級維運、新設計人員欄位變灰（disabled），
  // 欄位的名稱就是提示「此 IP 在申請單號 S… 尚未被核淮中，無法重覆申請」（不是畫面文字，toContainText 抓不到）
  const 列 = page.getByRole('row').filter({ hasText: ip });
  await expect(列.first(), `表單裡找不到 ${ip}`).toBeVisible({ timeout: 30_000 });
  const 提示欄 = 列.getByRole('textbox', { name: new RegExp(`此 IP 在申請單號 ${code} 尚未被核淮中`) });
  await expect(提示欄.first(), `${ip} 那一列要提示被 ${code} 鎖住`).toBeVisible();
  await expect(提示欄.first(), '被鎖的 IP 不能選新負責人').toBeDisabled();
  test.info().annotations.push({ type: '結果', description: `${ip} 那一列提示「此 IP 在申請單號 ${code} 尚未被核淮中，無法重覆申請」、欄位停用` });
});
