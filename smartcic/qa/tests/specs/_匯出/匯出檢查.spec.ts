// 匯出／下載檢查：每頁實際按匯出、下載檔案，檢查檔案本身（2026-10-08，B20「.csv 其實是 xlsx」漏掉後補的）。
// 唯讀：只按匯出／下載；有「寄送」的選項一律不選，不寄信。
// 每個檔案檢查（scripts/debug/inspect_download.py）：
//   1. 副檔名和真實格式一致（B20 這類）
//   2. CSV 是 UTF-8 而且有 BOM（沒 BOM 的 UTF-8 CSV 用 Excel 打開中文會亂碼）
//   3. 有資料的頁面：檔案要有表頭、有資料
//   4. 表頭 vs 畫面欄位、筆數 vs 畫面「共 N 列」：只記錄不判失敗（匯出可能本來就多欄或只匯出目前頁，要人看）
// 背景匯出（POST …/export/ → task_id → 前端每 3 秒輪詢 download/export?task_id=…）：60 秒沒下載就記下最後一次輪詢，
//   進度一直 0% 判定「背景匯出工作沒有開始」（2026-10-08 實測資產 CPE 檢視就是這樣，疑似跟 B18 同樣是 celery 沒在處理）。
// 頁面清單：2026-10-08 從整頁快照＋探索找出有匯出／下載按鈕的頁（系統門戶 /root/ 是重複頁，不列）。
import { test, expect, type Page, type Download, type Locator } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../../..');
const PAGES: [string, string][] = [
  ['各項表單分析', '/assetsmanager/#/assetsManager/applyDashboard'],
  ['個人IP配發狀態查詢', '/assetsmanager/#/dcnquery/personalIp'],
  ['納管網段配發狀態', '/assetsmanager/#/dcnquery/ipquery'],
  ['設備序號查詢', '/assetsmanager/#/topology/serialNumber'],
  ['軟體查詢', '/assetsmanager/#/software'],
  ['軟體查詢(管理者)', '/assetsmanager/#/software/twm'],
  ['部門資產統計', '/assetsmanager/#/assetsdashboard/dep'],
  ['資安查詢', '/assetsmanager/#/securitySearch'],
  ['資產使用率', '/assetsmanager/#/assetsdashboard/usage'],
  ['資產負責人核可', '/assetsmanager/#/assetsManager/userIpChange/approve'],
  ['資產負責人變更', '/assetsmanager/#/assetsManager/userIpChange/apply'],
  ['資產盤點統計', '/assetsmanager/#/confirmChart'],
  ['網段管理', '/assetsmanager/#/twmadmin/network'],
  ['Agent部署率', '/assetsmanager/#/assetsdashboard/deployRate'],
  ['IP回收申請', '/assetsmanager/#/assetsManager/userIpRevoke/apply'],
  ['IP回收許可', '/assetsmanager/#/assetsManager/userIpRevoke/approve'],
  ['IP配發申請', '/assetsmanager/#/assetsManager/userIpAllotment/apply'],
  ['IP配發許可', '/assetsmanager/#/assetsManager/userIpAllotment/approve'],
  ['IP資產明細變更', '/assetsmanager/#/assetsManager/ipStatusChange'],
  ['登入(出)紀錄', '/basicsetting/#/logrecord'],
  ['防火牆盤點統計', '/fwaudit/#/cpfwDashboard'],
  ['防火牆Rule盤點', '/fwaudit/#/cpfwconfirm'],
  ['協辨單管理', '/fwaudit/#/applicationManager'],
  ['資產 CPE 檢視', '/gcb/#/assetsCpe'],
  ['資產 IP 檢視', '/gcb/#/assetsIp'],
  ['CVE 弱點檢視', '/gcb/#/assetsCve'],
  ['資產組態比對查詢', '/gcb/#/compareCheck'],
  ['資產CPE查詢', '/gcb/#/CPE'],
  ['資產CVE弱點查詢', '/gcb/#/assetRiskSearch'],
  ['資產KBID查詢', '/gcb/#/KBID'],
  ['弱點查詢', '/vms/#/weaknessQuery'],
  ['使用者查詢RAS紀錄', '/vpnaudit/#/apiaudit'],
];

// 匯出按鈕的名字（去掉圖示字元後比對）；「寄送」相關不碰
const TRIGGER = /^(匯出資料|匯出|下載\s*EXCEL|下載\s*CSV|下載|匯出網段|防火牆盤點詳細資料下載)$/i;
const SEND = /寄送|郵件|mail/i;
const FORMAT = /^(XLSX|CSV|Excel|xls)$/i;
const OK_BUTTON = /^(確定匯出|確定|匯出|下載|確認)$/;
const clean = (s: string) => s.replace(/[-]/g, '').replace(/\s+/g, ' ').trim();

type Info = { ext: string; real: string; extMatches: boolean; bom?: boolean; encoding?: string; headers?: string[]; rows?: number; sheets?: string[]; size: number };
const inspect = (file: string): Info =>
  JSON.parse(execFileSync('python', ['-I', path.join(ROOT, 'scripts/debug/inspect_download.py'), file], { encoding: 'utf8' }));

async function screenInfo(page: Page) {
  const text = await page.locator('.mainContent').innerText().catch(() => '');
  const m = text.match(/共\s*([\d,]+)\s*列/);
  const total = m ? Number(m[1]!.replace(/,/g, '')) : NaN;
  const headers = (await page.locator('.el-table__header th:visible .cell').allInnerTexts()).map(clean)
    .filter((h) => h && !/^(功能|操作|Select all rows)$/.test(h));
  return { total, headers: [...new Set(headers)] };
}

/** 背景匯出：記下開始的回應和最後一次輪詢 */
function watchAsyncExport(page: Page) {
  const st = { started: '', last: '', polls: 0 };
  page.on('response', async (r) => {
    const u = new URL(r.url());
    if (r.request().method() === 'POST' && u.pathname.endsWith('/export/')) st.started = (await r.text().catch(() => '')).slice(0, 200);
    if (u.pathname.endsWith('/download/export') && u.searchParams.has('task_id')) {
      st.polls++;
      st.last = (await r.text().catch(() => '')).slice(0, 200);
    }
  });
  return st;
}

/** 按下匯出鈕後：直接下載，或跳出選單／視窗再選不寄送的那個 → 回傳所有下載（視窗有 XLSX/CSV 就兩種都下載） */
async function runExport(page: Page, trigger: Locator): Promise<{ how: string; downloads: Download[] }> {
  const downloads: Download[] = [];
  // 直接下載要等久一點：資料多的頁面（幾千筆以上）前端產檔要十幾秒以上，8 秒會誤判成「沒下載」（2026-10-08 第一輪踩過）
  const direct = page.waitForEvent('download', { timeout: 120000 }).catch(() => null);
  await trigger.click();
  await page.waitForTimeout(3000);
  const popup = page.locator('.el-dropdown-menu__item:visible, .el-dialog:visible, div.panel:visible');
  if (!(await popup.count())) {
    const started = Date.now();
    const d = await direct;
    if (d) return { how: `直接下載（${Math.round((Date.now() - started) / 1000) + 3} 秒）`, downloads: [d] };
    return { how: '按了 2 分鐘沒有下載、也沒有視窗', downloads };
  }

  // 下拉選單（例如「匯出 ▾」）
  const items = page.locator('.el-dropdown-menu__item:visible');
  if (await items.count()) {
    const names = (await items.allInnerTexts()).map(clean);
    const pick = names.findIndex((n) => !SEND.test(n));
    if (pick >= 0) {
      const w = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
      await items.nth(pick).click();
      const x = await w;
      if (x) return { how: `選單「${names[pick]}」`, downloads: [x] };
    }
  }

  // 對話框（例如「弱點修補資料匯出」）
  const dlg = page.locator('.el-dialog:visible, div.panel:visible').last();
  if (!(await dlg.count())) return { how: '按了沒有下載、也沒有視窗', downloads };
  await page.waitForTimeout(600);
  const title = clean(await dlg.locator('.el-dialog__title, .el-dialog__header, .panel-title').first().innerText().catch(() => ''));
  const how: string[] = [`視窗「${title || '?'}」`];
  // 資料匯出格式：保持／切到「一般資料匯出」（不要寄送、不要政府規範）
  if (await dlg.getByRole('combobox', { name: '資料匯出格式' }).count()) {
    const now = clean(await dlg.locator('.el-select').first().innerText());
    if (SEND.test(now) || /政府/.test(now)) {
      await dlg.locator('.el-select').first().click();
      await page.locator('.el-select-dropdown__item:visible').filter({ hasText: '一般資料匯出' }).first().click();
    }
    how.push('一般資料匯出');
  }
  const radioLabels = dlg.locator('label.el-radio');
  const radioNames = (await radioLabels.allInnerTexts()).map(clean).filter((n) => FORMAT.test(n));
  const formats = radioNames.length ? radioNames : [''];
  for (const f of formats) {
    if (f) await radioLabels.filter({ hasText: f }).first().click().catch(() => {});
    const ok = dlg.getByRole('button').filter({ hasText: OK_BUTTON }).filter({ hasNotText: SEND }).last();
    const w = page.waitForEvent('download', { timeout: 60000 }).catch(() => null);
    await ok.click();
    const x = await w;
    if (!x) { how.push(`${f || '預設'}：按確定後 60 秒沒有下載`); break; }
    downloads.push(x);
    how.push(`${f || '預設'}：有下載`);
    // 有些視窗下載完就關了，要再開一次才能換格式
    if (f !== formats[formats.length - 1] && !(await dlg.isVisible())) { await trigger.click(); await page.waitForTimeout(800); }
  }
  await dlg.getByRole('button', { name: /^(取消|關閉)$/ }).first().click({ timeout: 3000 }).catch(() => {});
  return { how: how.join('、'), downloads };
}

test.describe.configure({ mode: 'parallel' });

for (const [name, url] of PAGES) {
  test(`${name}：匯出的檔案`, async ({ page }) => {
    test.setTimeout(240000);
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);

    let scr = await screenInfo(page);
    // 預設篩選把資料濾光（例如「目前負責人：登入者」）就移除標籤
    if (scr.total === 0) {
      const tag = page.getByRole('button', { name: '關閉此標籤' }).filter({ visible: true });
      for (let i = 0; i < 5 && (await tag.count()); i++) { await tag.first().click(); await page.waitForTimeout(1500); }
      scr = await screenInfo(page);
    }
    // 預設頁籤沒資料就切到有資料的頁籤
    if (scr.total === 0) {
      const tabs = page.locator('.mainContent .el-tabs__item:visible');
      for (let i = 0; i < (await tabs.count()) && scr.total === 0; i++) {
        await tabs.nth(i).click();
        await page.waitForTimeout(2000);
        await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
        scr = await screenInfo(page);
        if (scr.total > 0) test.info().annotations.push({ type: '頁籤', description: `預設頁籤沒資料，切到「${clean(await tabs.nth(i).innerText())}」` });
      }
    }

    const buttons = page.locator('.mainContent button:visible');
    const labels = (await buttons.allInnerTexts()).map(clean);
    const idx = labels.findIndex((l) => TRIGGER.test(l));
    expect(idx, `找不到匯出／下載按鈕（畫面上的按鈕：${labels.filter(Boolean).join('、')}）`).toBeGreaterThanOrEqual(0);
    const trigger = buttons.nth(idx);
    const disabled = await trigger.isDisabled();
    test.info().annotations.push({ type: '畫面', description: `按鈕「${labels[idx]}」${disabled ? '（停用）' : ''}｜共 ${Number.isNaN(scr.total) ? '?' : scr.total} 列｜欄位 ${scr.headers.join('、') || '（沒有表格）'}` });
    test.skip(disabled, '匯出按鈕是停用的（沒有資料）');

    const asyncSt = watchAsyncExport(page);
    const { how, downloads } = await runExport(page, trigger);
    test.info().annotations.push({ type: '操作', description: how });
    if (asyncSt.started) test.info().annotations.push({ type: '背景匯出', description: `開始：${asyncSt.started}｜輪詢 ${asyncSt.polls} 次，最後一次：${asyncSt.last}` });
    const stuck = asyncSt.polls > 0 && /"processing":\s*0(\.0)?[,}]/.test(asyncSt.last);
    expect(downloads.length, stuck
      ? `背景匯出工作沒有開始（輪詢 ${asyncSt.polls} 次，進度一直 0%：${asyncSt.last}）`
      : `沒有下載到檔案（${how}）`).toBeGreaterThan(0);

    for (const d of downloads) {
      const file = test.info().outputPath(d.suggestedFilename());
      await d.saveAs(file);
      const info = inspect(file);
      const fileHeaders = info.headers ?? [];
      const norm = (h: string) => h.replace(/\s/g, '');
      const missing = scr.headers.filter((h) => !fileHeaders.some((f) => norm(f) === norm(h)));
      test.info().annotations.push({
        type: `檔案 ${d.suggestedFilename()}`,
        description: [
          `真實格式 ${info.real}${info.extMatches ? '' : '（⚠️ 跟副檔名不符）'}`,
          info.real === 'text' ? `編碼 ${info.encoding}${info.bom ? '＋BOM' : '（⚠️ 沒 BOM）'}` : '',
          `${info.rows ?? '?'} 筆${!Number.isNaN(scr.total) && info.rows !== undefined && info.rows !== scr.total ? `（畫面共 ${scr.total} 列）` : ''}`,
          `表頭 ${fileHeaders.join('、') || '（沒有）'}`,
          missing.length ? `畫面有、檔案沒有的欄位：${missing.join('、')}` : '',
        ].filter(Boolean).join('｜'),
      });
      expect.soft(info.extMatches, `${d.suggestedFilename()}：副檔名 .${info.ext}，內容卻是 ${info.real}`).toBe(true);
      if (info.real === 'text' && info.ext === 'csv') {
        expect.soft(info.encoding, `${d.suggestedFilename()}：CSV 不是 UTF-8`).toBe('utf-8');
        expect.soft(info.bom, `${d.suggestedFilename()}：UTF-8 CSV 沒有 BOM，用 Excel 開中文會亂碼`).toBe(true);
      }
      if (scr.total !== 0) expect.soft(fileHeaders.length, `${d.suggestedFilename()}：沒有表頭`).toBeGreaterThan(0);
      if (scr.total > 0) expect.soft(info.rows ?? 0, `${d.suggestedFilename()}：畫面有 ${scr.total} 列，檔案是空的`).toBeGreaterThan(0);
    }
  });
}
