// IPAM 文件截圖：已完成、使用者批改過的頁（協調 session 維護）
import { type Locator, type Page } from '@playwright/test';
import { runDocs, type Doc, type Step, 表單, 視圖, 按鈕, 開頁, 開表單, 關表單, 點列按鈕, 欄位, 選, 確認框, 列, 頁籤, 點文字, 內框, 不截圖, 聯集, 頁籤元件, 列按鈕, 列按鈕步驟, 新增表單步驟, 主畫面, 儀表板步驟, 懸浮步驟, 元件步驟, 能力卡, 確認框步驟, 清掉 } from './ipam-doc-kit';

const DOCS: Doc[] = [
  { module: 'IPAM固網管理', page: '儀表板', url: '/ipamFixed/#/dashboard', steps: [
    儀表板步驟('儀表板', 'IP v4'),
    懸浮步驟('可配發數量提示', (p) => 能力卡(p).locator('td').filter({ hasText: /^\s*[1-9]\d*\s*$/ }).locator('a, span, u, div').last(), '可支援配發能力'),
    元件步驟('元件-總資源', '固網 Pool 總資源'), 元件步驟('元件-YoY', '年度 YoY 變化量'), 元件步驟('元件-配發狀態', '配發狀態'),
    元件步驟('元件-可支援配發能力', '可支援配發能力'), 元件步驟('元件-Top6', 'Top 6 滿載 Pool 使用率'), 元件步驟('元件-服務類型', '服務類型使用量分析'),
    儀表板步驟('儀表板IPv6', 'IP v6'),
  ] },
  { module: 'IPAM固網管理', page: 'TWNIC Pool 管理', url: '/ipamFixed/#/ipPool', steps: [
    主畫面('一開始的畫面'),
    新增表單步驟('新增Pool', /新增\s*Pool/),
    { label: '元件-工具列', section: 'step', run: async (p, shoot) => {
      await shoot(按鈕(p, /新增\s*Pool/).locator('xpath=ancestor::div[.//input][1]'));
    } },
    { label: '元件-頁籤', section: 'step', run: async (p, shoot) => {
      // 只裁兩個頁籤的範圍（整條頁籤列很寬、右邊都空白）：在兩個頁籤的聯集疊透明 div 再截
      const bar = p.locator('div').filter({ has: p.getByText('固定網路', { exact: true }) }).filter({ has: p.getByText('行動網路', { exact: true }) }).last();
      await bar.evaluate((el) => {
        const tabs = Array.from(el.querySelectorAll('*')).filter((e) => ['固定網路', '行動網路'].includes(e.textContent?.trim() || '') && e.children.length === 0)
          .map((e) => { let t = e as HTMLElement; while (t.parentElement && t.parentElement !== el && t.parentElement.getBoundingClientRect().width < 400) t = t.parentElement; return t.getBoundingClientRect(); });
        const r = el.getBoundingClientRect();
        const x2 = Math.max(...tabs.map((t) => t.right));
        const d = document.createElement('div');
        d.id = 'doc-tab-area';
        Object.assign(d.style, { position: 'absolute', left: `${r.left + scrollX}px`, top: `${r.top + scrollY}px`, width: `${x2 - r.left + 24}px`, height: `${r.height}px`, pointerEvents: 'none' });
        document.body.appendChild(d);
      });
      await shoot(p.locator('#doc-tab-area'));
      await p.evaluate(() => document.getElementById('doc-tab-area')?.remove());
    } },
    // 「按鈕功能」每顆按鈕一張圖（同資產模組文件）
    // IPv4、IPv6 兩顆一起截（同 Loopback；窗口 2026-10-16 批改：只截到 IPv6 不完整）
    { label: '按鈕-IPv4IPv6', section: 'button', run: async (p, shoot) => {
      await shoot(await 聯集(p, [p.getByText('IPv4', { exact: true }).first(), p.getByText('IPv6', { exact: true }).first()]));
    } },
    { label: '按鈕-進階篩選', section: 'button', run: async (p, shoot) => {
      const bar = 按鈕(p, /新增\s*Pool/).locator('xpath=ancestor::div[.//input][1]');
      // 搜尋框右端的篩選圖示＝.AdvanceFilter 裡最後一個圖示（2026-10-15 查 DOM）
      await p.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last();
      await pop.waitFor();
      await p.waitForTimeout(800);
      await shoot(pop);
      // 關掉篩選面板：重開這頁（點空白處會點到左側選單跳頁，2026-10-15 踩過）
      await 開頁(p, '/ipamFixed/#/ipPool');
    } },
    { label: '按鈕-匯出資料', section: 'button', run: async (p, shoot) => { await shoot(按鈕(p, /匯出資料/)); } },
    { label: '按鈕-新增Pool', section: 'button', run: async (p, shoot) => { await shoot(按鈕(p, /新增\s*Pool/)); } },
    { label: '按鈕-編輯', section: 'button', run: async (p, shoot) => {
      await shoot(p.locator('div.ipPool').filter({ hasText: '198.18.64.0/20' }).first().locator('button').first());
    } },
    { label: '元件-Pool卡片', section: 'step', run: async (p, shoot) => {
      await shoot(p.locator('div.ipPool').filter({ hasText: '198.18.64.0/20' }).first());
    } },
    { label: '編輯Pool', section: 'button', run: async (p, shoot) => {
      await p.locator('div.ipPool').filter({ hasText: '198.18.64.0/20' }).first().locator('button').first().click();
      await 表單(p).waitFor();
      await p.waitForTimeout(800);
      await shoot(表單(p));
      await 關表單(p);
    } },
    // 以下排在最後，不改前面的圖號（2026-10-16 核對）：行動網路頁籤的 Pool 不同、IPv6 的 Pool 不同，各拍一張；搜尋整條列
    { label: '行動網路頁籤', section: 'step', run: async (p, shoot) => {
      await p.locator('text=行動網路').filter({ hasNotText: '配發' }).first().click(); await p.waitForTimeout(2000); await p.mouse.move(2, 2);
      await shoot(視圖(p));
      await p.locator('text=固定網路').filter({ hasNotText: '配發' }).first().click(); await p.waitForTimeout(1500);
    } },
    { label: 'IPv6列表', section: 'step', run: async (p, shoot) => {
      await 點文字(p, 'IPv6'); await p.waitForTimeout(2000); await p.mouse.move(2, 2);
      await shoot(視圖(p));
      await 點文字(p, 'IPv4'); await p.waitForTimeout(1500);
    } },
    { label: '按鈕-搜尋', section: 'button', run: async (p, shoot) => {
      const 框 = p.getByRole('textbox', { name: '請輸入欲搜尋的網段' }).locator('xpath=ancestor::div[contains(@class,"el-input")][1]');
      await shoot(await 聯集(p, [框, p.locator('.mainContent .AdvanceFilter').last()]));
    } },
  ] },
  { module: 'IPAM固網管理', page: '固定網路配發', url: '/ipamFixed/#/allocate', steps: [
    主畫面('一開始的畫面'),
    頁籤元件('元件-頁籤', ['IP v4', 'IP v6']),
    // IPv6 頁籤有自己的配發列表，要單獨拍（2026-10-15 核對：已發佈版本只有頁籤，沒有 IPv6 列表）
    { label: 'IPv6列表', section: 'step', run: async (p, shoot) => {
      await 點文字(p, 'IP v6'); await p.waitForTimeout(1500); await p.mouse.move(2, 2);
      await shoot(視圖(p));
      await 點文字(p, 'IP v4'); await p.waitForTimeout(1500);
    } },
    { label: '元件-工具列', section: 'step', run: async (p, shoot) => { await shoot(按鈕(p, /新增配發/).locator('xpath=ancestor::div[.//input][1]')); } },
    { label: '按鈕-服務類別', section: 'button', run: async (p, shoot) => {
      const sel = 按鈕(p, /新增配發/).locator('xpath=ancestor::div[.//input][1]').locator('.el-select').first();
      await sel.click(); await p.waitForTimeout(800);
      await shoot(await 聯集(p, [sel, p.locator('.el-select-dropdown:visible').last()]));
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    } },
    { label: '按鈕-進階篩選', section: 'button', run: async (p, shoot) => {
      await p.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await 開頁(p, '/ipamFixed/#/allocate');
    } },
    { label: '按鈕-匯出資料', section: 'button', run: async (p, shoot) => { await shoot(按鈕(p, /匯出資料/)); } },
    { label: '按鈕-新增配發', section: 'button', run: async (p, shoot) => { await shoot(按鈕(p, /新增配發/)); } },
    { label: '展開明細', section: 'step', run: async (p, shoot) => {
      const row = 列(p, '198.18.64.0/24');
      await row.locator('.el-table__expand-icon').first().click(); await p.waitForTimeout(1500);
      const detail = row.locator('xpath=following-sibling::tr[1]');
      await shoot(await 聯集(p, [row, detail], 0));
      await row.locator('.el-table__expand-icon').first().click(); await p.waitForTimeout(600);
    } },
    列按鈕步驟('按鈕-拆分', (p) => 列(p, '198.18.64.0/24'), /拆分/),
    列按鈕步驟('按鈕-配發', (p) => 列(p, '203.0.113.64'), /配發/),
    列按鈕步驟('按鈕-編輯', (p) => 列(p, '198.18.64.0/24'), /編輯|el-icon-edit/),
    列按鈕步驟('按鈕-釋回', (p) => 列(p, '198.18.64.0/24'), /釋回|icon-recycle/),
    { label: '編輯視窗', section: 'button', run: async (p, shoot) => {
      await 點列按鈕(p, 列(p, '198.18.64.0/24'), /編輯|el-icon-edit/);
      await shoot(表單(p)); await 關表單(p);
    } },
    { label: '選網段', section: 'button', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /新增配發/));
      const f = 表單(p);
      await f.locator('.el-form-item').filter({ hasText: /CIDR/ }).locator('input').first().fill('28');
      await f.locator('.el-form-item').filter({ hasText: /數量/ }).locator('input').first().fill('1');
      // 表單要填好再拍（窗口 2026-10-16 批改：空表單看不出怎麼用）
      await 選(p, /區域/, '內湖');
      await 選(p, /服務類別/, 'IA');
      await 欄位(p, /配發對象/).locator('input').first().fill('IA 企業用戶');
      // 預設就是遞進式推薦，不用按；視窗去空白後一張就看得到選網段＋配發資訊，不再拍第二張（使用者 2026-10-15：兩張一樣）
      await p.waitForTimeout(1500);
      await shoot(f);
      await 關表單(p);
    } },
    // 新增配發的「顯示全部」模式（預設是遞進式推薦）；只拍不確定，拍完按取消
    { label: '新增配發顯示全部', section: 'button', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /新增配發/));
      const f = 表單(p);
      await f.getByText('顯示全部', { exact: true }).first().click();
      await p.waitForTimeout(1500);
      await shoot(f);
      await 關表單(p);
    } },
    { label: '拆分', section: 'button', run: async (p, shoot) => {
      const row = p.locator('.mainContent .el-table__body tr.el-table__row').filter({ hasText: '已配發' }).first();
      await 點列按鈕(p, row, /拆分|切分/);
      const f = 表單(p);
      await f.locator('.el-form-item').filter({ hasText: /起始網段/ }).locator('input').nth(1).fill('26').then(async () => { await p.keyboard.press('Tab'); await f.getByText('主網段切分').first().click(); }).catch(() => {});
      await p.waitForTimeout(1200);
      await shoot(f);
      await 關表單(p);
    } },
    確認框步驟('規劃改配發確認', (p) => 列(p, '203.0.113.64'), /配發/),
    確認框步驟('釋回確認', (p) => 列(p, '203.0.113.0/28'), /釋回|icon-recycle/),
    // 整條搜尋列：放大鏡到右端篩選圖示（2026-10-15 窗口要求；排在最後，不改前面的圖號）
    { label: '按鈕-搜尋', section: 'button', run: async (p, shoot) => {
      const 框 = p.getByRole('textbox', { name: '請輸入欲搜尋的配發網段' }).locator('xpath=ancestor::div[contains(@class,"el-input")][1]');
      await shoot(await 聯集(p, [框, p.locator('.mainContent .AdvanceFilter').last()]));
    } },
  ] },
];

runDocs(DOCS);
