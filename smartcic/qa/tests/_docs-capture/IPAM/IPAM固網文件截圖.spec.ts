// IPAM固網管理 其餘頁＋行網 SD 私有網路配發／變更歷程／系統設定（33 負責；只改這支）
// 主要功能說明＝整頁大圖（不框）＋每個元件一張；按鈕功能＝每顆按鈕本身一張，會開視窗的再一張視窗。
// 只看不改：新增／編輯視窗填好就按取消、刪除確認框按取消（AUTO_ 探索垃圾除外，2026-10-15 使用者同意清掉）。
import { type Locator, type Page } from '@playwright/test';
import { runDocs, type Doc, type Step, 表單, 視圖, 按鈕, 開表單, 關表單, 點列按鈕, 欄位, 確認框, 點文字, 不截圖, 聯集, 頁籤元件, 列按鈕步驟, 新增表單步驟, 確認框步驟, 主畫面, 列, 開頁, 選 } from './ipam-doc-kit';

const 表格 = (p: Page): Locator => p.locator('.mainContent .el-table').first();
const 第一列 = (p: Page): Locator => p.locator('.mainContent .el-table__body tr.el-table__row').first();
const 第二列 = (p: Page): Locator => p.locator('.mainContent .el-table__body tr.el-table__row').nth(1);
const 輸入框外框 = (l: Locator): Locator => l.locator('xpath=ancestor::div[contains(@class,"el-input")][1]');
// 整條搜尋列：放大鏡、狀態標籤、× 到右端篩選圖示都要在畫面裡（只截輸入框會切掉標籤與篩選圖示，2026-10-15 窗口退回）
const 整條搜尋列 = (p: Page, 框: Locator): Promise<Locator> => 聯集(p, [框, p.locator('.mainContent .AdvanceFilter').last()]);

const 截 = (label: string, section: Step['section'], el: (p: Page) => Locator | Promise<Locator>): Step => ({
  label, section, run: async (p, shoot) => { await p.mouse.move(2, 2); await shoot(await el(p)); },
});
const 先點 = (text: string): Step => ({ label: `_切到${text}`, section: 'step', run: async (p) => { await 點文字(p, text); await p.waitForTimeout(1500); throw new Error(不截圖); } });

/** 刪掉探索留下的 AUTO_ 垃圾選項（有就刪，沒有就略過；不截圖） */
const 刪探索垃圾 = (item: string): Step => ({
  label: `_刪除${item}`, section: 'step',
  run: async (p) => {
    const row = p.locator('.mainContent .el-table__body tr.el-table__row').filter({ hasText: item }).first();
    // 有 Pool 的業務部門用到它就不刪（2f 2026-10-15）：跑之前查，有用到時設 KEEP_AUTO=1
    if (process.env.KEEP_AUTO) { console.log(`[清垃圾] KEEP_AUTO，不刪 ${item}`); throw new Error(不截圖); }
    if (await row.count()) {
      await 點列按鈕(p, row, /刪除|el-icon-delete/, true);
      await 確認框(p).getByRole('button', { name: /^(確認|確定)$/ }).first().click();
      await p.waitForTimeout(1500);
      if (await row.count()) throw new Error(`${item} 沒刪掉，請手動刪除`);
      console.log(`[清垃圾] 已刪除 ${item}`);
    }
    throw new Error(不截圖);
  },
});

/** 系統設定（固網、行網同一種版面：左側類別、右側選項表、上方搜尋＋新增資料） */
function 設定頁步驟(類別首項: string, 示範: { 項目: string; 備註: string }): Step[] {
  const 搜尋框 = (p: Page) => 輸入框外框(p.getByRole('textbox', { name: '搜尋關鍵字' }));
  return [
    { label: '系統設定', section: 'main', run: async (p, shoot) => { await p.mouse.move(2, 2); await shoot(視圖(p)); } },
    { label: '元件-左側類別', section: 'step', run: async (p, shoot) => {
      // 左側類別清單＝含第一個類別文字、高度明顯比一行高的那一欄
      const col = p.locator('div').filter({ has: p.getByText(類別首項, { exact: true }) }).filter({ hasNotText: '新增資料' }).last();
      // 只截類別清單本身：上下貼齊最上與最下的類別，不帶右側表格與下方空白（窗口 2026-10-15 指定）
      // 定位到的可能只是一列（最內層），往上找到高度足夠、含全部類別的側欄
      const labels = await col.evaluate((el) => { let n = el; while (n.parentElement && n.getBoundingClientRect().height < 120) n = n.parentElement; return [...n.querySelectorAll('*')].filter((e) => e.childElementCount === 0 && (e.textContent || '').trim()).map((e) => (e.textContent || '').trim()); });
      await shoot(await 聯集(p, labels.map((t) => p.locator('.mainContent').getByText(t, { exact: true }).filter({ visible: true }).first()), 6));
    } },
    截('元件-選項列表', 'step', 表格),
    列按鈕步驟('按鈕-編輯', 第一列, /編輯|el-icon-edit/),
    // 這頁的「編輯」不是跳視窗，是整列變成輸入框、右邊出現「儲存」（2026-10-15 查畫面才發現，踩了表單逾時的坑）
    { label: '編輯中', section: 'step', run: async (p, shoot) => {
      await 第一列(p).locator('button').filter({ has: p.locator('i.el-icon-edit') }).first().click();
      await p.waitForTimeout(600);
      await p.mouse.move(2, 2); await p.waitForTimeout(500); // 把滑鼠移開，免得按鈕的提示框殘影入鏡
      await shoot(第一列(p));
      // 不送出：重新整理這頁，讓編輯狀態消失
      await p.reload(); await p.waitForLoadState('networkidle'); await p.waitForTimeout(1200);
    } },
    列按鈕步驟('按鈕-刪除', 第二列, /刪除|el-icon-delete/),
    確認框步驟('刪除確認', 第二列, /刪除|el-icon-delete/),
    { label: '元件-工具列', section: 'button', run: async (p, shoot) => { await shoot(await 聯集(p, [搜尋框(p), 按鈕(p, /新增資料/)])); } },
    截('按鈕-搜尋', 'button', 搜尋框),
    截('按鈕-新增資料', 'button', (p) => 按鈕(p, /新增資料/)),
    { label: '新增資料視窗', section: 'step', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /新增資料/));
      await 欄位(p, /項目/).locator('input').first().fill(示範.項目);
      await 欄位(p, /備註/).locator('input').first().fill(示範.備註);
      await shoot(表單(p));
      await 關表單(p); // 不送出
    } },
  ];
}

/** 變更歷程（固網、行網同一種版面） */
function 歷程頁步驟(): Step[] {
  const 操作類型 = (p: Page) => p.locator('.mainContent .el-select').first();
  const 搜尋框 = (p: Page) => 輸入框外框(p.getByRole('textbox', { name: '請輸入欲搜尋的關鍵字' }));
  const 進階 = (p: Page) => p.locator('.mainContent .AdvanceFilter button, .mainContent .el-input__suffix button, .mainContent .el-input__wrapper ~ button').first();
  return [
    { label: '變更歷程', section: 'main', run: async (p, shoot) => { await p.mouse.move(2, 2); await shoot(視圖(p)); } },
    頁籤元件('元件-頁籤', ['網段配發', 'Pool管理']),
    截('元件-異動列表', 'step', 表格),
    { label: 'Pool管理頁籤', section: 'step', run: async (p, shoot) => {
      await 點文字(p, 'Pool管理'); await p.waitForTimeout(2000); await p.mouse.move(2, 2);
      await shoot(視圖(p));
      await 點文字(p, '網段配發'); await p.waitForTimeout(1500);
    } },
    { label: '元件-工具列', section: 'button', run: async (p, shoot) => { await shoot(await 聯集(p, [p.locator('.mainContent').getByText('網段配發', { exact: true }).first(), 操作類型(p), 搜尋框(p), p.locator('.mainContent .AdvanceFilter').last()])); } },
    截('按鈕-操作類型', 'button', 操作類型),
    { label: '操作類型選單-網段配發', section: 'step', run: async (p, shoot) => {
      await 操作類型(p).click(); await p.waitForTimeout(800);
      await shoot(await 聯集(p, [操作類型(p), p.locator('.el-select-dropdown:visible').first()]));
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    } },
    { label: '操作類型選單-Pool管理', section: 'step', run: async (p, shoot) => {
      await 點文字(p, 'Pool管理'); await p.waitForTimeout(2000);
      await 操作類型(p).click(); await p.waitForTimeout(800);
      await shoot(await 聯集(p, [操作類型(p), p.locator('.el-select-dropdown:visible').first()]));
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
      await 點文字(p, '網段配發'); await p.waitForTimeout(1500);
    } },
    截('按鈕-搜尋', 'button', (p) => 整條搜尋列(p, 搜尋框(p))),
    截('按鈕-進階篩選', 'button', 進階),
    { label: '進階篩選視窗', section: 'step', run: async (p, shoot) => {
      await 進階(p).click(); await p.waitForTimeout(1000);
      const panel = p.locator('.el-popover:visible, .el-popper:visible, .AdvanceFilter .panel:visible, .el-dialog:visible').last();
      await shoot(panel);
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    } },
  ];
}

/** 行動網路變更歷程：整頁大圖拍預設（未篩選）畫面，不挑操作類型；詳細描述被截斷時靠滑鼠提示看全文（2026-10-15 窗口批改） */
function 行動歷程頁步驟(): Step[] {
  const 操作類型 = (p: Page) => p.locator('.mainContent .el-select').first();
  const 搜尋框 = (p: Page) => 輸入框外框(p.getByRole('textbox', { name: '請輸入欲搜尋的關鍵字' }));
  const 進階 = (p: Page) => p.locator('.mainContent .AdvanceFilter button, .mainContent .el-input__suffix button, .mainContent .el-input__wrapper ~ button').first();
  return [
    { label: '變更歷程', section: 'main', run: async (p, shoot) => { await p.mouse.move(2, 2); await shoot(視圖(p)); } },
    頁籤元件('元件-頁籤', ['網段配發', 'Pool管理']),
    截('元件-異動列表', 'step', 表格),
    { label: 'Pool管理頁籤', section: 'step', run: async (p, shoot) => {
      await 點文字(p, 'Pool管理'); await p.waitForTimeout(2000); await p.mouse.move(2, 2);
      await shoot(視圖(p));
      await 點文字(p, '網段配發'); await p.waitForTimeout(1500);
    } },
    { label: '元件-工具列', section: 'button', run: async (p, shoot) => { await shoot(await 聯集(p, [p.locator('.mainContent').getByText('網段配發', { exact: true }).first(), 操作類型(p), 搜尋框(p), p.locator('.mainContent .AdvanceFilter').last()])); } },
    截('按鈕-操作類型', 'button', 操作類型),
    { label: '操作類型選單-網段配發', section: 'step', run: async (p, shoot) => {
      await 操作類型(p).click(); await p.waitForTimeout(800);
      await shoot(await 聯集(p, [操作類型(p), p.locator('.el-select-dropdown:visible').first()]));
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    } },
    { label: '操作類型選單-Pool管理', section: 'step', run: async (p, shoot) => {
      await 點文字(p, 'Pool管理'); await p.waitForTimeout(2000);
      await 操作類型(p).click(); await p.waitForTimeout(800);
      await shoot(await 聯集(p, [操作類型(p), p.locator('.el-select-dropdown:visible').first()]));
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
      await 點文字(p, '網段配發'); await p.waitForTimeout(1500);
    } },
    截('按鈕-搜尋', 'button', (p) => 整條搜尋列(p, 搜尋框(p))),
    截('按鈕-進階篩選', 'button', 進階),
    { label: '進階篩選視窗', section: 'step', run: async (p, shoot) => {
      await 進階(p).click(); await p.waitForTimeout(1000);
      const panel = p.locator('.el-popover:visible, .el-popper:visible, .AdvanceFilter .panel:visible, .el-dialog:visible').last();
      await shoot(panel);
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    } },
    // 詳細描述：滑鼠停上去看提示（規範二：有實際資料的提示，只截那一列＋提示，框住停的那格與提示）
    { label: '詳細描述提示', section: 'step', run: async (p, shoot) => {
      const row = p.locator('.mainContent .el-table__body tr.el-table__row').nth(1);
      const cell = row.locator('td').nth(3);
      await 開頁(p, '/ipamMobile/#/mobileHistory'); // 進階篩選面板關不掉，重開頁才不會蓋住列表
      await p.waitForTimeout(800);
      const box = await cell.boundingBox();
      if (!box) throw new Error('找不到詳細描述那一格');
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(900);
      const tip = p.locator('.el-tooltip__popper:visible, .el-popper:visible').last();
      await shoot(await 聯集(p, [row, tip]), [cell, tip]);
      await p.mouse.move(2, 2); await p.waitForTimeout(400);
    } },
  ];
}

const DOCS: Doc[] = [
  { module: 'IPAM固網管理', page: '系統設定', url: '/ipamFixed/#/fixedSetting', steps: [
    刪探索垃圾('AUTO_72126'),
    刪探索垃圾('AUTO_27683'),
    ...設定頁步驟('Fixed', { 項目: '新竹', 備註: '竹科機房' }),
  ] },
  { module: 'IPAM固網管理', page: '變更歷程', url: '/ipamFixed/#/fixedHistory', steps: 歷程頁步驟() },
  { module: 'IPAM行動網路管理', page: 'SD 私有網路配發', url: '/ipamMobile/#/sdAllocate', steps: [
    { label: '一開始的畫面', section: 'main', run: async (p, shoot) => { await p.mouse.move(2, 2); await shoot(視圖(p)); } },
    頁籤元件('元件-部門頁籤', ['IP網路部', '固定網路部', 'NT & SITC', 'RAN', 'CS', 'TST', 'Other']),
    截('元件-Pool列表', 'step', 表格),
    // 編輯／刪除：拍按鈕與視窗後按取消，不改資料（示範列 100.65.0.0/24）
    列按鈕步驟('按鈕-編輯', (p) => 列(p, '100.65.0.0/24'), /編輯|el-icon-edit/),
    { label: '編輯視窗', section: 'button', run: async (p, shoot) => {
      await 點列按鈕(p, 列(p, '100.65.0.0/24'), /編輯|el-icon-edit/);
      await shoot(表單(p)); await 關表單(p);
    } },
    列按鈕步驟('按鈕-刪除', (p) => 列(p, '100.65.0.0/24'), /刪除|el-icon-delete/),
    確認框步驟('刪除確認', (p) => 列(p, '100.65.0.0/24'), /刪除|el-icon-delete/),
    { label: '按鈕-進階篩選', section: 'button', run: async (p, shoot) => {
      await p.locator('.mainContent .AdvanceFilter').last().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await 開頁(p, '/ipamMobile/#/sdAllocate');
    } },
    // 勾選列後工具列會多出「批次刪除」；確認框按取消，不刪資料
    { label: '按鈕-批次刪除', section: 'button', run: async (p, shoot) => {
      await 列(p, '100.65.0.0/24').locator('label.el-checkbox').first().click();
      await p.waitForTimeout(800);
      await shoot(按鈕(p, /批次刪除/));
    } },
    { label: '批次刪除確認', section: 'button', run: async (p, shoot) => {
      await 按鈕(p, /批次刪除/).click();
      await 確認框(p).waitFor(); await p.waitForTimeout(500);
      await shoot(確認框(p));
      await 確認框(p).getByRole('button', { name: /^取消$/ }).first().click();
      await p.waitForTimeout(500);
    } },
    { label: '_取消勾選', section: 'step', run: async (p) => {
      await 列(p, '100.65.0.0/24').locator('label.el-checkbox').first().click();
      await p.waitForTimeout(500);
      throw new Error(不截圖);
    } },
    { label: '元件-工具列', section: 'button', run: async (p, shoot) => {
      await shoot(await 聯集(p, [輸入框外框(p.getByRole('textbox', { name: '請輸入欲搜尋的網段' })), 按鈕(p, /新增\s*Pool/)]));
    } },
    截('按鈕-搜尋', 'button', (p) => 整條搜尋列(p, 輸入框外框(p.getByRole('textbox', { name: '請輸入欲搜尋的網段' })))),
    截('按鈕-匯出資料', 'button', (p) => 按鈕(p, /匯出資料/)),
    { label: '匯出對話框', section: 'button', run: async (p, shoot) => {
      await 按鈕(p, /匯出資料/).click();
      await p.waitForTimeout(1000);
      await shoot(p.locator('.el-dialog:visible, div.panel:visible').last());
      await p.locator('.el-dialog:visible, div.panel:visible').last().getByRole('button', { name: /^取消$/ }).first().click().catch(() => p.keyboard.press('Escape'));
      await p.waitForTimeout(500);
    } },
    截('按鈕-新增Pool', 'button', (p) => 按鈕(p, /新增\s*Pool/)),
    // 填好的表單（部門、起始網段、/24、數量 2），讓分配預覽列出網段；拍完按取消，不送出（2026-10-16 窗口要求）
    { label: '新增Pool', section: 'button', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /新增\s*Pool/));
      await 選(p, /部門/, 'IP網路部');
      await 欄位(p, /起始網段/).locator('input').first().fill('100.68.0.0');
      await 表單(p).getByText('/24', { exact: true }).first().click();
      // 數量 30：預覽框剛好填滿、不出現捲軸（12～16 會留大片空白，2026-10-16 實測）
      await 表單(p).locator('input[placeholder="網段數量"]').fill('30');
      await p.keyboard.press('Tab');
      await 欄位(p, /說明/).locator('input, textarea').first().fill('IDC 擴建預留');
      // 註：這張圖在 spec 外以視窗高 676 單獨拍（面板剛好貼齊底部按鈕，底部空白約一行按鈕高）；spec 的視窗高度由設定檔決定、不在這一步改，所以完整重跑 SD 時這張會變回較高的版本。
      await p.waitForTimeout(1500);
      // 四個角拿掉圓角與陰影（規範二：角不能露出後面的顏色）
      await 表單(p).evaluate((el) => { (el as HTMLElement).style.borderRadius = '0'; (el as HTMLElement).style.boxShadow = 'none'; (el as HTMLElement).style.overflow = 'hidden'; });
      await shoot(表單(p));
      await 關表單(p);
    } },
    // 成功訊息：用臨時網段 100.127.0.0/24 新增再刪除（跑完不留資料；改資料前後要拿鎖）
    { label: '新增成功', section: 'step', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /新增\s*Pool/));
      await 選(p, /部門/, 'IP網路部');
      await 欄位(p, /起始網段/).locator('input').first().fill('100.127.0.0');
      await 表單(p).getByText('/24', { exact: true }).first().click();
      await 表單(p).locator('input[placeholder="網段數量"]').fill('1');
      await 欄位(p, /說明/).locator('input, textarea').first().fill('臨時驗證用');
      await 表單(p).getByRole('button', { name: /^儲存$/ }).click();
      const toast = p.locator('.el-message:visible').first();
      await toast.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      await shoot(toast);
    } },
    { label: '刪除成功', section: 'step', run: async (p, shoot) => {
      await 點列按鈕(p, 列(p, '100.127.0.0/24'), /刪除|el-icon-delete/, true);
      await 確認框(p).getByRole('button', { name: /^(確認|確定)$/ }).first().click();
      const toast = p.locator('.el-message:visible').first();
      await toast.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      await shoot(toast);
    } },
  ] },
  { module: 'IPAM行動網路管理', page: '變更歷程', url: '/ipamMobile/#/mobileHistory', steps: 行動歷程頁步驟() },
  { module: 'IPAM行動網路管理', page: '系統設定', url: '/ipamMobile/#/mobileSetting', steps: 設定頁步驟('網段群組', { 項目: 'TPE_IP-table', 備註: '台北機房' }) },
  { module: 'IPAM固網管理', page: 'Loopback&WAN服務', url: '/ipamFixed/#/serviceFixed', steps: [
    主畫面('一開始的畫面'),
    頁籤元件('元件-頁籤', ['Loopback 服務', 'WAN 服務']),
    { label: '元件-工具列', section: 'step', run: async (p, shoot) => { await shoot(按鈕(p, /新增配發/).locator('xpath=ancestor::div[.//input][1]')); } },
    { label: 'Loopback搜尋框', section: 'button', run: async (p, shoot) => {
      await shoot(await 整條搜尋列(p, p.locator('input[placeholder="請輸入欲搜尋的 IP Address"]').locator('xpath=ancestor::div[.//input][1]')));
    } },
    { label: 'Loopback展開明細', section: 'button', run: async (p, shoot) => {
      const row = 列(p, '核心路由器 Loopback');
      await row.locator('.el-table__expand-icon').click();
      await p.waitForTimeout(800);
      await shoot(p.locator('.mainContent .el-table__expanded-cell:visible').first());
      await row.locator('.el-table__expand-icon').click();
      await p.waitForTimeout(500);
    } },
    // IPv4、IPv6 兩顆一起截（窗口 2026-10-16 批改：只截到 IPv6 不完整）
    { label: '按鈕-IPv4IPv6', section: 'button', run: async (p, shoot) => { await shoot(await 聯集(p, [p.getByText('IPv4', { exact: true }).first(), p.getByText('IPv6', { exact: true }).first()])); } },
    { label: '按鈕-進階篩選', section: 'button', run: async (p, shoot) => {
      await p.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await 開頁(p, '/ipamFixed/#/serviceFixed');
    } },
    { label: '按鈕-匯出資料', section: 'button', run: async (p, shoot) => { await shoot(按鈕(p, /匯出資料/)); } },
    { label: '按鈕-新增配發', section: 'button', run: async (p, shoot) => { await shoot(按鈕(p, /新增配發/)); } },
    { label: '新增Loopback', section: 'button', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /新增配發/));
      await 選(p, /NE 區域/, '全區');
      await 選(p, /來源網段/, '203.0.113.32/28');
      await 欄位(p, /用途/).locator('input, textarea').first().fill('核心路由器 Loopback');
      await p.waitForTimeout(800);
      await shoot(表單(p)); await 關表單(p);
    } },
    { label: '按鈕-區域', section: 'button', run: async (p, shoot) => {
      const sel = 按鈕(p, /新增配發/).locator('xpath=ancestor::div[.//input][1]').locator('.el-select').first();
      await sel.click(); await p.waitForTimeout(800);
      await shoot(await 聯集(p, [sel, p.locator('.el-select-dropdown:visible').last()]));
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    } },
    列按鈕步驟('按鈕-編輯', (p) => 列(p, '核心路由器 Loopback'), /編輯|el-icon-edit/),
    { label: '編輯視窗', section: 'button', run: async (p, shoot) => {
      await 點列按鈕(p, 列(p, '核心路由器 Loopback'), /編輯|el-icon-edit/);
      await shoot(表單(p)); await 關表單(p);
    } },
    列按鈕步驟('按鈕-取消', (p) => 列(p, '核心路由器 Loopback'), /取消|icon-recycle/),
    確認框步驟('取消確認', (p) => 列(p, '核心路由器 Loopback'), /取消|icon-recycle/),
    { label: 'WAN服務頁籤', section: 'step', run: async (p, shoot) => {
      await 點文字(p, 'WAN 服務');
      await p.waitForTimeout(1500);
      await shoot(視圖(p));
    } },
    { label: '新增WAN', section: 'button', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /新增/));
      await 選(p, /網段來源/, '203.0.113.48/28');   // 不要選整個 Pool 203.0.113.0/24
      await 表單(p).locator('div').filter({ hasText: /^\s*203\.0\.113\.56\/30\s*$/ }).last().click().catch(() => {});
      // 表單要填好再拍（窗口 2026-10-16 批改）：區域、甲乙端 Device／Port、用途；拍完按取消
      await 選(p, /NE 區域/, '內湖');
      const dev = 表單(p).locator('.el-form-item').filter({ hasText: 'Device' });
      const prt = 表單(p).locator('.el-form-item').filter({ hasText: 'Port' });
      await dev.nth(0).locator('input').first().fill('NH-PE03');
      await dev.nth(1).locator('input').first().fill('客戶端路由器');
      await prt.nth(0).locator('input').first().fill('Gi0/0/3');
      await prt.nth(1).locator('input').first().fill('Gi0/2');
      await 欄位(p, /用途/).locator('input').first().fill('企業專線 WAN');
      await p.waitForTimeout(800);
      await shoot(表單(p)); await 關表單(p);
    } },
    // ── WAN 頁籤的搜尋框、進階篩選、列上按鈕、展開明細、編輯視窗（2026-10-15 探測：WAN 與 Loopback 各自不同，分開核對）──
    { label: 'WAN搜尋框', section: 'button', run: async (p, shoot) => {
      await shoot(await 整條搜尋列(p, p.locator('input[placeholder="請輸入欲搜尋的配發網段"]').locator('xpath=ancestor::div[.//input][1]')));
    } },
    { label: 'WAN進階篩選', section: 'button', run: async (p, shoot) => {
      await p.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await 開頁(p, '/ipamFixed/#/serviceFixed');
      await 點文字(p, 'WAN 服務');
      await p.waitForTimeout(1200);
    } },
    { label: 'WAN展開明細', section: 'button', run: async (p, shoot) => {
      const row = 列(p, '企業專線 WAN');
      await row.locator('.el-table__expand-icon').click();
      await p.waitForTimeout(800);
      await shoot(p.locator('.mainContent .el-table__expanded-cell:visible').first());
      await row.locator('.el-table__expand-icon').click();
      await p.waitForTimeout(500);
    } },
    列按鈕步驟('WAN按鈕-編輯', (p) => 列(p, '企業專線 WAN'), /編輯|el-icon-edit/),
    { label: 'WAN編輯視窗', section: 'button', run: async (p, shoot) => {
      await 點列按鈕(p, 列(p, '企業專線 WAN'), /編輯|el-icon-edit/);
      await shoot(表單(p)); await 關表單(p);
    } },
    // 取消 WAN 只拍按鈕（hover 不點擊），示範資料不能被取消掉
    列按鈕步驟('WAN按鈕-取消', (p) => 列(p, '企業專線 WAN'), /取消|icon-recycle/),
    // 取消的確認框與取消後的結果：另建一筆臨時 WAN（203.0.113.56/30，避開示範的兩筆）→ 取消 → 拍 → 結束時已不在列表（不留資料）
    { label: 'WAN取消確認', section: 'button', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /新增配發/));
      await 選(p, /網段來源/, '203.0.113.48/28');
      await 表單(p).locator('div').filter({ hasText: /^\s*203\.0\.113\.56\/30\s*$/ }).last().click();
      await 選(p, /NE 區域/, '內湖');
      const dev = 表單(p).locator('.el-form-item').filter({ hasText: 'Device' });
      const prt = 表單(p).locator('.el-form-item').filter({ hasText: 'Port' });
      await dev.nth(0).locator('input').first().fill('NH-PE01');
      await dev.nth(1).locator('input').first().fill('臨時路由器');
      await prt.nth(0).locator('input').first().fill('Gi0/0/9');
      await prt.nth(1).locator('input').first().fill('Gi0/9');
      await 欄位(p, /用途/).locator('input').first().fill('臨時線路');
      await 欄位(p, /說明/).locator('input, textarea').first().fill('取消驗證用');
      await 表單(p).getByRole('button', { name: /^確定$/ }).click();
      await p.waitForTimeout(2000);
      await 點列按鈕(p, 列(p, '臨時線路'), /取消|icon-recycle/, true);
      await shoot(確認框(p));
      await 確認框(p).getByRole('button', { name: /^(確認|確定)$/ }).first().click();
      await p.waitForTimeout(300);
    } },
    { label: 'WAN取消後列表', section: 'step', run: async (p, shoot) => {
      // 「取消成功」提示會在數秒後消失，要趁它還在時拍，並用框框出來（規範二：文字講大畫面的一部分要加框）
      const toast = p.locator('.el-message:visible').first();
      await toast.waitFor({ state: 'visible', timeout: 4000 }).catch(() => {});
      await shoot(視圖(p), toast);
    } },
  ] },
  // 2026-10-16 固網組 65（窗口 93 派工）：固定網路配發 子類別＝Loopback／WAN 列上的「Loopback／WAN」連結與「＋」。
  // 另開資料夾補拍，不重拍已核可的 01～20；拍完把圖改名成 21～ 放回 固定網路配發/。只看不存：「＋」開的視窗按取消。
  // WAN 列的「＋」開的新增 WAN 服務視窗，網段來源沒有帶入（Loopback 有）→ 列問題清單，不拍視窗。
  { module: 'IPAM固網管理', page: '固定網路配發/_補拍Loopback', url: '/ipamFixed/#/allocate', steps: [
    ...(['Loopback', 'WAN'] as const).flatMap((kind): Step[] => {
      const 列的 = (p: Page) => 列(p, kind === 'Loopback' ? '203.0.113.32/28' : '203.0.113.48/28');
      // 滑鼠提示有實際資料（規範二）：截「這一列＋浮出的提示」，框「停的那個元素＋提示」
      const 提示步驟 = (label: string, el: (p: Page) => Locator): Step => ({ label, section: 'step', run: async (p, shoot) => {
        const t = el(p);
        await t.hover(); await p.waitForTimeout(1000);
        const tip = p.locator('.el-popper:visible, [role=tooltip]:visible').last();
        await tip.waitFor();
        await shoot(await 聯集(p, [列的(p), tip]), [t, tip]);
        await p.mouse.move(2, 2); await p.waitForTimeout(600);
      } });
      const steps: Step[] = [
        提示步驟(`${kind}連結`, (p) => 列的(p).locator('a.btnAdd').first()),
        提示步驟(`${kind}新增按鈕`, (p) => 列的(p).locator('button.is-text').first()),
      ];
      if (kind === 'Loopback') steps.push({ label: 'Loopback新增帶入來源', section: 'step', run: async (p, shoot) => {
        await 列的(p).locator('button.is-text').first().click();
        await 表單(p).waitFor(); await p.waitForTimeout(1500);
        // 截圖時視窗高度改成依內容（645px，奇數），垂直置中後上下緣落在 .5 像素，會多截到 1px 頁首（深色）／後面列表（窗口 93 2026-10-16 量到 23 上緣 94、下緣 210）。
        // 先照 runDocs 的方式縮一次量上緣，是小數就把畫面高度改成奇數，讓上下緣落在整數像素；截完還原
        const 小數 = await 表單(p).evaluate((el: HTMLElement) => {
          const body = Array.from(el.querySelectorAll<HTMLElement>('*')).filter((e) => { const cs = getComputedStyle(e); const inner = Math.max(...Array.from(e.children).map((c) => (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight), 0); return e.clientHeight > 200 && inner > 0 && e.clientHeight - inner > 60 && (/auto|scroll|hidden/.test(cs.overflowY) || e.style.height); });
          const t = body.sort((a, b) => b.clientHeight - a.clientHeight)[0];
          if (!t) return false;
          const saved = [t.style.height, t.style.flex, el.style.height];
          const inner = Math.max(...Array.from(t.children).map((c) => (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight));
          t.style.height = `${inner + 16}px`; t.style.flex = 'none'; el.style.height = 'auto';
          const top = el.getBoundingClientRect().top;
          [t.style.height, t.style.flex, el.style.height] = saved;
          return top % 1 !== 0;
        });
        if (小數) { await p.setViewportSize({ width: 1600, height: 999 }); await p.waitForTimeout(600); }
        await shoot(表單(p));
        await 關表單(p);
        await p.setViewportSize({ width: 1600, height: 1000 });
      } });
      return steps;
    }),
  ] },
];

runDocs(DOCS);
