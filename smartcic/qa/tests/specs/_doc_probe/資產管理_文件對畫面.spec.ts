// 暫用（唯讀）：資產管理 文件 vs 畫面，doc_verify_live 點不到的地方逐頁點開確認。只開頁籤、視窗、樹節點，Esc 關掉；不送出任何東西。用完刪掉。
import { test, type Page } from '@playwright/test';

type T = { 頁: string; url: string; 找: string[]; 先做?: (p: Page) => Promise<void> };
const norm = (s: string) => s.replace(/[\s/／]/g, '');

async function dump(p: Page) {
  return p.evaluate(() => {
    const vis = (e: Element) => !!((e as HTMLElement).offsetWidth || (e as HTMLElement).offsetHeight);
    const t: string[] = [document.body.innerText];
    for (const e of document.querySelectorAll('[title],[placeholder],[aria-label]')) if (vis(e)) t.push(e.getAttribute('title') || '', e.getAttribute('placeholder') || '', e.getAttribute('aria-label') || '');
    return t.join('\n');
  });
}
const btns = async (p: Page) => (await p.locator('button:visible').allInnerTexts()).map((s) => s.trim()).filter(Boolean);
const tab = (p: Page, name: string) => p.locator('.el-tabs__item:visible, [role=tab]:visible').filter({ hasText: name }).first().click({ timeout: 5000 }).catch(() => {});

const T: T[] = [
  { 頁: '個人IP配發狀態查詢', url: '/assetsmanager/#/dcnquery/personalIp', 找: ['批次清除', '清除使用', '資料來源比較', '目前網段', '顯示格式', '條列'],
    先做: async (p) => { // 左邊網段樹：點第一個網段的「→」
      await p.locator('.el-tree-node__content:visible').first().waitFor({ timeout: 20000 }).catch(() => {});
      const arrow = p.locator('.el-tree-node__content:visible').first().locator('button, i, svg').last();
      await arrow.click({ timeout: 5000 }).catch(() => p.locator('.el-tree-node__content:visible').first().click({ timeout: 5000 }).catch(() => {}));
      await p.waitForTimeout(4000);
    } },
  { 頁: '納管網段配發狀態', url: '/assetsmanager/#/dcnquery/ipstatusquery', 找: ['資料來源比較', '目前網段', '顯示格式', '條列'],
    先做: async (p) => { await p.locator('.el-tree-node__content:visible').first().click({ timeout: 15000 }).catch(() => {}); await p.waitForTimeout(4000); } },
  { 頁: '外部資料清除設定', url: '/assetsmanager/#/assets/expireSetting', 找: ['立即清除', '立刻清除'] },
  { 頁: 'IP配發申請', url: '/assetsmanager/#/assetsManager/userIpAllotment/apply', 找: ['匯出 Excel', '匯出', '重新申請'], 先做: async (p) => { await tab(p, '已退回'); await p.waitForTimeout(2500); } },
  { 頁: 'IP回收申請', url: '/assetsmanager/#/assetsManager/userIpRevoke/apply', 找: ['匯出 Excel', '匯出', '重新申請'], 先做: async (p) => { await tab(p, '已退回'); await p.waitForTimeout(2500); } },
  { 頁: '資產負責人變更', url: '/assetsmanager/#/assetsManager/userIpChange/apply', 找: ['匯出 Excel', '匯出', '重新申請'], 先做: async (p) => { await tab(p, '已退回'); await p.waitForTimeout(2500); } },
  { 頁: '資產負責人變更（新增視窗）', url: '/assetsmanager/#/assetsManager/userIpChange/apply', 找: ['單筆修改', '批次修改', '只顯示已變更', '只顯示己變更', '變更已勾選', '變更己勾選'],
    先做: async (p) => { await p.getByRole('button', { name: /新增/ }).first().click({ timeout: 8000 }).catch(() => {}); await p.waitForTimeout(3000); } },
  { 頁: 'IP配發許可', url: '/assetsmanager/#/assetsManager/userIpAllotment/approve', 找: ['匯出 Excel', '匯出', '顯示配發/使用狀態'] },
  { 頁: 'IP回收許可', url: '/assetsmanager/#/assetsManager/userIpRevoke/approve', 找: ['匯出 Excel', '匯出'] },
  { 頁: '資產負責人核可', url: '/assetsmanager/#/assetsManager/userIpChange/approve', 找: ['匯出 Excel', '匯出'] },
  { 頁: '查詢與報表', url: '/assetsmanager/#/assetsManager/IpStatusFilter', 找: ['新增報表', '儲存', '顯示欄位', '下載 CSV', '下載CSV', '比較運算子', '邏輯運算子'] },
  { 頁: '資產Dashboard', url: '/assetsmanager/#/dashboards/assets', 找: ['新增面板', '調整面板版面', '儲存', '預設面板', '重置', '清空', '面板設定'] },
  { 頁: '網通設備拓樸圖', url: '/assetsmanager/#/topology', 找: ['IP 切換', 'IP切換'] },
  { 頁: '資安查詢', url: '/assetsmanager/#/securitySearch', 找: ['不篩選', '不符合', 'NTP 明細', '資安細節', '分類過濾'] },
  { 頁: 'Scan 參數（新增視窗）', url: '/assetsmanager/#/scan/parameter', 找: ['掃描參數設定', '查看範例'],
    先做: async (p) => { await p.getByRole('button', { name: /新增/ }).first().click({ timeout: 8000 }).catch(() => {}); await p.waitForTimeout(2500); } },
  { 頁: 'IP資產批次變更', url: '/assetsmanager/#/assetsManager/multiStatusChange', 找: ['資料來源篩選'] },
  { 頁: '申請逾期通知設定', url: '/assetsmanager/#/appynotify', 找: ['內容', '信件內容', '郵件內容'] },
];

for (const t of T) {
  test(`資產管理 文件對畫面：${t.頁}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('about:blank');
    await page.goto(t.url);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(3000);
    if (t.先做) await t.先做(page);
    const text = norm(await dump(page));
    const b = await btns(page);
    const row = await page.locator('.el-table__body-wrapper tbody tr:visible').count();
    const cb = await page.locator('.el-table__body-wrapper tbody tr:visible .el-checkbox').count();
    console.log(`\n=== ${t.頁}（${page.url().replace(/^.*#/, '#')}）`);
    console.log('  按鈕:', b.join(' | ').slice(0, 300));
    console.log(`  表格列 ${row}、列上勾選框 ${cb}`);
    for (const w of t.找) console.log(`  ${text.includes(norm(w)) ? '有' : '沒有'}：${w}`);
    await page.keyboard.press('Escape').catch(() => {});
  });
}
