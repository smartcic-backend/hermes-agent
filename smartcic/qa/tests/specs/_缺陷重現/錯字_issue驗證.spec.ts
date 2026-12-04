// 錯字 issue 驗證（GitHub 2023Smartcic/nginx #661 #662 #663 #675，2026-10-27 建）：
// 照 issue 寫的位置打開畫面（篩選面板、確認視窗、新增視窗），讀畫面上的字，看錯字還在不在。
// 只打開、不送出：確認視窗按取消、新增視窗按關閉。
// 每一項有兩個條件：seen＝「這個位置的字有出現」（沒出現代表沒打開到對的地方，算沒驗到、測試失敗）；
// wrong＝錯字。斷言寫「應該的樣子」：錯字還在就失敗。
// 〔2026-10-27〕第一版改看頁面載入的 JS，不可靠：很多字在 JS 裡找不到（後端給的或沒收到），會誤判成「已修好」。
import { test, expect, type Page, type Locator } from '@playwright/test';

const visibleText = async (l: Locator) => (await l.allInnerTexts()).join('\n');
const button = (page: Page, re: RegExp) => page.locator('button:visible, .el-radio:visible, .el-tabs__item:visible').filter({ hasText: re }).first();

type Check = {
  issue: string; page: string; path: string;
  /** 打開要看的地方，回傳要讀字的範圍 */
  open: (page: Page) => Promise<Locator>;
  seen: RegExp; wrong: RegExp;
  close?: (page: Page) => Promise<void>;
};

const filterPanel = async (page: Page) => {
  await page.locator('.AdvanceFilter button.el-button.is-text:visible').first().click();
  await page.waitForTimeout(800);
  return page.locator('.el-popper:visible, .el-popover:visible');
};

const CHECKS: Check[] = [
  ...(['IP回收申請:userIpRevoke/apply', 'IP回收許可:userIpRevoke/approve', '資產負責人變更:userIpChange/apply', '資產負責人核可:userIpChange/approve'].map((s) => {
    const [name, p] = s.split(':');
    return { issue: '#661', page: `資產管理 › ${name}（篩選面板）`, path: `/assetsmanager/#/assetsManager/${p}`, open: filterPanel, seen: /核[準准]人員/, wrong: /核準人員/ };
  })),
  {
    issue: '#661', page: '資產管理 › IP清除使用（清除確認視窗）', path: '/assetsmanager/#/twmadmin/TwmRevoke',
    open: async (page) => {
      await page.locator('.el-table__body tr').first().locator('.el-checkbox').click();
      await button(page, /清除/).click();
      return page.locator('.el-message-box:visible');
    },
    seen: /清除.使用狀態/, wrong: /己使用/,
    close: async (page) => { await page.locator('.el-message-box:visible').getByRole('button', { name: /取消/ }).click(); },
  },
  { issue: '#661', page: '資產管理 › Agent部署率（畫面與左側選單）', path: '/assetsmanager/#/assetsdashboard/deployRate', open: async (page) => page.locator('body'), seen: /部[署屬]/, wrong: /部屬/ },
  { issue: '#662', page: 'FW規則檢視 › 防火牆Rule盤點（畫面與左側選單）', path: '/fwaudit/#/cpfwconfirm', open: async (page) => page.locator('body'), seen: /協[辦辨]單/, wrong: /協辨/ },
  {
    issue: '#663', page: '資產組態與風險 › 資產 CPE 檢視（政府規範匯出視窗）', path: '/gcb/#/assetsCpe',
    open: async (page) => {
      await button(page, /匯出/).click();
      await page.waitForTimeout(800);
      await button(page, /政府規範/).click();
      await page.waitForTimeout(500);
      return page.locator('.el-dialog:visible, .el-drawer:visible, .el-message-box:visible');
    },
    seen: /自動合併重[覆複]/, wrong: /重覆/,
    close: async (page) => { await page.keyboard.press('Escape'); },
  },
  { issue: '#663', page: '系統設定 › 登入(出)紀錄（列表欄名）', path: '/basicsetting/#/logrecord', open: async (page) => page.locator('.el-table__header-wrapper:visible'), seen: /[流瀏][灠覽]器版本/, wrong: /流灠/ },
  {
    issue: '#675', page: 'IPAM行動網路管理 › IP Pool管理 › Private Pool（篩選面板）', path: '/ipamMobile/#/pool',
    open: async (page) => { await button(page, /Private Pool/).click(); await page.waitForTimeout(1500); return filterPanel(page); },
    seen: /N[EF]\s*區域/, wrong: /NF\s*區域/,
  },
  {
    issue: '#675', page: 'IPAM行動網路管理 › TWNIC Pool 管理 › 行動網路（新增Pool 視窗標題）', path: '/ipamMobile/#/twnicpool/mobile',
    open: async (page) => { await button(page, /新增Pool/).click(); return page.locator('.el-dialog:visible .el-dialog__header, .el-drawer:visible header'); },
    seen: /TWNIC Pool/, wrong: /固定網路/,
    close: async (page) => { await page.keyboard.press('Escape'); },
  },
];

// 2026-10-27 重測錯字還在的頁（其他頁已修好；逾時的 3 頁跑不到判斷點，待查，不標）
const STILL_WRONG = new Set([
  '資產管理 › IP清除使用（清除確認視窗）',
  '資產管理 › Agent部署率（畫面與左側選單）',
  'FW規則檢視 › 防火牆Rule盤點（畫面與左側選單）',
]);
for (const c of CHECKS) {
  test(`${c.issue} ${c.page}：不該有「${c.wrong.source}」`, async ({ page }) => {
    test.fail(STILL_WRONG.has(c.page), `${c.page}_錯字還在。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）`);
    await page.goto(c.path);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    const where = await c.open(page);
    await expect.poll(async () => visibleText(where), { message: `沒看到「${c.seen.source}」：沒打開到 issue 說的位置，這項沒驗到`, timeout: 15_000 }).toMatch(c.seen);
    const text = await visibleText(where);
    const hits = [...text.matchAll(new RegExp(`.{0,20}(${c.seen.source}).{0,20}`, 'g'))].map((m) => m[0].replace(/\s+/g, ' ')).slice(0, 3);
    test.info().annotations.push({ type: '畫面上的字', description: hits.join(' ／ ') });
    await c.close?.(page).catch(() => {});
    expect(text, `${c.issue} 錯字還在`).not.toMatch(c.wrong);
  });
}
