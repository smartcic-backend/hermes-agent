import fs from 'node:fs';
import path from 'node:path';
import { test, type Locator, type Page } from '@playwright/test';
import { captureDocShot, resetDocShots } from '../../doc-capture';

/**
 * 五期 Test Plan 2.3（資訊安全檢測盤點模組）預期／實際截圖（2026-10-30）。
 * 在 .90 拍：.89 沒有 Agent 盤點資料（CPE、KBID、機關設備都是 0 筆）。
 * 只看不改：對話框一律不按儲存／確定匯出，每段結束重新整理頁面。
 * 登入：node scripts/_login_save_state.mjs --base=http://10.11.233.90/ --out=tests/_docs-capture/.auth/state_90.json
 */
test.use({
  baseURL: 'http://10.11.233.90',
  storageState: path.join(__dirname, '..', '..', '.auth', 'state_90.json'),
  viewport: { width: 1600, height: 900 },
});

const MODULE = 'VANS驗收/2.3';

function dialog(page: Page): Locator {
  return page.locator('.panel:visible, .el-dialog:visible').last();
}

test('VANS 2.3 截圖', async ({ page }) => {
  test.setTimeout(900000);
  page.setDefaultTimeout(20000);
  const problems: string[] = [];
  const main = page.locator('.mainContent');
  const btn = (name: string) => main.locator('button', { hasText: name }).first();
  const open = async (url: string) => {
    // 只換 hash 不會重載，上一段的對話框會留著擋點擊；先離開再進來
    await page.goto('about:blank');
    await page.goto(url); await page.waitForLoadState('networkidle'); await page.waitForTimeout(3000);
  };
  const shot = async (pg: string, label: string, target: Locator | Page, highlight?: Locator | Locator[]) => {
    try {
      await page.mouse.move(5, 5);
      await captureDocShot(target, { module: MODULE, page: pg, label, highlight });
    } catch (e) { problems.push(`${pg}/${label}：${(e as Error).message.split('\n')[0]}`); }
  };
  const part = async (name: string, fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { problems.push(`${name}：${(e as Error).message.split('\n')[0]}`); }
  };

  // 2.3.1 機關總覽管理
  for (const p of ['2.3.1', '2.3.2', '2.3.3', '2.3.4', '2.3.5', '2.3.6', '2.3.7']) resetDocShots({ module: MODULE, page: p });
  await open('/gcb/#/orgManage');
  await shot('2.3.1', '預期-整頁', page, [main.locator('.el-table').first(), btn('機關管理'), btn('機關設備管理')]);
  await part('2.3.1 機關管理', async () => {
    await btn('機關管理').click(); await page.waitForTimeout(2000);
    await shot('2.3.1', '實際-機關管理', dialog(page), dialog(page).locator('button', { hasText: '新增機關' }));
  });
  await open('/gcb/#/orgManage');
  await part('2.3.1 機關設備管理', async () => {
    await btn('機關設備管理').click(); await page.waitForTimeout(3000);
    // 清單是「帳號 中文名」，doc-capture 的人名規則認不得；把姓名那段的位置（相對對話框）存下來，截完再打馬賽克
    const dlg = dialog(page);
    const rects = await dlg.evaluate((root) => {
      const base = root.getBoundingClientRect(); const out: number[][] = [];
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const t = n.textContent || ''; const m = t.match(/^(\S+)\s+(\S+)\s+([A-Za-z][\w.-]+)\s+(\S+)\s*$/);
        if (!m || !/^\d+\.\d+\.\d+\.\d+$/.test(m[1])) continue;
        const start = t.indexOf(m[3], m[1].length + m[2].length);
        const r = document.createRange(); r.setStart(n, start); r.setEnd(n, t.length);
        for (const c of Array.from(r.getClientRects())) if (c.height > 0 && c.bottom <= base.bottom) out.push([c.left - base.left, c.top - base.top, c.width, c.height]);
      }
      return out;
    });
    fs.writeFileSync(path.resolve(__dirname, '..', '..', '..', '..', '員工', '文件員', 'docs-capture', 'VANS驗收', '2.3', '2.3.1', 'mosaic.json'), JSON.stringify({ file: '03-實際-機關設備管理.png', rects }));
    await shot('2.3.1', '實際-機關設備管理', dlg, dlg.locator('.el-transfer, .el-transfer-panel').first());
  });

  // 2.3.2 資產CPE查詢
  await open('/gcb/#/CPE');
  await part('2.3.2 搜尋條件', async () => {
    await btn('搜尋條件').click(); await page.waitForTimeout(1500);
    await shot('2.3.2', '預期-搜尋條件', page, page.locator('.el-popover:visible, .panel:visible').last());
  });
  await open('/gcb/#/CPE');
  await part('2.3.2 CVE明細', async () => {
    const cell = main.locator('.el-table__body tr').first().locator('td').last();
    await shot('2.3.2', '預期-整頁', page, [main.locator('.el-table').first()]);
    await cell.locator('span, a, button, div').first().click(); await page.waitForTimeout(2500);
    await shot('2.3.2', '實際-CVE項目詳細資訊', dialog(page));
  });

  // 2.3.3 資產CPE匯出、2.3.5 資產KBID匯出
  for (const [pg, url] of [['2.3.3', '/gcb/#/CPE'], ['2.3.5', '/gcb/#/KBID']]) {
    await open(url);
    await part(`${pg} 匯出`, async () => {
      await btn('匯出資料').click(); await page.waitForTimeout(1500);
      const dlg = dialog(page);
      await dlg.locator('.el-select').first().click(); await page.waitForTimeout(800);
      await shot(pg, '預期-匯出格式選項', dlg, page.locator('.el-select-dropdown:visible').last());
      await page.locator('.el-select-dropdown__item:visible').filter({ hasText: '政府規範匯出' }).first().click();
      await page.waitForTimeout(1200);
      await shot(pg, '實際-政府規範匯出', dlg, dlg.locator('.el-select').first());
    });
  }

  // 2.3.4 資產KBID查詢
  await open('/gcb/#/KBID');
  await shot('2.3.4', '預期-整頁', page, [main.locator('.el-table').first(), btn('搜尋條件')]);
  await part('2.3.4 搜尋條件', async () => {
    await btn('搜尋條件').click(); await page.waitForTimeout(1500);
    // 整頁截會把底下「負責人」欄的馬賽克打在搜尋面板上，只截面板本身
    await shot('2.3.4', '預期-搜尋條件', page.locator('.el-popover:visible, .panel:visible').last());
  });
  await open('/gcb/#/KBID');
  await part('2.3.4 安裝紀錄', async () => {
    await main.locator('.el-table__body tr').first().locator('td').last().locator('button, i, svg, span').first().click();
    await page.waitForTimeout(2500);
    await shot('2.3.4', '實際-安裝紀錄總覽', dialog(page));
  });

  // 2.3.6 資產弱點修補
  await open('/gcb/#/assetWeaknessList');
  await shot('2.3.6', '預期-整頁', page, [
    page.getByText('資產 IP 檢視').first(),
    main.locator('.el-table th').filter({ hasText: 'CVE弱點修補進度' }).first(),
  ]);
  await part('2.3.6 編輯', async () => {
    await main.locator('.el-table__body tr').first().locator('td').last().locator('button, i, svg').first().click();
    await page.waitForTimeout(3500);
    const dlg = dialog(page);
    await shot('2.3.6', '實際-弱點修補管理', dlg, [
      dlg.locator('.el-radio-group, .el-tabs__header').first(),
      dlg.locator('th').filter({ hasText: '改善措施' }).first(),
    ]);
    await dlg.locator('.el-table__body tr').first().locator('.el-select').first().click(); await page.waitForTimeout(1200);
    await shot('2.3.6', '實際-改善措施類別', dlg, page.locator('.el-select-dropdown:visible').last());
  });
  await part('2.3.6 檢視模式', async () => {
    await open('/gcb/#/assetWeaknessList');
    await page.getByText('資產 CPE 檢視').first().click(); await page.waitForTimeout(3000);
    await shot('2.3.6', '補-資產CPE檢視', page, page.getByText('資產 CPE 檢視').first());
    await page.getByText('CVE 弱點檢視').first().click(); await page.waitForTimeout(3000);
    await shot('2.3.6', '補-CVE弱點檢視', page, page.getByText('CVE 弱點檢視').first());
  });

  // 2.3.7 組態模組排程管理
  await open('/gcb/#/gcbSchedule');
  await shot('2.3.7', '預期-整頁', page, [main.locator('.el-table').first(), btn('新增')]);
  await part('2.3.7 新增', async () => {
    await btn('新增').click(); await page.waitForTimeout(2000);
    const dlg = dialog(page);
    const type = dlg.locator('.el-form-item').filter({ hasText: '排程型態' }).locator('.el-select').first();
    await type.click(); await page.waitForTimeout(800);
    await shot('2.3.7', '實際-排程型態選項', dlg, page.locator('.el-select-dropdown:visible').last());
    await page.locator('.el-select-dropdown__item:visible').filter({ hasText: 'CPE字典檔線上更新' }).first().click();
    await page.waitForTimeout(1200);
    await shot('2.3.7', '實際-新增排程', dlg, dlg.locator('.el-form-item').filter({ hasText: '排程' }).nth(2));
  });

  console.log(`[2.3 截圖] 問題 ${problems.length}：\n  - ${problems.join('\n  - ')}`);
});
