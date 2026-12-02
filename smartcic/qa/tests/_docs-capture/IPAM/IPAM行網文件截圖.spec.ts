// IPAM行動網路管理 其餘頁（行網 session playwrightagent-62 負責；只改這支）
import { type Locator, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import { runDocs, type Doc, type Step, 表單, 視圖, 按鈕, 開頁, 開表單, 關表單, 點列按鈕, 欄位, 選, 確認框, 列, 頁籤, 點文字, 內框, 不截圖, 聯集, 頁籤元件, 列按鈕, 列按鈕步驟, 新增表單步驟, 主畫面, 儀表板步驟, 懸浮步驟, 元件步驟, 能力卡, 確認框步驟, 清掉 } from './ipam-doc-kit';

/** 新增 TWNIC Pool（行動網路頁，iframe 內）。withShots=true 時拍一張：送出後的列表＋紅框框「資料新增成功」提示（規範二 成功訊息）。
 *  會建立資料：沒有設 DOC_ALLOW_CREATE=1 時只開視窗、填好後按取消（重跑不會誤建）；設之前要先拿 state/ipam-lock.txt 並經使用者同意。 */
async function twnicAdd(p: Page, shoot: (t: Locator, hl?: Locator | Locator[]) => Promise<void>, tab: 'IPv4' | 'IPv6', ip: string, cidr: string, note: string, withShots: boolean) {
  const fr = 內框(p);
  if (tab === 'IPv6') { await fr.getByText('IPv6', { exact: true }).first().click(); await p.waitForTimeout(1200); }
  // 已經建立過的示範 Pool 不重建（只拍填好的視窗後取消）
  const exists = (await fr.locator('body').innerText()).includes(`${ip}/${cidr}`);
  await fr.locator('button:visible').filter({ hasText: /新增s*Pool/ }).first().click({ force: true });
  await p.waitForTimeout(1000);
  const dlg = fr.locator('.el-dialog:visible, div.panel:visible').filter({ hasText: '新增固定網路' }).last();
  await dlg.locator('input[placeholder="請輸入網段"]').fill(ip);
  await dlg.locator('input[placeholder="CIDR"]').fill(cidr);
  await 選業務部門(p, dlg);
  await dlg.locator('input[placeholder="請輸入備註"]').fill(note);
  await dlg.locator('input[placeholder="請輸入網段"]').click().catch(() => {});
  await p.waitForTimeout(1500);
  if (exists || process.env.DOC_ALLOW_CREATE !== '1') {
    await dlg.getByRole('button', { name: /^取消$/ }).last().click();
    await p.waitForTimeout(600);
    return;
  }
  await dlg.getByRole('button', { name: /^確定$/ }).last().click();
  await p.waitForTimeout(1200);
  if (withShots) {
    const msg = fr.locator('.el-message:visible').first();
    await msg.waitFor({ timeout: 8000 });
    await p.waitForTimeout(600); // 等卡片列表刷新，新的網段出現
    await shoot(視圖(p), [msg]);
  }
}
/** 新增視窗的「業務部門」選 TWM。2026-10-16 07 填好未送出 拍到業務部門空白（下拉沒選上也沒報錯）→ 選完檢查欄位，沒選上就重選 */
async function 選業務部門(p: Page, dlg: Locator) {
  const fr = 內框(p);
  const item = dlg.locator('.el-form-item').filter({ hasText: '業務部門' });
  for (let i = 0; i < 3; i++) {
    await item.locator('.el-select').first().click({ force: true });
    await p.waitForTimeout(800);
    await fr.locator('.el-select-dropdown__item:visible').filter({ hasText: 'TWM' }).first().click().catch(() => {});
    await p.waitForTimeout(500);
    if (/TWM/.test(await item.innerText())) return;
  }
  throw new Error('業務部門沒有選上 TWM');
}
/** 新增配發視窗高度固定（＝畫面高 − 100），內容少時備註到按鈕列之間會空一大塊（規範：視窗內不能有大片空白）。
 *  量備註欄下緣到按鈕列上緣的距離，畫面高度縮掉多出來的部分，只留約 40px；不用固定值（676 會把內容高的視窗切掉、露出後面列表）。截完要呼叫 還原高度。 */
async function 壓視窗高度(p: Page, dlg: Locator) {
  const gap = await dlg.evaluate((el) => {
    const note = el.querySelector('input[placeholder="備註說明"]')?.getBoundingClientRect();
    const btn = Array.from(el.querySelectorAll('button')).find((b) => /^\s*關閉\s*$/.test(b.textContent || ''));
    const footer = btn?.parentElement?.getBoundingClientRect();
    return note && footer ? footer.top - note.bottom : 0;
  });
  // 高度取 20 的倍數：視窗高＝畫面 90%、垂直置中，不是 20 的倍數時上下緣落在小數像素，截圖會多吃 1px 頁首（深色）／後面列表（灰）（窗口 2026-10-16 量到）
  if (gap > 80) { await p.setViewportSize({ width: 1600, height: Math.ceil((1000 - (gap - 40)) / 20) * 20 }); await p.waitForTimeout(600); }
}
const 還原高度 = (p: Page) => p.setViewportSize({ width: 1600, height: 1000 });
const EXPORT_DIR ='C:/Users/2600066/AppData/Local/Temp/claude/c--Users-2600066-Desktop-2600408-PlaywrightAgent/ffca92bc-2518-41d2-8435-6db33a098540/scratchpad/exports';
/** 匯出下載存到 scratchpad（每次一個子資料夾，檔案視為不可信資料，只讀不執行）。 */
/** 這個標籤的匯出是否已下載過（同意只下載一次，重跑時不再下載） */
function hasExport(label: string): boolean {
  const d = `${EXPORT_DIR}/${label}`;
  return fs.existsSync(d) && fs.readdirSync(d).length > 0;
}
async function saveExport(dl: import('@playwright/test').Download, label: string) {
  const dir = `${EXPORT_DIR}/${label}`;
  fs.mkdirSync(dir, { recursive: true });
  await dl.saveAs(`${dir}/${dl.suggestedFilename()}`);
}

const DOCS: Doc[] = [
  { module: 'IPAM行動網路管理', page: '行動網路', url: '/ipamMobile/#/mobileDashboard', viaMenu: true, steps: [
    主畫面('一開始的畫面'),
    { label: '新增Pool', section: 'button', run: async (p, shoot) => {
      const fr = 內框(p);
      await fr.locator('button:visible').filter({ hasText: /新增\s*Pool/ }).first().click();
      await p.waitForTimeout(1200);
      await shoot(fr.locator('div.panel:visible, .el-dialog:visible, .el-drawer:visible').last());
      await fr.getByRole('button', { name: /^(取消|關閉)$/ }).last().click().catch(() => p.keyboard.press('Escape'));
    } },
  ] },
  // 2026-10-15 行網組：Public Pool 只看；Private Pool 拿鎖後建一筆臨時網段 100.72.0.0/24（群組 MQN_IP-table、備註「IDC 擴建預留」），拍完整流程，最後刪除。
  { module: 'IPAM行動網路管理', page: 'IP Pool管理', url: '/ipamMobile/#/pool', steps: [
    { label: '一開始的畫面', section: 'main', run: async (p, shoot) => { await shoot(視圖(p)); } },
    頁籤元件('元件-頁籤', ['Public Pool', 'Private Pool']),
    { label: '元件-IPv4-IPv6', section: 'step', run: async (p, shoot) => {
      await shoot(p.getByText('IPv6', { exact: true }).first().locator('xpath=ancestor::div[1]'));
    } },
    { label: '元件-工具列-Public', section: 'step', run: async (p, shoot) => {
      await shoot(按鈕(p, /匯出資料/).locator('xpath=ancestor::div[.//input][1]'));
    } },
    { label: '按鈕-匯出資料', section: 'button', run: async (p, shoot) => {
      const btn = 按鈕(p, /匯出資料/);
      await shoot(btn);
      if (!hasExport('IP Pool-Public')) {
        const [dl] = await Promise.all([p.waitForEvent('download'), btn.click()]);
        await saveExport(dl, 'IP Pool-Public');
      }
      await p.waitForTimeout(800);
    } },
    { label: '按鈕-搜尋條件', section: 'button', run: async (p, shoot) => {
      await p.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await 開頁(p, '/ipamMobile/#/pool');
    } },
    { label: '元件-卡片', section: 'step', run: async (p, shoot) => {
      await shoot(p.getByText('198.51.100.0/24', { exact: true }).first().locator('xpath=ancestor::div[2]'));
    } },
    { label: '按鈕-IPv6', section: 'button', run: async (p, shoot) => {
      await p.getByText('IPv6', { exact: true }).first().click();
      await p.waitForTimeout(1500);
      await shoot(視圖(p));
      await p.getByText('IPv4', { exact: true }).first().click();
      await p.waitForTimeout(1000);
    } },
    { label: '切換-Private Pool', section: 'step', run: async (p, shoot) => {
      await 點文字(p, 'Private Pool');
      await p.waitForTimeout(1500);
      await shoot(視圖(p));
    } },
    { label: '元件-NE群組清單', section: 'step', run: async (p, shoot) => {
      // 左欄只到最後一個群組（TPE_IP-table）下緣＋10px：截圖當下把欄高壓到 TPE 下緣，拍完還原
      const col = p.getByText('TPE_IP-table', { exact: true }).first().locator('xpath=ancestor::div[2]');
      const tpeBox = await p.getByText('TPE_IP-table', { exact: true }).first().locator('xpath=ancestor::div[1]').boundingBox();
      const colBox = await col.boundingBox();
      if (tpeBox && colBox) {
        const h = tpeBox.y + tpeBox.height + 10 - colBox.y;
        await col.evaluate((el, hh) => { (el as HTMLElement).dataset.oldH = (el as HTMLElement).style.height; (el as HTMLElement).style.height = hh + 'px'; (el as HTMLElement).style.overflow = 'hidden'; }, h);
        await shoot(col);
        await col.evaluate((el) => { (el as HTMLElement).style.height = (el as HTMLElement).dataset.oldH ?? ''; (el as HTMLElement).style.overflow = ''; });
      } else {
        await shoot(col);
      }
    } },
    { label: 'Private-進階篩選', section: 'button', run: async (p, shoot) => {
      await p.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await 開頁(p, '/ipamMobile/#/pool');
      await 點文字(p, 'Private Pool');
      await p.waitForTimeout(1200);
    } },
    { label: 'Private-勾選後批次刪除', section: 'button', run: async (p, shoot) => {
      const row = p.locator('.mainContent .el-table__body tr.el-table__row').first();
      await row.locator('.el-checkbox').first().click();
      await p.waitForTimeout(800);
      await shoot(按鈕(p, /批次刪除/));
      await 按鈕(p, /批次刪除/).click();
      await 確認框(p).waitFor(); await p.waitForTimeout(800);
      await shoot(確認框(p));
      await 確認框(p).getByRole('button', { name: /^取消$/ }).last().click().catch(() => p.keyboard.press('Escape'));
      await p.waitForTimeout(600);
      await row.locator('.el-checkbox').first().click().catch(() => {});
      await p.waitForTimeout(500);
    } },
    { label: '按鈕-匯出資料-Private', section: 'button', run: async (p, shoot) => {
      const btn = 按鈕(p, /匯出資料/);
      await shoot(btn);
      if (!hasExport('IP Pool-Private')) {
        const [dl] = await Promise.all([p.waitForEvent('download'), btn.click()]);
        await saveExport(dl, 'IP Pool-Private');
      }
      await p.waitForTimeout(800);
    } },
    { label: '元件-工具列-Private', section: 'step', run: async (p, shoot) => {
      await shoot(按鈕(p, /^\s*新增\s*$/).locator('xpath=ancestor::div[.//input][1]'));
    } },
    { label: '按鈕-新增', section: 'button', run: async (p, shoot) => {
      await shoot(按鈕(p, /^\s*新增\s*$/));
      await 開表單(p, 按鈕(p, /^\s*新增\s*$/));
      await 選(p, /NE 區域/, 'MQN');
      await 表單(p).locator('input.el-input__inner[placeholder="請輸入"]').nth(0).fill('100.72.0.0');
      await 表單(p).getByText('/24', { exact: true }).first().click();
      await 表單(p).locator('input[placeholder="網段數量"]').fill('41');
      await 表單(p).locator('input.el-input__inner[placeholder="請輸入"]').nth(1).fill('IDC 擴建預留');
      await p.waitForTimeout(800);
      await shoot(表單(p));
      await 表單(p).locator('input[placeholder="網段數量"]').fill('1');
      await p.waitForTimeout(500);
      await 表單(p).getByRole('button', { name: /^(儲存|確定)$/ }).last().click();
      await p.waitForTimeout(1000);
    } },
    { label: '新增成功', section: 'step', run: async (p, shoot) => {
      await p.locator('.el-message:visible').first().waitFor({ timeout: 8000 }).catch(() => {});
      await shoot(視圖(p), [列(p, '100.72.0.0'), p.locator('.el-message:visible').first()]);
    } },
    { label: '元件-列上圖示', section: 'step', run: async (p, shoot) => {
      await shoot(列(p, '100.72.0.0').locator('xpath=.//td[last()]'));
    } },
    { label: '按鈕-複製', section: 'button', run: async (p, shoot) => {
      const btn = 列(p, '100.72.0.0').locator('button.el-button').nth(0);
      await shoot(btn);
      await btn.click();
      await 表單(p).waitFor(); await p.waitForTimeout(800);
      await 表單(p).locator('input.el-input__inner[placeholder="請輸入"]').nth(0).fill('100.73.0.0');
      await 表單(p).locator('input[placeholder="網段數量"]').fill('41');
      await p.waitForTimeout(800);
      await shoot(表單(p)); await 關表單(p);
    } },
    { label: '按鈕-編輯', section: 'button', run: async (p, shoot) => {
      const btn = 列(p, '100.72.0.0').locator('button.el-button').nth(1);
      await shoot(btn);
      await btn.click();
      await 表單(p).waitFor(); await p.waitForTimeout(800);
      await shoot(表單(p)); await 關表單(p);
    } },
    { label: '按鈕-刪除', section: 'button', run: async (p, shoot) => {
      const btn = 列(p, '100.72.0.0').locator('button.el-button').nth(2);
      await shoot(btn);
      await btn.click();
      await p.waitForTimeout(1000);
      await shoot(確認框(p));
      await 確認框(p).getByRole('button', { name: /^(確認|確定)$/ }).last().click();
      await p.waitForTimeout(1500);
    } },
    { label: '刪除成功', section: 'step', run: async (p, shoot) => {
      await p.locator('.el-message:visible').first().waitFor({ timeout: 8000 }).catch(() => {});
      await shoot(視圖(p), [p.locator('.el-message:visible').first()]);
    } },
  ] },
  // 示範資料：scripts/_ipam_doc_showcase_mobile.mjs（三種配發各兩筆、/16 Private Pool 讓 UE 區塊有內容）
  { module: 'IPAM行動網路管理', page: '行動網路配發', url: '/ipamMobile/#/mobileAllocate', steps: [
    主畫面('一開始的畫面'),
    頁籤元件('元件-頁籤', ['IP v4', 'IP v6']),
    { label: '元件-工具列', section: 'step', run: async (p, shoot) => { await shoot(按鈕(p, /新增配發/).locator('xpath=ancestor::div[.//input][1]')); } },
    { label: '元件-搜尋列', section: 'step', run: async (p, shoot) => {
      await shoot(p.locator('.AdvanceFilter').first().locator('xpath=ancestor::div[1]'));
    } },
    { label: '按鈕-區域', section: 'button', run: async (p, shoot) => {
      const sel = 按鈕(p, /新增配發/).locator('xpath=ancestor::div[.//input][1]').locator('.el-select').first();
      await sel.click(); await p.waitForTimeout(800);
      await shoot(await 聯集(p, [sel, p.locator('.el-select-dropdown:visible').last()]));
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    } },
    { label: '按鈕-進階篩選', section: 'button', run: async (p, shoot) => {
      await p.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await 開頁(p, '/ipamMobile/#/mobileAllocate');
    } },
    { label: '按鈕-匯出資料', section: 'button', run: async (p, shoot) => { await shoot(按鈕(p, /匯出資料/)); } },
    { label: '按鈕-新增配發', section: 'button', run: async (p, shoot) => { await shoot(按鈕(p, /新增配發/)); } },
    { label: '展開明細', section: 'step', run: async (p, shoot) => {
      const row = 列(p, '198.18.96.0/28');
      await row.locator('.el-table__expand-icon').first().click(); await p.waitForTimeout(1500);
      const detail = row.locator('xpath=following-sibling::tr[1]');
      await shoot(await 聯集(p, [row, detail], 0), detail);
      await row.locator('.el-table__expand-icon').first().click(); await p.waitForTimeout(600);
    } },
    列按鈕步驟('按鈕-編輯', (p) => 列(p, '198.18.96.0/28'), /編輯|el-icon-edit/),
    列按鈕步驟('按鈕-釋回', (p) => 列(p, '198.18.96.0/28'), /釋回|icon-recycle/),
    { label: '編輯視窗', section: 'button', run: async (p, shoot) => {
      await 點列按鈕(p, 列(p, '198.18.96.0/28'), /編輯|el-icon-edit/);
      await shoot(表單(p)); await 關表單(p);
    } },
    確認框步驟('釋回確認', (p) => 列(p, '198.18.96.0/28'), /釋回|icon-recycle/),
    // 新增配發的三個頁籤各拍一張（只填、不送出）：一般配發要看到 UE 區塊有網段（靠 /16 Private Pool 100.70.0.0/16）
    ...([['一般配發', 'CMGA01', 'Internet'], ['直接配發', 'SRMGA02', 'Internet'], ['內部配發', 'SRMGA01', 'mms']] as const).map(([tab, pgw, apn]): Step => ({
      label: `新增-${tab}`, section: 'button', run: async (p, shoot) => {
        await 開表單(p, 按鈕(p, /新增配發/));
        await 表單(p).getByText(tab, { exact: true }).first().click(); await p.waitForTimeout(1000);
        await 選(p, /網段群組/, 'MQN_IP-table');
        await 選(p, /NE 區域/, 'MQN');
        await 選(p, /^\s*PGW/, pgw);
        await 選(p, /^\s*APN/, apn);
        await p.waitForTimeout(2000);
        const dlg = 表單(p);
        // 填好但不送出：外部 Pool（一般、直接）與 UE Pool（一般、內部）各選一個 → 按 /24（＋系統推薦）出網段 → 點一段，備註用業務用語
        // 網段要點 .ipsBlock 本身：點外層容器正中間點不到靠左的網段（2026-10-16 行網組實測；舊寫法沒選到，下方才一大片空白）
        const 區塊 = (tag: string, pool: string) =>
          dlg.locator('div').filter({ has: p.getByText(tag, { exact: true }) }).filter({ has: p.getByText(pool, { exact: true }) }).last();
        const 選網段 = async (box: Locator, poolText: string) => {
          await box.locator('.el-select').first().click({ force: true });
          await p.waitForTimeout(500);
          await p.locator('.el-select-dropdown__item:visible').filter({ hasText: poolText }).first().click();
          await p.waitForTimeout(1200);
          await box.getByText('/24', { exact: true }).first().click(); await p.waitForTimeout(800);
          // 一般配發的 UE 區塊有隱藏的「系統推薦」（DOM 在、看不到），只在看得到時點
          const rec = box.getByText('系統推薦', { exact: true }).first();
          if (await rec.isVisible()) { await rec.click(); await p.waitForTimeout(1500); }
          await box.locator('.ipsBlock').first().click();
          await p.waitForTimeout(600);
        };
        if (tab !== '內部配發') await 選網段(區塊('PUBLIC IP', 'Pool'), '192.0.3.0/24');
        if (tab !== '直接配發') await 選網段(區塊('UE IP', 'UE Pool'), '100.70.0.0/16');
        await dlg.locator('input[placeholder="備註說明"]').fill('北區行動用戶網段').catch(() => {});
        await p.mouse.move(0, 0);
        await p.waitForTimeout(600);
        await 壓視窗高度(p, dlg);
        await shoot(dlg); await 關表單(p); await 還原高度(p);
      },
    })),
    // IP v6 頁籤（2026-10-16 行網組比對）：列表沒有 UE IP 欄、明細沒有 UE／Private Pool、新增視窗沒有三種配發方式且網段大小只能用「其他CIDR」→ 規範 6-4「不一樣才分開寫」
    // 示範資料：2001:db8:1000::/48「行動用戶 IPv6 網段」（使用者 10-16 同意建立並保留）
    { label: 'IPv6-列表', section: 'step', run: async (p, shoot) => {
      await 頁籤(p, 'IP v6').click(); await p.waitForTimeout(2500);
      await shoot(視圖(p));
    } },
    { label: 'IPv6-展開明細', section: 'step', run: async (p, shoot) => {
      const row = 列(p, '2001:db8:1000::/48');
      await row.locator('.el-table__expand-icon').first().click(); await p.waitForTimeout(1500);
      const detail = row.locator('xpath=following-sibling::tr[1]');
      await shoot(await 聯集(p, [row, detail], 0), detail);
      await row.locator('.el-table__expand-icon').first().click(); await p.waitForTimeout(600);
    } },
    { label: 'IPv6-進階篩選', section: 'step', run: async (p, shoot) => {
      await p.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await 開頁(p, '/ipamMobile/#/mobileAllocate/v6');
    } },
    { label: 'IPv6-新增配發', section: 'step', run: async (p, shoot) => {
      if (!p.url().includes('/v6')) { await 頁籤(p, 'IP v6').click(); await p.waitForTimeout(2500); }
      await 開表單(p, 按鈕(p, /新增配發/));
      const dlg = 表單(p);
      await 選(p, /網段群組/, 'MQN_IP-table'); await 選(p, /NE 區域/, 'MQN'); await 選(p, /^\s*PGW/, 'CMGA01'); await 選(p, /^\s*APN/, 'Internet');
      await p.waitForTimeout(2000);
      await dlg.locator('.el-select:visible').filter({ hasText: '請選擇' }).nth(0).click({ force: true });
      await p.waitForTimeout(500);
      await p.locator('.el-select-dropdown__item:visible').filter({ hasText: '2001:db8:1000::/44' }).first().click();
      await p.waitForTimeout(1200);
      // 網段大小只能從「其他CIDR」下拉選（計算單位 /48）
      await dlg.locator('.el-select:visible').filter({ hasText: '其他CIDR' }).first().click({ force: true });
      await p.waitForTimeout(500);
      await p.locator('.el-select-dropdown__item:visible').filter({ hasText: /^\s*\/48\s*$/ }).first().click();
      await p.waitForTimeout(800);
      await dlg.getByText('系統推薦', { exact: true }).first().click(); await p.waitForTimeout(1500);
      // 不點選網段：點了以後每段／總 IP 數顯示「1.2089258196146292e+24」（疑似缺陷，已列問題清單），文件圖不能出現（規範四之1）
      console.log('[IPv6新增] 未選網段時統計列=', (await dlg.innerText()).match(/已選網段[\s\S]{0,80}/)?.[0]?.replace(/\s+/g, ' ') ?? '（沒有統計列）');
      await dlg.locator('input[placeholder="備註說明"]').fill('行動用戶 IPv6 網段').catch(() => {});
      await p.mouse.move(0, 0);
      await p.waitForTimeout(600);
      await 壓視窗高度(p, dlg);
      await shoot(dlg); await 關表單(p); await 還原高度(p);
    } },
  ] },
  // 2026-10-15 行網組（窗口退回後改寫）：拿鎖後建一筆臨時 APN（twm.iot，CMGA01），拍完整流程，最後刪除。
  // 不動 CMGA01 原有的 Internet／mms。大圖改用 SRMGA01（一般、內部兩種配發，皆啟用）。
  // 列上圖示順序：0＝複製（橘）、1＝編輯（藍）、2＝刪除（紅）。
  { module: 'IPAM行動網路管理', page: 'PGW管理', url: '/ipamMobile/#/pgw', steps: [
    { label: '一開始的畫面', section: 'main', run: async (p, shoot) => {
      await p.locator('.mainContent').getByText('SRMGA01', { exact: true }).first().click();
      await p.waitForTimeout(1500);
      await shoot(視圖(p));
    } },
    { label: '元件-PGW清單', section: 'step', run: async (p, shoot) => {
      await shoot(p.getByPlaceholder('搜尋關鍵字').locator('xpath=ancestor::div[3]'));
    } },
    { label: '元件-APN列表', section: 'step', run: async (p, shoot) => {
      await shoot(p.locator('.mainContent .el-table').first());
    } },
    { label: '元件-工具列', section: 'step', run: async (p, shoot) => {
      await shoot(按鈕(p, /^\s*新增\s*$/).locator('xpath=ancestor::div[.//input][1]'));
    } },
    { label: '元件-搜尋列', section: 'button', run: async (p, shoot) => {
      await shoot(p.locator('.AdvanceFilter').first().locator('xpath=ancestor::div[1]'));
    } },
    { label: '按鈕-搜尋條件', section: 'button', run: async (p, shoot) => {
      await p.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = p.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await 開頁(p, '/ipamMobile/#/pgw');
    } },
    { label: '按鈕-新增', section: 'button', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /^\s*新增\s*$/));
      await 選(p, /^\s*APN/, 'twm.iot');
      await p.waitForTimeout(500);
      await shoot(表單(p));
      await 表單(p).getByRole('button', { name: /^(儲存|確定)$/ }).last().click();
      await p.waitForTimeout(1000);
    } },
    { label: '新增成功', section: 'step', run: async (p, shoot) => {
      await p.locator('.el-message:visible').first().waitFor({ timeout: 8000 }).catch(() => {});
      await shoot(視圖(p), [列(p, 'twm.iot'), p.locator('.el-message:visible').first()]);
    } },
    { label: '按鈕-新增-加一組', section: 'button', run: async (p, shoot) => {
      await 開表單(p, 按鈕(p, /^s*新增s*$/));
      await 表單(p).locator('button.el-button--primary.is-plain').first().click();
      await p.waitForTimeout(800);
      // 兩組都選好 APN（不重複、不用已在 CMGA01 的 Internet／mms／twm.iot），滑鼠移開再拍，之後取消
      const apnItems = 表單(p).locator('.el-form-item').filter({ has: p.locator('.el-form-item__label', { hasText: /^\s*APN/ }) });
      for (const [i, apn] of [[0, 'goodspeed'], [1, 'prepaid']] as const) {
        await apnItems.nth(i).locator('.el-select').first().click();
        await p.waitForTimeout(500);
        await p.locator('.el-select-dropdown__item:visible').filter({ hasText: apn }).first().click();
        await p.waitForTimeout(400);
      }
      await p.mouse.move(0, 0);
      await p.waitForTimeout(800);
      await shoot(表單(p));
      await 關表單(p);
    } },
    { label: '列-啟用狀態開關', section: 'button', run: async (p, shoot) => {
      const row = 列(p, 'twm.iot');
      const sw = row.locator('.el-switch').first();
      await sw.click();
      await p.waitForTimeout(1200);
      const box = 確認框(p);
      if (await box.count()) {
        console.log('[PGW開關] 點開關出現確認框');
        await shoot(box);
        await box.getByRole('button', { name: /^取消$/ }).last().click().catch(() => p.keyboard.press('Escape'));
      } else {
        console.log('[PGW開關] 點開關沒有確認框，已直接切換，還原');
        await sw.click();
      }
      await p.waitForTimeout(800);
    } },
    { label: '元件-列上圖示', section: 'step', run: async (p, shoot) => {
      await shoot(列(p, 'twm.iot').locator('xpath=.//td[last()]'));
    } },
    { label: '按鈕-複製', section: 'button', run: async (p, shoot) => {
      const btn = 列(p, 'twm.iot').locator('button.el-button').nth(0);
      await shoot(btn);
      await btn.click();
      await 表單(p).waitFor(); await p.waitForTimeout(800);
      await shoot(表單(p)); await 關表單(p);
    } },
    { label: '按鈕-編輯', section: 'button', run: async (p, shoot) => {
      const btn = 列(p, 'twm.iot').locator('button.el-button').nth(1);
      await shoot(btn);
      await btn.click();
      await 表單(p).waitFor(); await p.waitForTimeout(800);
      await shoot(表單(p)); await 關表單(p);
    } },
    { label: '按鈕-刪除', section: 'button', run: async (p, shoot) => {
      const btn = 列(p, 'twm.iot').locator('button.el-button').nth(2);
      await shoot(btn);
      await btn.click();
      await p.waitForTimeout(1000);
      await shoot(確認框(p));
      await 確認框(p).getByRole('button', { name: /^(確認|確定)$/ }).last().click();
      await p.waitForTimeout(1500);
    } },
    { label: '刪除成功', section: 'step', run: async (p, shoot) => {
      await p.locator('.el-message:visible').first().waitFor({ timeout: 8000 }).catch(() => {});
      await shoot(視圖(p), [p.locator('.el-message:visible').first()]);
    } },
  ] },
  // 2026-10-15 行網組：TWNIC Pool › 行動網路（內容在 iframe 內）。使用者同意建立示範資料（IPv4 192.0.2.0/24、192.0.3.0/24；IPv6 2001:db8:1000::/44）並保留；匯出下載各一次。
  // 已建好、保留的示範 Pool：IPv4 192.0.3.0／192.0.4.0／192.0.5.0／192.0.6.0 /24（第 4 筆 10-16 使用者同意）；IPv6 2001:db8:1000::/44。
  // 2026-10-16 固網組接手：原本「第二～四筆、IPv6」步驟每次重跑都開視窗再取消，且 IPv6 那步把頁籤留在 IPv6，後面的搜尋列／匯出變成在 IPv6 拍 → 拿掉。
  // 新增Pool 只能在 iframe 裡操作；下拉選單也在 iframe 裡。
  { module: 'IPAM行動網路管理', page: 'TWNIC Pool/行動網路', url: '/ipamMobile/#/mobileDashboard', viaMenu: true, steps: [
    { label: '一開始的畫面', section: 'main', run: async (p, shoot) => { await shoot(視圖(p)); } },
    { label: '元件-工具列', section: 'step', run: async (p, shoot) => {
      const fr = 內框(p);
      await shoot(fr.getByRole('button', { name: /新增Pool/ }).first().locator('xpath=ancestor::div[.//input][1]'));
    } },
    { label: '元件-卡片', section: 'step', run: async (p, shoot) => {
      const fr = 內框(p);
      // 單張卡片（.ipPool），跟 IPAM固網管理 › TWNIC Pool 管理 的卡片圖一致（窗口 2026-10-16）；ancestor::div[2] 是整片卡片
      await shoot(fr.getByText('192.0.3.0/24', { exact: true }).first().locator('xpath=ancestor::div[contains(@class,"ipPool")][1]'));
    } },
    { label: '按鈕-新增Pool按鈕', section: 'button', run: async (p, shoot) => {
      const fr = 內框(p);
      await shoot(fr.getByRole('button', { name: /新增Pool/ }).first());
    } },
    { label: '新增Pool-填好未送出', section: 'button', run: async (p, shoot) => {
      const fr = 內框(p);
      await fr.locator('button:visible').filter({ hasText: /新增s*Pool/ }).first().click({ force: true });
      await p.waitForTimeout(1000);
      const dlg = fr.locator('.el-dialog:visible, div.panel:visible').filter({ hasText: '新增固定網路' }).last();
      // 填好的網段若已存在就換下一個，避免每次重跑撞到同一段
      const bodyNow = await fr.locator('body').innerText();
      const demoIp = ['192.0.7.0', '192.0.8.0', '192.0.9.0'].find((c) => !bodyNow.includes(`${c}/24`)) ?? '192.0.9.0';
      await dlg.locator('input[placeholder="請輸入網段"]').fill(demoIp);
      await dlg.locator('input[placeholder="CIDR"]').fill('24');
      await 選業務部門(p, dlg);
      await dlg.locator('input[placeholder="請輸入備註"]').fill('行動用戶對外網段');
      await dlg.locator('input[placeholder="請輸入網段"]').click().catch(() => {});
      await p.waitForTimeout(800);
      await shoot(dlg);
      await dlg.getByRole('button', { name: /^取消$/ }).last().click();
      await p.waitForTimeout(600);
    } },
    { label: '新增Pool-成功', section: 'step', run: async (p, shoot) => {
      // 使用者 2026-10-16 在固網組視窗同意建 192.0.7.0/24（資料保留）。要 DOC_ALLOW_CREATE=1＋鎖；沒設就只開視窗取消、這張不出現
      await twnicAdd(p, shoot, 'IPv4', '192.0.7.0', '24', '行動用戶對外網段', true);
      // 等提示消失，免得蓋到下一張的工具列
      const fr = 內框(p);
      await fr.locator('.el-message:visible').first().waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
      // doc-capture 的紅框加在 iframe 裡、移除只清主頁面 → iframe 裡的框會留到後面幾張（2026-10-16 08、09 拍到殘框），這裡自己清
      await fr.locator('body').evaluate(() => document.querySelectorAll('.doc-shot-highlight').forEach((e) => e.remove())).catch(() => {});
      // 新增後頁籤停在 IPv6（2026-10-16 07、08 拍到 IPv6 被選）→ 切回 IPv4、滑鼠移開
      await fr.getByText('IPv4', { exact: true }).first().click();
      await p.mouse.move(2, 2);
      await p.waitForTimeout(1200);
      if (process.env.DOC_ALLOW_CREATE !== '1') throw new Error(不截圖);
    } },
    { label: '新增Pool-IPv6', section: 'step', run: async (p, shoot) => {
      await twnicAdd(p, shoot, 'IPv6', '2001:db8:1000::', '44', '行動用戶 IPv6 網段', true);
    } },
    { label: '元件-IPv4-IPv6', section: 'button', run: async (p, shoot) => {
      const fr = 內框(p);
      // 2026-10-16 這張和下一張拍到 IPv6 被選（前面的步驟會留下狀態）→ 先點回 IPv4、滑鼠移開
      await fr.getByText('IPv4', { exact: true }).first().click();
      await p.mouse.move(2, 2);
      await p.waitForTimeout(1200);
      await shoot(fr.getByText('IPv6', { exact: true }).first().locator('xpath=ancestor::div[1]'));
    } },
    { label: '元件-搜尋列', section: 'button', run: async (p, shoot) => {
      const fr = 內框(p);
      await shoot(fr.locator('.AdvanceFilter').first().locator('xpath=ancestor::div[1]'));
    } },
    { label: '按鈕-進階篩選', section: 'button', run: async (p, shoot) => {
      const fr = 內框(p);
      await fr.locator('.AdvanceFilter').first().locator('svg, i').last().click();
      const pop = fr.locator('.el-popover:visible').last(); await pop.waitFor(); await p.waitForTimeout(800);
      await shoot(pop);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(600);
    } },
    { label: '按鈕-匯出資料', section: 'button', run: async (p, shoot) => {
      const fr = 內框(p);
      const btn = fr.getByRole('button', { name: /匯出資料/ }).first();
      await shoot(btn);
      if (!hasExport('TWNIC行動網路')) {
        const [dl] = await Promise.all([p.waitForEvent('download'), btn.click()]);
        await saveExport(dl, 'TWNIC行動網路');
      }
      await p.waitForTimeout(800);
    } },
    { label: '按鈕-卡片編輯', section: 'button', run: async (p, shoot) => {
      const fr = 內框(p);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(800);
      await 開頁(p, '/ipamMobile/#/mobileDashboard');
      await p.locator('.el-sub-menu__title, .el-submenu__title').filter({ hasText: /TWNIC Pool/ }).first().click();
      await p.waitForTimeout(800);
      await p.locator('.el-menu-item:visible').filter({ hasText: /^\s*行動網路\s*$/ }).first().click();
      await p.waitForLoadState('networkidle').catch(() => {});
      await p.waitForTimeout(2500);
      const btn = fr.getByText('198.51.100.0/24', { exact: true }).first().locator('xpath=ancestor::div[2]').locator('button, i[class*=edit]').first();
      await shoot(btn);
      await btn.click({ force: true });
      await p.waitForTimeout(1200);
      await shoot(fr.locator('.el-dialog:visible, div.panel:visible').last());
      await fr.getByRole('button', { name: /^取消$/ }).last().click().catch(() => p.keyboard.press('Escape'));
      await p.waitForTimeout(600);
    } },
    // IPv6 頁籤：2026-10-16 在 .89 比對過，搜尋提示、進階篩選欄位、新增／編輯視窗欄位都跟 IPv4 相同（只差標題 IP v6）→ 只拍列表一張（規範 6-4）
    { label: 'IPv6 頁籤', section: 'step', run: async (p, shoot) => {
      const fr = 內框(p);
      await fr.getByText('IPv6', { exact: true }).first().click();
      await p.waitForTimeout(1500);
      await shoot(視圖(p));
    } },
  ] },
];

runDocs(DOCS);
