/**
 * 前置資料配方：資產盤點確認／資產盤點統計
 *
 * 為什麼需要：資產盤點確認的「確認／無法確認／編輯／批量」只在「盤點狀態＝未完成、期限還沒到」的盤點才會出現。
 * 「已完成」的盤點就算期限沒到也是唯讀（畫面一樣寫「已於…到期，只能查看」，容易誤會成期限問題）。
 * 步驟來源：使用者口述（2026-10-05），寫在 系統知識/業務規則/資產管理.md「資產盤點確認」。
 *
 * 版本：
 *   第一版：自己新建盤點——實測新建的盤點沒有任何資產（0＋0＝0，等 7 分鐘也一樣），不能用。
 *   第二版：找一個期限沒到的既有盤點，盤點狀態切成「未完成」；收尾時切回原本的狀態。
 *   第三版（現在，2026-10-08）：v26.10 資產盤點建立整頁改版，沒有「盤點狀態／期限」了。改成找「啟用中、今天在盤點期間內」
 *     的既有盤點，**不改資料**。setStatus／createCampaign／deleteCampaign 是舊版畫面的寫法，新版不能用，保留當歷史。
 *   注意：探索或測試按下的「確認／無法確認」會寫進這個既有盤點的紀錄（測試環境，使用者已同意）。
 *
 * 定位器取自錄製腳本 tests/資產管理/08_資產盤點/01、02（只讀，沒有改那兩支）。
 * 這支檔案是 .mjs：deep_explore.mjs（純 node）跟 Playwright 測試（TS）都要 import。
 *
 * 用法：
 *   const ctx = await setup(page, { baseUrl });     // 找盤點、切成未完成（一次）
 *   await enterConfirmCheck(page, ctx);             // 每次進確認頁之後：選盤點＋移除一級維運篩選
 *   await cleanup(page, ctx);                       // 盤點狀態切回原本的
 */

const REQUEST_PAGE = '/assetsmanager/#/confirmRequest';
const CHECK_API = '/confirm-check-record/';

const stamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

async function waitLoading(page) {
  await page.waitForTimeout(300);
  await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: 60000 }).catch(() => {});
}

/**
 * 準備一個「可以確認」的盤點（2026-10-05 第二版，使用者給的做法）：
 *   新建的盤點沒有任何資產（實測建好 7 分鐘仍是 0＋0＝0），不能用。
 *   改成：在資產盤點建立找一個「期限還沒到」的既有盤點（有資產），編輯 → 盤點狀態切成「未完成」→ 儲存。
 *   「已完成」的盤點就算期限沒到，確認頁也是唯讀（畫面寫「已於…到期，只能查看」，實際是狀態造成的）。
 * 回傳 ctx：{ baseUrl, name, deadline, restoreStatus }——cleanup 會把狀態切回原本的。
 */
export async function setup(page, { baseUrl }) {
  await page.goto(`${baseUrl}${REQUEST_PAGE}`, { waitUntil: 'domcontentloaded' });
  await waitLoading(page);
  await page.locator('tr.el-table__row').first().waitFor({ timeout: 30000 });
  const heads = (await page.locator('.el-table__header-wrapper th').allInnerTexts()).map((h) => h.replace(/\s+/g, ''));
  const rows = await page.locator('tr.el-table__row').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.innerText.replace(/\s+/g, ' ').trim())),
  );
  // 第三版（2026-10-08，v26.10 整頁改版，使用者確認是刻意的）：
  //   欄位：盤點事件、排程說明、狀態（啟用中／已停用）、盤點期間（「2026/10/07 至 2026/10/08」或「即日起 至 …」）…
  //   〔使用者 2026-10-08〕能按「確認」的條件＝狀態「啟用中」而且今天在盤點期間內（舊版的「盤點狀態／期限」沒了）。
  //   所以只找現成符合的盤點，不改任何資料；找不到就停下來請人處理（要不要改既有盤點的期間，使用者還沒決定）。
  const col = (name) => heads.findIndex((h) => h.startsWith(name));
  const [iName, iState, iPeriod] = [col('盤點事件'), col('狀態'), col('盤點期間')];
  if ([iName, iState, iPeriod].some((i) => i < 0)) throw new Error(`前置失敗：資產盤點建立的欄位跟預期不同：${heads.join('、')}`);
  const today = new Date().toLocaleDateString('sv-SE'); // 本地日期 YYYY-MM-DD（toISOString 是 UTC，早上 8 點前會差一天）
  const day = (s) => (s || '').replace(/\//g, '-');
  const inPeriod = (p) => {
    const m = /^(即日起|\d{4}\/\d{2}\/\d{2})\s*至\s*(\d{4}\/\d{2}\/\d{2})$/.exec(p || '');
    return !!m && (m[1] === '即日起' || day(m[1]) <= today) && today <= day(m[2]);
  };
  const pick = rows.find((c) => c[iState] === '啟用中' && inPeriod(c[iPeriod]) && !/^AUTOTEST-/.test(c[iName]));
  if (!pick) {
    const list = rows.map((c) => `${c[iName]}（${c[iState]}，${c[iPeriod]}）`).join('；');
    throw new Error(`前置失敗：資產盤點建立裡沒有「啟用中、今天在盤點期間內」的盤點，請人延長一筆的期間或新建：${list}`);
  }
  return { baseUrl, name: pick[iName], period: pick[iPeriod], restoreStatus: null };
}

/** 在資產盤點建立把指定盤點的「盤點狀態」切成指定值（未完成／已完成）並儲存 */
async function setStatus(page, name, want) {
  const row = page.locator('tr.el-table__row').filter({ has: page.locator('td').first().filter({ hasText: new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }) });
  await row.first().locator('button:has(i.el-icon-edit)').click();
  const item = page.locator('.el-form-item').filter({ hasText: '盤點狀態' }).filter({ visible: true }).first();
  await item.waitFor({ timeout: 10000 });
  if (!(await item.innerText()).includes(want)) await item.getByRole('switch').click();
  if (!(await item.innerText()).includes(want)) throw new Error(`前置失敗：「${name}」的盤點狀態切不到「${want}」`);
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/confirm-request/'), { timeout: 30000 });
  await page.getByRole('button', { name: '儲存' }).filter({ visible: true }).first().click();
  const res = await saved;
  if (!res.ok()) throw new Error(`前置失敗：儲存盤點狀態 API 回 ${res.status()}`);
  await waitLoading(page);
}

/** （第一版，保留備用）到資產盤點建立新增一個期限還沒到的盤點——新建的盤點沒有資產，目前不能拿來確認 */
export async function createCampaign(page, { baseUrl, prefix = 'AUTOTEST' }) {
  const name = `${prefix}-${stamp()}`;
  await page.goto(`${baseUrl}${REQUEST_PAGE}`, { waitUntil: 'domcontentloaded' });
  await waitLoading(page);
  await page.getByRole('button', { name: /新增$/ }).filter({ visible: true }).first().click();
  await page.getByRole('textbox', { name: '* 名稱 ：' }).fill(name);
  await page.getByRole('textbox', { name: '* 描述 ：' }).fill(`${name} 自動化前置資料，可刪`);
  await page.getByRole('combobox', { name: '* 盤點期限 ：' }).click();
  // 日期表格用 .available 標「可選」的格子；取最後一個＝這一頁最晚的日期，確保期限在未來
  // （錄製腳本取第一個，可能剛好是今天）
  await page.locator('.el-date-table td.available').filter({ visible: true }).last().click();
  const deadline = await page.getByRole('combobox', { name: '* 盤點期限 ：' }).inputValue().catch(() => '');
  if (!deadline) throw new Error('前置失敗：盤點期限沒有選到日期');
  const created = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/confirm-request/'), { timeout: 30000 });
  await page.getByRole('button', { name: '儲存' }).filter({ visible: true }).first().click();
  const res = await created;
  if (!res.ok()) throw new Error(`前置失敗：建立盤點 API 回 ${res.status()}`);
  await waitLoading(page);
  return { baseUrl, name, deadline };
}

/**
 * 在「目前這一頁」的盤點下拉選單選指定盤點（確認頁、統計頁共用同一種下拉）。
 * 錄製腳本的做法：點頁面上目前選中的盤點名稱打開，再點選項文字。
 */
export async function selectCampaign(page, name) {
  const select = page.locator('.el-select').filter({ visible: true }).filter({ hasNot: page.locator('.is-disabled') });
  const idx = await select.evaluateAll((els) =>
    els.findIndex((e) => !e.closest('.el-pagination, .PageItem, aside, .el-aside, header, .el-header, [role=tooltip], .el-dialog, div.panel')),
  );
  if (idx < 0) throw new Error('前置失敗：頁面上找不到盤點下拉選單');
  await select.nth(idx).click();
  // 下拉選單有展開動畫，要等選項真的出現才判斷（2026-10-05 試跑：沒等就判斷成「沒有這個選項」）。
  // 新建的盤點會排在第一個、而且預設就是選中的；點已選中的選項只會關閉選單，不會出錯。
  const opt = page.locator('.el-select-dropdown__item').filter({ visible: true }).filter({ hasText: new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) });
  try {
    await opt.first().waitFor({ state: 'visible', timeout: 8000 });
  } catch {
    await page.keyboard.press('Escape').catch(() => {});
    throw new Error(`前置失敗：盤點下拉選單裡沒有「${name}」`);
  }
  await opt.first().click();
}

/**
 * 已經在資產盤點確認頁（剛載入完）時呼叫：選自己的盤點、移除「一級維運」預設篩選。
 * 回傳 { readonly }：畫面還寫著「只能查看」就是 true（代表期限推論不成立或選錯盤點）。
 */
export async function enterConfirmCheck(page, ctx) {
  // 進頁面時系統會先送一個帶「一級維運：登入者」篩選的請求，1～2 秒才回來；
  // 沒等它就動，晚到的 0 筆回應會把後面的結果蓋掉（02_資產盤點確認.spec.ts 註解，2026-09-22 重現過）
  await page.waitForResponse((r) => r.url().includes(CHECK_API), { timeout: 15000 }).catch(() => {});
  await waitLoading(page);

  let reload = page.waitForResponse((r) => r.url().includes(CHECK_API), { timeout: 15000 }).catch(() => {});
  await selectCampaign(page, ctx.name);
  await reload;
  await waitLoading(page);

  // 「一級維運：<登入者>」標籤上的小叉叉一定要按掉，不然只看得到自己負責的資產（admin 是 0 筆）。
  // 標籤是清單請求回來後才畫出來的：先等它出現再按，按完要確認真的不見了——
  // 2026-10-05 第一版沒確認，標籤其實還在，看到 0＋0＝0 卻誤判成「新盤點沒有資料」。
  const tag = page.getByRole('button', { name: '關閉此標籤' }).filter({ visible: true });
  await tag.first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  for (let i = 0; i < 5 && (await tag.count()); i++) {
    reload = page.waitForResponse((r) => r.url().includes(CHECK_API), { timeout: 15000 }).catch(() => {});
    // 點 ✕ 上緣：下半部被標籤列的橫向捲軸蓋住，點正中間會一直等到逾時（12-23 F26、F27；同 ListPage 點關閉標籤）
    const b = await tag.first().boundingBox();
    await tag.first().click(b ? { position: { x: b.width / 2, y: Math.max(1, b.height * 0.2) } } : undefined);
    await reload;
    await waitLoading(page);
  }
  if (await tag.count()) throw new Error('前置失敗：「一級維運」篩選標籤按了叉叉還在');
  const readonly = await page.getByText(/已於.*到期.*只能查看/).filter({ visible: true }).count().then((n) => n > 0);
  const counts = ((await page.getByText(/＋.*＝/).filter({ visible: true }).first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ');
  return { readonly, counts };
}

/**
 * 讀頁面上方的盤點分布「已盤點 ＋ 未盤點 ＝ 資產總數」（確認頁、統計頁都有，畫面長 570 ＋ 42727 ＝ 43297）。
 * 回傳 { done, todo, total }；讀不到丟例外。
 */
export async function readCounts(page) {
  const el = page.getByText(/＋.*＝/).filter({ visible: true }).first();
  await el.waitFor({ state: 'visible', timeout: 15000 });
  const text = (await el.innerText()).replace(/\s+/g, ' ');
  const m = /([\d,]+) ＋ ([\d,]+) ＝ ([\d,]+)/.exec(text);
  if (!m) throw new Error(`看不懂盤點分布的數字：「${text}」`);
  const n = (s) => Number(s.replace(/,/g, ''));
  return { done: n(m[1]), todo: n(m[2]), total: n(m[3]), text };
}

/**
 * 收尾：setup 把盤點狀態從「已完成」切成「未完成」的話，切回去。
 * best-effort：失敗只回傳原因，不丟例外（不要因為清理失敗蓋掉真正的測試結果）
 */
export async function cleanup(page, ctx) {
  if (!ctx.restoreStatus) return null;
  try {
    await page.goto(`${ctx.baseUrl}${REQUEST_PAGE}`, { waitUntil: 'domcontentloaded' });
    await waitLoading(page);
    await page.locator('tr.el-table__row').first().waitFor({ timeout: 30000 });
    await setStatus(page, ctx.name, ctx.restoreStatus);
    return null;
  } catch (e) {
    return `「${ctx.name}」的盤點狀態沒切回「${ctx.restoreStatus}」：${e.message}`;
  }
}

/** （第一版，保留備用）刪掉 createCampaign 建的盤點 */
export async function deleteCampaign(page, ctx) {
  try {
    await page.goto(`${ctx.baseUrl}${REQUEST_PAGE}`, { waitUntil: 'domcontentloaded' });
    await waitLoading(page);
    const row = page.locator('tr.el-table__row').filter({ hasText: ctx.name });
    if (!(await row.count())) return `清單裡找不到「${ctx.name}」，可能已經被刪掉`;
    // 列操作按鈕只有圖示，「刪除」這個名字是滑鼠移上去才出現的提示，沒移上去前定位不到；
    // 用圖示 class 找（實測 2026-10-05：寄送明細 el-icon-message／通知 el-icon-s-promotion／
    // 複製 el-icon-document-copy／編輯 el-icon-edit／刪除 el-icon-delete）
    await row.first().locator('button:has(i.el-icon-delete)').click();
    const done = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/confirm-request/'), { timeout: 30000 });
    await page.getByRole('button', { name: '確認', exact: true }).filter({ visible: true }).first().click();
    const res = await done;
    return res.ok() ? null : `刪除 API 回 ${res.status()}`;
  } catch (e) {
    return `清理失敗：${e.message}`;
  }
}
