// 資產管理「不該做得到」N1～N6 的畫面版：測畫面有擋住（沒有那顆按鈕、按鈕不能按、按下去跳訊息）。
// API 版在 _api/資產管理/01～03（N1）、07（N2、N3）、08（N4）、10（N5、N6）。規格：系統知識/業務流程/資產管理.md 第 3 節。
// N4（沒權限的帳號）等問題卡 QC-5（要測哪些權限組合）回答後再寫。
// 前置、清理用 API（_lib.ts 的 Api）；檢查用畫面看。
// 〔實測 11-05，scripts/_wip/_probe_n1n6.mjs〕列上按鈕（圖示 class）：
//   申請端 申請中＝編輯 el-icon-edit、抽單 icon-recycle、PDF el-icon-download；已配發／已核可／已變更＝只有檢視 el-icon-view
//   許可／核可端 申請頁籤＝只有審核 icon-stamp；完成、退回頁籤＝只有檢視
// 〔實測 11-05〕被負責人變更單鎖住的 IP：IP回收申請 › 新增 的 IP 方塊是 div.checkbox.disabled；
//   IP配發申請 明細「新增」的 IP 是開關（要不要配 IP），沒有可以打 IP 位址的欄位。
import { test, expect, type Page } from '@playwright/test';
import { Api, AM, PATH, ADMIN, OTHER, mark } from '../../_api/資產管理/_lib';
import { 名稱 } from '../../../../pom/lib/同名';
import type { ListPage } from '../../../../pom/lib/ListPage';
import { IP配發申請頁 } from '../../../../pom/pages/IP配發申請頁';
import { IP配發許可頁 } from '../../../../pom/pages/IP配發許可頁';
import { IP回收申請頁 } from '../../../../pom/pages/IP回收申請頁';
import { IP回收許可頁 } from '../../../../pom/pages/IP回收許可頁';
import { 資產負責人變更頁 } from '../../../../pom/pages/資產負責人變更頁';
import { 資產負責人核可頁 } from '../../../../pom/pages/資產負責人核可頁';
import { IP資產指派_回收頁 } from '../../../../pom/pages/IP資產指派_回收頁';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const 單號 = /[ARS]\d{8}-\d{5}/;

/** 列表上含某段文字的那一列，列上每顆按鈕的圖示 class（按鈕只有圖示） */
async function 列上圖示(page: Page, 含文字: string): Promise<string[]> {
  const row = page.locator('.mainContent .el-table__body-wrapper tbody tr').filter({ visible: true }).filter({ hasText: 含文字 }).first();
  await row.waitFor({ timeout: 30_000 });
  return row.locator('button').evaluateAll((bs) => bs.map((b) => [...b.querySelectorAll('i')].map((i) => i.className).join(' ')));
}
/** 目前頁籤第一頁每一列的按鈕圖示 */
async function 每列圖示(page: Page): Promise<string[][]> {
  return page.locator('.mainContent .el-table__body-wrapper tbody tr').filter({ visible: true })
    .evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('button')].map((b) => [...b.querySelectorAll('i')].map((i) => i.className).join(' '))));
}
/** 畫面上看得到的提示（el-message、表單欄位錯誤、確認框內文） */
async function 讀訊息(page: Page): Promise<string> {
  const box = page.locator('.el-message, .el-notification, .el-message-box__message, .el-form-item__error').filter({ visible: true });
  await box.first().waitFor({ timeout: 10_000 }).catch(() => {});
  return (await box.allInnerTexts()).join(' / ').replace(/\s+/g, ' ');
}

// ── N1 申請中的單：畫面沒有刪除（使用者 10-22）──
const 申請端 = [
  { 名稱: 'IP配發', 頁: (p: Page) => new IP配發申請頁(p) as ListPage, 建: async (api: Api, m: string) => (await api.newApply(m)).json?.ApplyCode as string, 抽單path: PATH.配發申請 },
  { 名稱: 'IP回收', 頁: (p: Page) => new IP回收申請頁(p) as ListPage, 建: null, 抽單path: PATH.回收申請 },
  { 名稱: '資產負責人變更', 頁: (p: Page) => new 資產負責人變更頁(p) as ListPage, 建: null, 抽單path: PATH.變更申請 },
];

for (const k of 申請端) {
  test(`N1 ${k.名稱}申請 › 申請中：列上沒有刪除，只有編輯、抽單、PDF`, async ({ page }) => {
    test.setTimeout(240_000);
    const api = await Api.as(page);
    const m = mark('N1畫面');
    let code = '';
    let ip = '';
    try {
      if (k.建) code = await k.建(api, m);
      else {
        [ip] = await api.freeIps(1);
        expect((await api.allocate([ip], ADMIN)).status).toBe(201);
        const r = k.名稱 === 'IP回收' ? await api.newRevoke([ip], m) : await api.newSwap(ip, ADMIN, OTHER, m);
        expect(r.status, r.text).toBe(201);
        code = r.json.RevokeCode ?? r.json.SwapCode;
      }
      expect(code, '前置建單失敗').toMatch(單號);
      const p = k.頁(page);
      await p.開啟();
      await p.篩選文字('申請序號', code);
      const icons = await 列上圖示(page, code);
      test.info().annotations.push({ type: '結果', description: `${code} 列上按鈕：${icons.join('、')}` });
      expect.soft(icons.filter((c) => /delete|remove|trash/i.test(c)), `${code} 申請中不該有刪除按鈕`).toEqual([]);
      expect.soft(icons.sort(), `${code} 申請中列上按鈕`).toEqual(['el-icon-download', 'el-icon-edit', 'icon-recycle']);
    } finally {
      if (code) await api.draw(code, k.抽單path).catch(() => {});
      if (ip) await api.easyRevoke([ip]).catch(() => {});
    }
  });
}

// ── N2 已核可的單：申請端不能編輯／抽單／重新申請；許可端不能再審核 ──
// 用頁籤裡現有的單（種子每種單每個頁籤一張），只看按鈕、不寫資料
const 完成 = [
  { 名稱: 'IP配發', 申請: (p: Page) => new IP配發申請頁(p) as ListPage, 申請tab: '已配發', 許可: (p: Page) => new IP配發許可頁(p) as ListPage, 許可tabs: ['配發完成', '配發退回'] },
  { 名稱: 'IP回收', 申請: (p: Page) => new IP回收申請頁(p) as ListPage, 申請tab: '已核可', 許可: (p: Page) => new IP回收許可頁(p) as ListPage, 許可tabs: ['回收完成', '申請退回'] },
  { 名稱: '資產負責人變更', 申請: (p: Page) => new 資產負責人變更頁(p) as ListPage, 申請tab: '已變更', 許可: (p: Page) => new 資產負責人核可頁(p) as ListPage, 許可tabs: ['變更完成', '變更退回'] },
];

for (const k of 完成) {
  test(`N2 ${k.名稱} › ${k.申請tab}：列上只有檢視，檢視視窗沒有送出／抽單`, async ({ page }) => {
    test.setTimeout(240_000);
    const p = k.申請(page);
    await p.開啟();
    await p.切換分頁(k.申請tab);
    test.skip((await p.讀取總筆數()) === 0, `${k.申請tab} 沒有單（種子應該每個頁籤一張，先跑 seed_asset.mjs）`);
    const rows = await 每列圖示(page);
    test.info().annotations.push({ type: '結果', description: `第一頁 ${rows.length} 列，按鈕：${[...new Set(rows.flat())].join('、')}` });
    for (const r of rows) expect.soft(r, `${k.申請tab} 的單只能檢視`).toEqual(['el-icon-view']);

    const code = (await p.讀取資料列()).flat().join(' ').match(單號)?.[0];
    expect(code, `${k.申請tab} 第一列讀不到單號`).toBeTruthy();
    await p.列操作(code!, '檢視');
    const dlg = p.目前彈窗();
    const 不該有 = /送出|核可|退回|抽單|儲存|確定|刪除|新增/;
    for (let step = 0; step < 3; step++) {
      const btns = (await dlg.getByRole('button').filter({ visible: true }).allInnerTexts()).map((s) => s.trim()).filter(Boolean);
      expect.soft(btns.filter((b) => 不該有.test(b)), `${code} 檢視視窗（第 ${step + 1} 步）不該有寫入按鈕，看到：${btns.join('、')}`).toEqual([]);
      const next = dlg.getByRole('button', { name: /^下一步$/ }).filter({ visible: true });
      if (!(await next.count())) break;
      const 前 = await dlg.innerText();
      await next.first().click();
      await expect.poll(() => dlg.innerText(), { timeout: 10_000, message: `${code} 檢視視窗按下一步沒換頁` }).not.toBe(前);
    }
  });

  test(`N2 ${k.名稱}許可 › ${k.許可tabs.join('、')}：已處理的單不能再審核`, async ({ page }) => {
    test.setTimeout(240_000);
    const p = k.許可(page);
    await p.開啟();
    let 看過 = 0;
    for (const tab of k.許可tabs) {
      await p.切換分頁(tab);
      if ((await p.讀取總筆數()) === 0) continue;
      const rows = await 每列圖示(page);
      看過 += rows.length;
      test.info().annotations.push({ type: tab, description: `第一頁 ${rows.length} 列，按鈕：${[...new Set(rows.flat())].join('、')}` });
      for (const r of rows) expect.soft(r, `${tab} 的單只能檢視、不能審核`).toEqual(['el-icon-view']);
    }
    test.skip(看過 === 0, `${k.許可tabs.join('、')} 都沒有單（先跑 seed_asset.mjs）`);
  });
}

// ── N3 送空內容：三種新增表單什麼都不填直接送 → 畫面擋住、不建單、不能 500 ──
// 錯型別、不存在的單號：畫面沒有可以自由打的欄位（單號、IP 都用選的），只有 API 版（07）。狀態不對的操作＝上面 N2。
const 空白 = [
  {
    名稱: 'IP配發申請', 頁: (p: Page) => new IP配發申請頁(p) as ListPage, api: /\/ip-apply\/$/, 視窗: '新增IP配發申請表',
    送: async (p: ListPage): Promise<string | void> => {
      await p.按視窗按鈕('新增IP配發申請表', '下一步');
      const 送出 = p.視窗('新增IP配發申請表').getByRole('button', { name: /送出申請/ }).filter({ visible: true });
      // 第一步就擋住（沒填申請說明）就停在第一步；過了就在沒有明細的狀態按送出申請
      if (!(await 送出.first().waitFor({ timeout: 5_000 }).then(() => true, () => false))) return;
      // 沒有明細時送出申請本身是停用的＝畫面已擋（11-05 trace），不用按
      if (await 送出.first().isDisabled()) return '送出申請停用';
      await 送出.first().click();
    },
    清: (api: Api, code: string) => api.draw(code, PATH.配發申請),
  },
  {
    名稱: 'IP回收申請', 頁: (p: Page) => new IP回收申請頁(p) as ListPage, api: /\/ip-revoke\/$/, 視窗: '新增IP回收表單',
    送: (p: ListPage) => p.按視窗按鈕('新增IP回收表單', '確認送出'),
    清: (api: Api, code: string) => api.draw(code, PATH.回收申請),
  },
  {
    名稱: '資產負責人變更', 頁: (p: Page) => new 資產負責人變更頁(p) as ListPage, api: /\/ip-admin-swap\/$/, 視窗: '新增資產一級維運變更表單',
    送: (p: ListPage) => p.按視窗按鈕('新增資產一級維運變更表單', '送出申請'),
    清: (api: Api, code: string) => api.draw(code, PATH.變更申請),
  },
];

for (const k of 空白) {
  test(`N3 ${k.名稱} › 新增：什麼都不填就送出，畫面要擋、不建單`, async ({ page }) => {
    test.setTimeout(240_000);
    const api = await Api.as(page);
    const 寫入: { status: number; code?: string }[] = [];
    page.on('response', async (r) => {
      if (r.request().method() !== 'POST' || !k.api.test(new URL(r.url()).pathname)) return;
      const j = await r.json().catch(() => ({}));
      寫入.push({ status: r.status(), code: j.ApplyCode ?? j.RevokeCode ?? j.SwapCode });
    });
    const p = k.頁(page);
    await p.開啟();
    await p.按頁面按鈕('新增');
    try {
      if ((await k.送(p)) === '送出申請停用') {
        test.info().annotations.push({ type: '結果', description: '空白時送出申請是停用的（畫面已擋）' });
        expect.soft(寫入, '按鈕停用不該送出').toEqual([]);
        return;
      }
      const 訊息 = await 讀訊息(page);
      // 有送出的話等它回來再記；沒送就不會有（3 秒內沒等到＝沒送）
      if (!寫入.length) await page.waitForResponse((r) => r.request().method() === 'POST' && k.api.test(new URL(r.url()).pathname), { timeout: 3_000 }).catch(() => {});
      test.info().annotations.push({ type: '結果', description: `送出請求：${寫入.map((w) => w.status).join('、') || '（沒送）'}｜畫面訊息：${訊息 || '（沒有）'}` });
      expect.soft(寫入.filter((w) => w.status >= 500), '空白送出不能 500').toEqual([]);
      expect.soft(寫入.filter((w) => w.status < 300).map((w) => w.code), '空白送出不能建出單子').toEqual([]);
      expect.soft(訊息, '被擋時畫面要說缺什麼').not.toBe('');
      expect.soft(await p.視窗(k.視窗).isVisible(), '被擋時表單要還開著（填的東西不會不見）').toBe(true);
    } finally {
      for (const w of 寫入) if (w.code) await k.清(api, w.code).catch(() => {});
    }
  });
}

// ── N5 IP 被鎖住時送其他申請：畫面上那顆 IP 不能選 ──
// 再送負責人變更（被負責人變更單鎖住）已在 鎖_畫面.flow.spec.ts；這裡補「回收」和「被回收單鎖住」
const 鎖 = [
  { 鎖單: '資產負責人變更', 目標: 'IP回收申請' },
  { 鎖單: 'IP回收', 目標: 'IP回收申請' },
  { 鎖單: 'IP回收', 目標: '資產負責人變更' },
] as const;

for (const k of 鎖) {
  test(`N5 IP 被${k.鎖單}單鎖住：${k.目標} › 新增 選不到這顆 IP`, async ({ page }) => {
    test.setTimeout(240_000);
    const api = await Api.as(page);
    const [ip] = await api.freeIps(1);
    let code = '';
    try {
      expect((await api.allocate([ip], ADMIN)).status).toBe(201);
      const m = mark('N5畫面');
      const r = k.鎖單 === 'IP回收' ? await api.newRevoke([ip], m) : await api.newSwap(ip, ADMIN, OTHER, m);
      expect(r.status, r.text).toBe(201);
      code = r.json.RevokeCode ?? r.json.SwapCode;
      expect((await api.ip(ip)).locked_by, `${ip} 應該被 ${code} 鎖住`).toBe(code);

      if (k.目標 === 'IP回收申請') {
        const p = new IP回收申請頁(page);
        await p.開啟();
        await p.按頁面按鈕('新增');
        const kw = page.getByPlaceholder('請輸入 IP').filter({ visible: true }).last();
        await kw.fill(ip);
        await kw.press('Enter');
        const box = page.locator('div.checkbox').filter({ visible: true }).filter({ has: page.getByText(ip, { exact: true }) }).first();
        await expect(box, `回收表單搜不到 ${ip}`).toBeVisible({ timeout: 30_000 });
        await expect(box, `${ip} 被 ${code} 鎖住，方塊要停用`).toHaveClass(/\bdisabled\b/);
        await box.click({ force: true });
        await expect.soft(box, '停用的方塊點了不能變成已選').not.toHaveClass(/\bselected\b/);
        // 規格 3.5：畫面上被擋時要說是哪張單鎖住；方塊有 tooltip，滑鼠移上去看
        // 停用的外層 div.checkbox.disabled 會擋住滑鼠（hover 會一直重試到逾時），直接對觸發點發 mouseenter
        await box.locator('.el-tooltip__trigger').dispatchEvent('mouseenter');
        const tip = page.locator('.el-popper').filter({ visible: true });
        await tip.first().waitFor({ timeout: 5_000 }).catch(() => {});
        const 提示 = (await tip.allInnerTexts()).join(' / ').replace(/\s+/g, ' ');
        test.info().annotations.push({ type: '結果', description: `${ip} 方塊停用；滑鼠提示：${提示 || '（沒有）'}` });
        expect.soft(提示, `被擋時畫面要說是 ${code} 鎖住`).toContain(code);
      } else {
        // 同 鎖_畫面：被鎖的 IP 那一列新負責人欄位停用，欄位名稱就是提示「此 IP 在申請單號 … 尚未被核淮中」
        const p = new 資產負責人變更頁(page);
        await p.開啟();
        await p.按頁面按鈕('新增');
        await p.填視窗('新增資產一級維運變更表單', { '請輸入 IP 關鍵字': ip });
        await page.keyboard.press('Enter');
        const 列 = page.getByRole('row').filter({ hasText: ip });
        await expect(列.first(), `表單裡找不到 ${ip}`).toBeVisible({ timeout: 30_000 });
        const 欄 = 列.first().getByRole('textbox');
        const names = await 欄.evaluateAll((es) => es.map((e) => `${e.getAttribute('aria-label') ?? ''}${(e as HTMLInputElement).placeholder ?? ''}|${(e as HTMLInputElement).disabled}`));
        test.info().annotations.push({ type: '結果', description: `${ip} 那一列欄位：${names.join('、')}` });
        const 提示欄 = 列.getByRole('textbox', { name: new RegExp(`此 IP 在申請單號 ${code} 尚未被核淮中`) });
        await expect(提示欄.first(), `${ip} 那一列要提示被 ${code} 鎖住`).toBeVisible();
        await expect(提示欄.first(), '被鎖的 IP 不能選新負責人').toBeDisabled();
      }
    } finally {
      if (code) await api.draw(code, k.鎖單 === 'IP回收' ? PATH.回收申請 : PATH.變更申請).catch(() => {});
      await api.easyRevoke([ip]).catch(() => {});
    }
  });
}

// ── N6 配發申請中的 IP，管理者又直接指派 ──
test('N6 IP配發申請 › 新增明細：沒有可以指定 IP 位址的欄位（IP 是要不要配的開關）', async ({ page }) => {
  test.setTimeout(240_000);
  const p = new IP配發申請頁(page);
  await p.開啟();
  await p.按頁面按鈕('新增');
  await p.填視窗('新增IP配發申請表', { 申請說明: mark('N6畫面') });
  await p.按視窗按鈕('新增IP配發申請表', '下一步');
  await p.按視窗按鈕('新增IP配發申請表', '新增');
  const d = p.視窗('（無標題）｜新增');
  await d.waitFor();
  const ipItem = d.locator('.el-form-item').filter({ has: page.locator('label', { hasText: /^IP$/ }) });
  await expect(ipItem.getByRole('switch'), '明細的 IP 應該是開關').toHaveCount(1);
  const 文字欄 = await d.locator('input[type=text], input:not([type]), textarea').evaluateAll((es) =>
    es.map((e) => `${e.closest('.el-form-item')?.querySelector('label')?.textContent?.trim() ?? ''}:${(e as HTMLInputElement).placeholder}`));
  test.info().annotations.push({ type: '結果', description: `明細文字欄：${文字欄.join('、')}` });
  expect.soft(文字欄.filter((s) => /IP|位址/i.test(s)), '申請人不能自己指定 IP 位址').toEqual([]);
  // 不送出：取消兩層視窗
  await p.按視窗按鈕('（無標題）｜新增', '取消');
});

test('N6 配發申請中的 IP（API 指定），管理者在 IP資產指派/回收 批量指派：要擋', async ({ page }) => {
  test.setTimeout(300_000);
  test.fail(true, '使用者 11-03：畫面的配發申請不能指定 IP，只有直接打 API 才會發生，列優化（Notion「配發申請中的IP管理者仍可直接指派」）。系統改成會擋時這支會變紅→拿掉這行');
  const api = await Api.as(page);
  // 末段至少兩位數，篩選（包含比對）才不會配到上百顆、要翻頁（同 F17）
  const free = await api.freeIps(80);
  const ip = free.find((x) => Number(x.split('.')[3]) >= 10)!;
  let code = '';
  try {
    const a = await api.post(`${AM}ip-apply/`, {
      details: [{ IP: true, IPAddress: ip, Hostname: 'QA-HOST-N6', ApplyNotes: mark('N6畫面') }],
      ApplyName: ADMIN, ApplyReason: mark('N6畫面'), ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '',
    }, PATH.配發申請);
    expect(a.status, a.text).toBe(201);
    code = a.json.ApplyCode;
    const doc = (await api.applyDoc(code)).json;
    test.skip(!doc?.details?.some((d: any) => d.IPAddress === ip), '配發申請的明細存不了指定 IP（IP 要等核可時才配），N6 的前提不成立');

    const p = new IP資產指派_回收頁(page);
    await p.開啟();
    await p.移除篩選標籤('配發狀態');
    await p.篩選文字('請輸入 IP', ip);
    const 列 = page.locator('.el-table__body tr').filter({ visible: true }).filter({ has: page.locator('td', { hasText: new RegExp(`^\\s*${esc(ip)}\\s*$`) }) }).first();
    await 列.locator('.el-checkbox').first().click();
    await page.getByRole('button', { name: /批量指派/ }).first().click();
    const dlg = page.getByRole('dialog').filter({ hasText: '指派原因' });
    await dlg.locator('.el-form-item', { hasText: 名稱('一級維運') }).locator('.el-select').click();
    await page.locator('.el-select-dropdown:visible .el-select-dropdown__item', { hasText: new RegExp(`^${esc(ADMIN)}`) }).first().click();
    await dlg.locator('.el-form-item', { hasText: '指派原因' }).locator('input, textarea').first().fill(mark('N6畫面指派'));
    const sent = page.waitForResponse((r) => r.url().includes('/allocate/easy-allocate/') && r.request().method() === 'POST', { timeout: 60_000 });
    await dlg.getByRole('button', { name: /確定|送出|儲存/ }).click();
    const res = await sent;
    const 訊息 = await 讀訊息(page);
    test.info().annotations.push({ type: '結果', description: `HTTP ${res.status()}｜畫面訊息：${訊息 || '（沒有）'}` });
    expect.soft(res.status(), `${ip} 有配發申請中的單 ${code}，直接指派應該被擋`).toBeGreaterThanOrEqual(400);
    expect.soft(訊息, `被擋時畫面要說是 ${code}`).toContain(code);
  } finally {
    if (code) await api.draw(code).catch(() => {});
    await api.easyRevoke([ip]).catch(() => {});
  }
});
