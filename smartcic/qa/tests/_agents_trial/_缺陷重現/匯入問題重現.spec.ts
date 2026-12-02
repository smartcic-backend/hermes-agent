// 匯入問題重現（2026-10-13，使用者要求「重新確認 10/08 說的是不是真的」並附證據；測試環境，可以寫資料）
// 每項：錄影＋trace（不管成功失敗都留）、關鍵畫面截圖、API 狀態碼與回應寫進 annotations。
// 斷言寫「應該要怎樣」：缺陷還在就失敗（expect.soft，一項失敗不擋後面的步驟）。
// 會寫資料的：帳號管理填部門（萬一建成功 → 測完刪掉）、網段管理真的匯入（建 10.99.2.0/29 → 測完刪掉；10-20 前用 192.0.2.0，會刪到種子網段）、
//   協辨單管理編號空白按確定匯入（送出的 PATCH 網址缺編號，10/08 是 405 沒寫入）。
// 證據截圖：reports/<日期>/匯入重現/<項目>/；錄影與 trace 在 --output 指定的 test-results。
import { test, expect, type Page, type Locator } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

test.use({ video: 'on', trace: 'on' });
test.setTimeout(300_000);

const ROOT = path.resolve(__dirname, '../../..');
const DAY = new Date().toLocaleDateString('sv-SE');
const EVID = path.join(ROOT, 'reports', DAY, '匯入重現');
const WORK = path.join(EVID, '_檔案');
fs.mkdirSync(WORK, { recursive: true });
const SWEEP = path.join(ROOT, 'state/import-files/sweep');
const BAD = ['A_只有表頭.xlsx', 'D_表頭錯誤.xlsx', 'E_假xlsx.xlsx', 'E_空檔.xlsx'];

const PAGES = {
  帳號管理: '/basicsetting/#/membermanager',
  協辨單管理: '/fwaudit/#/applicationManager',
  網段管理: '/assetsmanager/#/twmadmin/network',
  IP資產明細變更: '/assetsmanager/#/assetsManager/ipStatusChange',
  IP配發申請: '/assetsmanager/#/assetsManager/userIpAllotment/apply',
};

// ───────── 共用 ─────────

/** 用 python openpyxl 產 xlsx（headers + rows） */
function xlsx(name: string, headers: string[], rows: unknown[][]) {
  const out = path.join(WORK, name);
  execFileSync('python', ['-I', '-c', `
import openpyxl,sys,json; sys.stdout.reconfigure(encoding='utf-8')
h,rows=json.loads(sys.argv[2]),json.loads(sys.argv[3])
wb=openpyxl.Workbook(); w=wb.active
w.append(h); [w.append(r) for r in rows]; wb.save(sys.argv[1])`, out, JSON.stringify(headers), JSON.stringify(rows)]);
  return out;
}

/** 讀匯出檔（看檔案內容判斷格式，不看副檔名：xlsx 或 CSV 都讀），只留表頭＋第 1 列，存成新的 xlsx
 *  2026-10-20 v26.10 起網段管理匯出改成 CSV（UTF-8 BOM），舊寫法只會讀 xlsx。 */
function keepFirstRow(src: string, name: string): { file: string; headers: string[]; row: unknown[] } {
  const out = path.join(WORK, name);
  const res = execFileSync('python', ['-I', '-c', `
import openpyxl,sys,json,io,csv; sys.stdout.reconfigure(encoding='utf-8')
raw=open(sys.argv[1],'rb').read()
if raw[:2]==b'PK':
  ws=openpyxl.load_workbook(io.BytesIO(raw)).active; rows=[r for r in ws.iter_rows(values_only=True)]
else:
  rows=list(csv.reader(io.StringIO(raw.decode('utf-8-sig'))))
h=list(rows[0]); r=list(rows[1]) if len(rows)>1 else []
n=openpyxl.Workbook(); w=n.active; w.append(h); w.append(r); n.save(sys.argv[2])
print(json.dumps({"headers":[str(x) for x in h],"row":[None if x is None else str(x) for x in r]},ensure_ascii=False))`, src, out], { encoding: 'utf8' });
  return { file: out, ...JSON.parse(res) };
}

function apiLog(page: Page) {
  const calls: { method: string; path: string; status: number; body: string; sent: string }[] = [];
  page.on('response', async (r) => {
    const m = r.request().method();
    const u = new URL(r.url());
    if (m === 'GET' || m === 'OPTIONS' || /agg-query|login|token|\/query\//.test(u.pathname)) return;
    calls.push({ method: m, path: u.pathname, status: r.status(), body: (await r.text().catch(() => '')).slice(0, 300).replace(/\s+/g, ' '), sent: (r.request().postData() ?? '').slice(0, 200) });
  });
  return calls;
}

/** 5 秒內出現過的訊息（el-message／notification／message-box） */
async function messages(page: Page, ms = 5000) {
  const seen = new Set<string>();
  for (let t = 0; t < ms; t += 250) {
    for (const m of await page.locator('.el-message:visible, .el-notification:visible, .el-message-box:visible').allInnerTexts()) seen.add(m.replace(/\s+/g, ' ').trim());
    await page.waitForTimeout(250);
  }
  return [...seen];
}

async function open(page: Page, url: string) {
  await page.goto('about:blank');
  await page.goto(url);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1500);
}

/** 按匯入鈕 → 選檔 */
async function chooseFile(page: Page, button: RegExp, file: string) {
  const chooser = page.waitForEvent('filechooser', { timeout: 15000 });
  await page.locator('.mainContent button:visible').filter({ hasText: button }).first().click();
  await (await chooser).setFiles(file);
  await page.waitForTimeout(2500);
}

const checkDialog = (page: Page) => page.locator('.el-dialog:visible, div.panel:visible').filter({ has: page.locator('tbody') }).last();

/** 檢查視窗：標題、表頭、每列每格（有錯誤提示的格子後面加 ⚠提示） */
async function readCheck(dlg: Locator) {
  if (!(await dlg.count())) return null;
  return dlg.evaluate((d) => {
    const text = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const title = text([...d.querySelectorAll('*')].find((e) => e.children.length === 0 && /匯入資料檢查|檢查/.test(e.textContent || '')));
    const headers = [...d.querySelectorAll('thead th')].map((th) => text(th)).filter(Boolean);
    const rows = [...d.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.querySelectorAll('td')].map((td) => {
        const v = (td.querySelector('input') as HTMLInputElement | null)?.value ?? text(td);
        const err = [...td.querySelectorAll('*')].find((e) => e.children.length === 0 && /無此|查無|錯誤|不存在|必填|格式|不正確|重複/.test(e.textContent || ''));
        return err ? `${v.replace(text(err), '').trim()} ⚠${text(err)}` : v;
      }),
    );
    return { title, headers, rows };
  });
}

async function shot(page: Page, dir: string, name: string) {
  fs.mkdirSync(path.join(EVID, dir), { recursive: true });
  const file = path.join(EVID, dir, `${name}.png`);
  await page.screenshot({ path: file });
  await test.info().attach(name, { path: file, contentType: 'image/png' });
}

/** 已知缺陷測試（test.fail）的前置檢查：還沒走到缺陷那一步就壞了＝另一個問題，不能被 test.fail 吃掉當成「缺陷還在」。
 *  改 expectedStatus＝passed 再丟錯 → 報告是真的失敗（unexpected），重測腳本會交缺陷員判斷（11-13：帳號匯入檢查視窗整個空白，11-11 被誤判成舊缺陷還在） */
function precondition(ok: boolean, what: string) {
  if (ok) return;
  test.info().expectedStatus = 'passed';
  throw new Error(`前置不符（不是已知缺陷的症狀）：${what}`);
}

const note = (type: string, v: unknown) => test.info().annotations.push({ type, description: typeof v === 'string' ? v : JSON.stringify(v) });

async function exportFile(page: Page, button: RegExp) {
  const dl = page.waitForEvent('download', { timeout: 120_000 });
  await page.locator('.mainContent button:visible').filter({ hasText: button }).filter({ hasNotText: /寄送|郵件/ }).first().click();
  const d = await dl;
  const p = path.join(WORK, `匯出_${d.suggestedFilename()}`);
  await d.saveAs(p);
  return { path: p, name: d.suggestedFilename() };
}

const total = async (page: Page) => Number(((await page.locator('.mainContent').innerText().catch(() => '')).match(/共\s*([\d,]+)\s*列/) || [])[1]?.replace(/,/g, '') ?? NaN);

async function search(page: Page, v: string) {
  const s = page.locator('.mainContent input:visible').first();
  await s.fill(v);
  await s.press('Enter');
  await page.waitForTimeout(2500);
}

/** 刪掉列表上含 key 的那一列（垃圾桶圖示 → 確認） */
async function deleteRow(page: Page, key: string) {
  const btn = page.locator('.el-table__fixed-right .el-table__body tr, .el-table__body tr').filter({ hasText: key }).locator('button:has(.el-icon-delete), button:has-text("刪除")').first();
  await btn.click();
  const box = page.locator('.el-message-box:visible');
  await box.waitFor();
  await box.getByRole('button', { name: /確定|確認/ }).last().click();
  return messages(page, 3000);
}

// ───────── 1. 壞檔沒反應 ─────────

for (const [name, folder, button] of [
  ['帳號管理', '帳號匯入', /帳號匯入/],
  ['協辨單管理', '協辨單匯入', /^\s*\S?\s*匯入\s*$/],
  ['網段管理', '網段匯入', /^\s*\S?\s*匯入\s*$/],
] as const) {
  test(`壞檔：${name} 匯入空檔／假 Excel／表頭錯誤，應該要有錯誤訊息`, async ({ page }) => {
    test.fail(true, `${name}_匯入空檔或壞檔沒有錯誤訊息。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）`);
    const dir = `壞檔沒反應_${name}`;
    const calls = apiLog(page);
    for (const f of BAD) {
      await open(page, PAGES[name]);
      calls.length = 0;
      await chooseFile(page, button, path.join(SWEEP, folder, f));
      const m = await messages(page);
      const dlg = await readCheck(checkDialog(page));
      await shot(page, dir, f.replace('.xlsx', ''));
      note(f, { 畫面訊息: m, 檢查視窗: dlg ? `${dlg.title}（${dlg.rows.filter((r) => r.length > 1).length} 列）` : '（沒有）', API: calls.map((c) => `${c.method} ${c.path} → ${c.status}`) });
      // 〔2026-10-13 實測〕壞檔會打開一個空的檢查視窗（0 列、暫無資料），沒有錯誤訊息、「確定匯入」照樣能按——這不算有反應
      expect.soft(m, `${name}：匯入「${f}」應該要有錯誤訊息（目前只打開空的檢查視窗、0 列，沒有任何說明）`).not.toEqual([]);
    }
  });
}

// ───────── 2. 帳號管理：填部門就失敗 ─────────

test('帳號管理：匯入有填「部門」的帳號，應該建立成功', async ({ page }) => {
  test.fail(true, '系統設定_帳號管理_匯入有部門的帳號送出失敗。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）');
  const dir = '帳號管理_填部門就失敗';
  const acct = `qa_dept_${Date.now() % 100000}`;
  const H = ['登入類型', '帳號', '密碼', '顯示名稱', '姓', '名', '角色', '部門', '工作地點', '電話', '分機', '手機', '信箱', '啟用', '管理者', '主管', '管理部門層級', '員工'];
  const file = xlsx('帳號_有填部門.xlsx', H, [['twmidm', acct, 'Qa!Import2026x', 'QA匯入測試', 'QA', '匯入測試', 'twmuser', '系統設計處', '', '', '', '', `${acct}@example.com`, true, false, false, '', true]]);
  const calls = apiLog(page);
  await open(page, PAGES.帳號管理);
  await chooseFile(page, /帳號匯入/, file);
  const dlg = checkDialog(page);
  const chk = await readCheck(dlg);
  note('檢查視窗', chk);
  await shot(page, dir, '1_檢查視窗');
  const confirm = dlg.getByRole('button').filter({ hasText: /^(確定匯入|確定|確認|匯入)$/ }).last();
  precondition(Boolean(chk?.rows.length) && (await confirm.isVisible().catch(() => false)), `帳號匯入檢查視窗沒有資料列或沒有「確定匯入」按鈕（${chk ? `${chk.rows.length} 列` : '找不到有表格的視窗'}）`);
  calls.length = 0;
  await confirm.click();
  const m = await messages(page);
  await shot(page, dir, '2_按確定匯入後');
  note('畫面訊息', m);
  note('API', calls);
  await open(page, PAGES.帳號管理);
  await search(page, acct);
  const created = await page.locator('.el-table__body tr').filter({ hasText: acct }).count();
  await shot(page, dir, '3_搜尋剛匯入的帳號');
  note('帳號', `${acct}：${created ? '有建立' : '沒有建立'}`);
  if (created) note('清除', await deleteRow(page, acct));
  expect.soft(calls.filter((c) => c.status >= 400).map((c) => `${c.method} ${c.path} → ${c.status} ${c.body}`), '送出不應該失敗').toEqual([]);
  expect.soft(m.join('｜'), '畫面不應該出現英文技術訊息').not.toMatch(/Incorrect type|Expected pk/);
  expect.soft(created, `帳號 ${acct} 應該建立成功`).toBeGreaterThan(0);
});

test('帳號管理：匯出應該匯出全部帳號，不是只有目前這一頁', async ({ page }) => {
  test.fail(true, '系統設定_帳號管理_匯出只匯出目前這一頁。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）');
  const dir = '帳號管理_匯出只有一頁';
  await open(page, PAGES.帳號管理);
  const n = await total(page);
  await shot(page, dir, '1_列表總數');
  const f = await exportFile(page, /匯出/);
  const rows = Number(execFileSync('python', ['-I', '-c', `
import openpyxl,sys,io
ws=openpyxl.load_workbook(io.BytesIO(open(sys.argv[1],'rb').read())).active
print(sum(1 for r in ws.iter_rows(min_row=2,values_only=True) if any(c is not None for c in r)))`, f.path], { encoding: 'utf8' }));
  note('結果', `畫面共 ${n} 列，匯出檔 ${f.name} 有 ${rows} 列`);
  fs.mkdirSync(path.join(EVID, dir), { recursive: true });
  fs.copyFileSync(f.path, path.join(EVID, dir, f.name));
  expect.soft(rows, `匯出檔應該有 ${n} 列`).toBe(n);
});

// ───────── 3. 自己匯出的檔案匯不回去 ─────────

test('網段管理：匯出的檔案（取 1 列、不改內容）應該能直接匯回', async ({ page }) => {
  test.fail(true, '資產管理_網段管理_匯出檔不能原樣匯回。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）');
  const dir = '網段管理_匯出檔匯不回去';
  await open(page, PAGES.網段管理);
  const f = await exportFile(page, /匯出/);
  const one = keepFirstRow(f.path, '網段_匯出1列原樣.xlsx');
  note('匯出檔', { 檔名: f.name, 表頭: one.headers, 第1列: one.row });
  fs.mkdirSync(path.join(EVID, dir), { recursive: true });
  fs.copyFileSync(one.file, path.join(EVID, dir, '網段_匯出1列原樣.xlsx'));
  await open(page, PAGES.網段管理);
  await chooseFile(page, /^\s*\S?\s*匯入\s*$/, one.file);
  const chk = await readCheck(checkDialog(page));
  note('檢查視窗', chk);
  await shot(page, dir, '檢查視窗');
  await checkDialog(page).getByRole('button', { name: '取消' }).click().catch(() => {});
  const errs = (chk?.rows ?? []).flat().filter((c) => c.includes('⚠'));
  expect.soft(chk, '應該出現匯入檢查視窗').not.toBeNull();
  expect.soft(errs, '原樣匯回不應該有錯誤').toEqual([]);
  const descIdx = one.headers.indexOf('說明');
  if (descIdx >= 0 && one.row[descIdx]) {
    const shown = (chk?.rows?.[0] ?? []).some((c) => c.includes(String(one.row[descIdx]).slice(0, 8)));
    expect.soft(shown, `匯出檔「說明」欄的內容（${String(one.row[descIdx]).slice(0, 20)}…）應該帶進匯入檢查`).toBe(true);
  }
});

test('協辨單管理：匯出的檔案（取 1 列、不改內容）應該能直接匯回', async ({ page }) => {
  test.fail(true, 'FW規則檢視_協辦單管理_匯出檔不能原樣匯回（檢查視窗標題是 ip 匯入）。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）');
  const dir = '協辨單管理_匯出檔匯不回去';
  await open(page, PAGES.協辨單管理);
  const f = await exportFile(page, /匯出/);
  // 找主旨空白的一列（10/08：匯出檔有主旨空白的，匯入卻規定必填）
  const one = keepFirstRow(f.path, '協辨單_匯出1列原樣.xlsx');
  note('匯出檔', { 檔名: f.name, 表頭: one.headers, 第1列: one.row });
  fs.mkdirSync(path.join(EVID, dir), { recursive: true });
  fs.copyFileSync(one.file, path.join(EVID, dir, '協辨單_匯出1列原樣.xlsx'));
  await open(page, PAGES.協辨單管理);
  await chooseFile(page, /^\s*\S?\s*匯入\s*$/, one.file);
  const chk = await readCheck(checkDialog(page));
  note('檢查視窗', chk);
  await shot(page, dir, '檢查視窗');
  await checkDialog(page).getByRole('button', { name: '取消' }).click().catch(() => {});
  // 〔2026-10-13〕10/08 說「主旨必填」是記錯：實際被擋的是「目前負責人」必填（匯出檔這欄是空的）。
  // 匯入本來就是用來改負責人，必填合理 → 只記錄、不判失敗
  note('原樣匯回的錯誤', (chk?.rows ?? []).flat().filter((c) => c.includes('⚠')));
  expect.soft(chk?.title ?? '', '檢查視窗標題不應該是「ip 匯入」').not.toMatch(/^ip\b|ip 匯入/i);
});

// ───────── 4. 協辨單管理：編號空白 → 405 ─────────

test('協辨單管理：編號空白時，應該在檢查階段擋下，不是送出後 405', async ({ page }) => {
  test.fail(true, 'FW規則檢視_協辦單管理_編號空白沒在檢查階段擋下、送出後 405。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）');
  const dir = '協辨單管理_編號空白405';
  const H = ['編號', '表單編號', '申請者', '申請日期', '主旨', '目前負責人'];
  const file = xlsx('協辨單_編號空白.xlsx', H, [['', `QA-WOD-${Date.now() % 1000000}`, 'admin', '2026-10-13', 'QA-主旨', 'admin']]);
  const calls = apiLog(page);
  await open(page, PAGES.協辨單管理);
  await chooseFile(page, /^\s*\S?\s*匯入\s*$/, file);
  const dlg = checkDialog(page);
  note('檢查視窗', await readCheck(dlg));
  await shot(page, dir, '1_檢查視窗');
  calls.length = 0;
  await dlg.getByRole('button', { name: '確定匯入' }).click();
  const m = await messages(page);
  await shot(page, dir, '2_按確定匯入後');
  note('畫面訊息', m);
  note('API', calls);
  expect.soft(calls.filter((c) => c.status >= 400).map((c) => `${c.method} ${c.path} → ${c.status} ${c.body}`), '不應該送出會失敗的請求').toEqual([]);
  expect.soft(m.join('｜'), '畫面不應該出現英文技術訊息').not.toMatch(/Method|not allowed/i);
});

// ───────── 5. 機房位置：兩頁檢查不一致 ─────────

// 10/14 起 .89 重置後機房只剩 default／預設機房，10/13 那組值全部不存在 → 改用自建的 QA 機房（重置後先跑「建立 QA 測試機房」）。
// QA-02 的「-」前段 QA 剛好是另一筆的代號，用來重現 IP配發申請切字串對到別的機房（10/13 實際資料的 JHO-10F → JHO 同樣情況）。
const QA_ROOMS = [
  { code: 'QA01', name: 'QA測試機房1' },
  { code: 'QA-02', name: 'QA測試機房2' },
  { code: 'QA', name: 'QA測試機房' },
];
const ROOMS = ['QA01', 'QA測試機房1', 'QA-02', 'QA測試機房2'];

test('機房位置：建立 QA 測試機房（已存在就跳過，不刪）', async ({ page }) => {
  const listed = page.waitForResponse((r) => /\/data-center\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'GET');
  await open(page, '/assetsmanager/#/assetsManager/DataCenter');
  const have = new Set(((await (await listed).json()) as { code: string }[]).map((r) => r.code));
  for (const r of QA_ROOMS.filter((r) => !have.has(r.code))) {
    await page.getByRole('button', { name: /新增/ }).first().click();
    await page.getByRole('textbox', { name: '* 代號 ：' }).fill(r.code);
    await page.getByRole('textbox', { name: '* 名稱 ：' }).fill(r.name);
    const saved = page.waitForResponse((x) => /\/data-center\//.test(x.url()) && x.request().method() === 'POST');
    await page.getByRole('button', { name: '儲存' }).click();
    const res = await saved;
    note(`新增 ${r.code}`, `${res.status()} ${(await res.text()).slice(0, 200)}`);
    expect(res.ok(), `新增機房 ${r.code} 應該成功`).toBe(true);
    await page.waitForTimeout(1500);
  }
  const after = page.waitForResponse((r) => /\/data-center\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'GET');
  await open(page, '/assetsmanager/#/assetsManager/DataCenter');
  const rows = ((await (await after).json()) as { id: number; code: string; name: string }[]).filter((r) => QA_ROOMS.some((q) => q.code === r.code));
  note('QA 機房', rows);
  expect(rows.map((r) => r.code).sort()).toEqual(QA_ROOMS.map((r) => r.code).sort());
});

test('機房位置：同樣的值，IP配發申請和網段管理的檢查結果應該一致', async ({ page }) => {
  const dir = '機房位置兩頁檢查不一致';
  // 網段管理
  const HN = ['網段', 'Subnet', '說明', 'Gateway', '管理人員姓名', '管理人員部門', '管理人員', '保管人員姓名', '保管人員部門', '保管人員', 'Domain', '機房位置'];
  const fn = xlsx('網段_機房位置.xlsx', HN, ROOMS.map((r, i) => [`192.0.2.${i * 8}`, '255.255.255.248', `QA-機房-${i}`, `192.0.2.${i * 8 + 6}`, '', '', 'admin', '', '', 'admin', '', r]));
  await open(page, PAGES.網段管理);
  await chooseFile(page, /^\s*\S?\s*匯入\s*$/, fn);
  const cn = await readCheck(checkDialog(page));
  await shot(page, dir, '1_網段管理_檢查視窗');
  await checkDialog(page).getByRole('button', { name: '取消' }).click().catch(() => {});
  // IP配發申請：新增 → 下一步 → 匯入
  const HP = ['IP', 'SwitchPort', 'Hostname', '機房位置', '系統名稱', '系統用途', '作業系統', '一級維運', '二級維運', '設計人員'];
  const fp = xlsx('IP配發申請_機房位置.xlsx', HP, ROOMS.map((r, i) => ['TRUE', 'FALSE', `QA-room-${i}`, r, 'QA-sys', 'QA-use', 'NA_無作業系統', 'admin', 'admin', 'admin']));
  await open(page, PAGES.IP配發申請);
  await page.locator('.mainContent button:visible').filter({ hasText: /新增/ }).first().click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: /下一步/ }).click();
  await page.waitForTimeout(1000);
  await page.locator('input[type=file]').last().setInputFiles(fp);
  await page.waitForTimeout(3000);
  const cp = await page.evaluate(() => {
    const h = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /匯入資料檢查/.test(e.textContent || '') && e.getBoundingClientRect().width > 0);
    let d: Element | null | undefined = h;
    while (d && !d.querySelector('tbody tr')) d = d.parentElement;
    if (!d) return null;
    return [...d.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => ((td.querySelector('input') as HTMLInputElement | null)?.value ?? td.textContent ?? '').replace(/\s+/g, ' ').trim()));
  });
  await shot(page, dir, '2_IP配發申請_檢查視窗');
  // 移除錯誤列 → 確定匯入：通過的列加進申請明細（還沒送出申請），看明細表的機房位置實際對到哪一間
  const dlgP = page.locator('.el-dialog:visible, div.panel:visible').filter({ hasText: /匯入資料檢查/ }).last();
  await dlgP.getByRole('button', { name: /移除錯誤物件/ }).click().catch(() => {});
  await page.locator('.el-message-box:visible').getByRole('button', { name: '確認' }).click(); // 「確認移除所有錯誤項目？」
  await page.waitForTimeout(800);
  await dlgP.getByRole('button', { name: /確定匯入/ }).click();
  await page.waitForTimeout(2000);
  const detail = await page.locator('.el-table__body tr').filter({ hasText: /QA-room-/ }).allInnerTexts();
  note('IP配發申請明細（確定匯入後、未送出）', detail.map((t) => t.replace(/\s+/g, ' ')));
  await shot(page, dir, '3_IP配發申請_匯入後明細');
  const verdict = (cells: string[] | undefined) => (cells ? (cells.some((c) => /無此機房|無此地點/.test(c)) ? '不通過' : '通過') : '?');
  const pn = (cn?.rows ?? []).map((r) => verdict(r));
  const pp = (cp ?? []).map((r) => verdict(r));
  const table = ROOMS.map((r, i) => ({ 機房位置: r, 網段管理: pn[i] ?? '?', IP配發申請: pp[i] ?? '?' }));
  note('比較', table);
  note('網段管理檢查視窗', cn);
  note('IP配發申請檢查視窗', cp);
  fs.writeFileSync(path.join(EVID, dir, '比較.json'), JSON.stringify(table, null, 2));
  expect.soft(table.filter((t) => t.網段管理 !== t.IP配發申請), '同一個機房位置，兩頁的檢查結果應該一樣').toEqual([]);
  // 〔11-04〕兩頁檢查已一致（都收代號、不收名稱），但檢查一致不代表對到對的機房：
  // 明細的機房位置顯示成「代號-名稱」，QA-02 要對到 QA測試機房2，不是被切成 QA 對到 QA測試機房
  for (const [i, r] of ROOMS.entries()) {
    const row = detail.find((t) => t.includes(`QA-room-${i}`));
    if (!row) continue;
    const room = QA_ROOMS.find((q) => q.code === r || q.name === r);
    expect.soft(row, `${r} 匯入後機房位置應該是 ${room?.code}-${room?.name}`).toContain(`${room?.code}-${room?.name}`);
  }
});

// ───────── 6. 小項 ─────────

test('IP資產明細變更：匯入檢查視窗標題不應該是「network 匯入」', async ({ page }) => {
  // 2026-11-13 重測已修好（標題改成「資產明細變更匯入資料檢查」），拿掉 test.fail
  const dir = 'IP資產明細變更_檢查視窗標題';
  await open(page, PAGES.IP資產明細變更);
  const f = await exportFile(page, /匯出/);
  const one = keepFirstRow(f.path, '明細變更_匯出1列原樣.xlsx');
  await open(page, PAGES.IP資產明細變更);
  await chooseFile(page, /^\s*\S?\s*匯入\s*$/, one.file);
  const chk = await readCheck(checkDialog(page));
  const title = (await checkDialog(page).locator('.el-dialog__title, .panel-title, p').first().innerText().catch(() => '')).trim();
  note('檢查視窗', { 標題: title || chk?.title, 表頭: chk?.headers });
  await shot(page, dir, '檢查視窗');
  await checkDialog(page).getByRole('button', { name: '取消' }).click().catch(() => {});
  expect.soft(`${title} ${chk?.title}`, '標題不應該是 network').not.toMatch(/network/i);
});

test('IP配發申請：匯入空檔，訊息應該是中文；範本範例列的錯字', async ({ page }) => {
  test.fail(true, '資產管理_IP配發申請_匯入空檔訊息不是中文。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）');
  const dir = 'IP配發申請_空檔與範本';
  const empty = path.join(WORK, '空檔.xlsx');
  fs.writeFileSync(empty, '');
  const calls = apiLog(page);
  await open(page, PAGES.IP配發申請);
  await page.locator('.mainContent button:visible').filter({ hasText: /新增/ }).first().click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: /下一步/ }).click();
  await page.waitForTimeout(1000);
  await page.locator('input[type=file]').last().setInputFiles(empty);
  const m = await messages(page);
  await shot(page, dir, '1_匯入空檔');
  note('畫面訊息', m);
  note('API', calls);
  const tpl = path.join(ROOT, 'state/import-files/IP配發申請匯入_官方/A_官方範本原封不動.xlsx');
  const ex = execFileSync('python', ['-I', '-c', `
import openpyxl,sys,json; sys.stdout.reconfigure(encoding='utf-8')
ws=openpyxl.load_workbook(sys.argv[1]).active
print(json.dumps([c for c in list(ws.iter_rows(values_only=True))[1] if c], ensure_ascii=False))`, tpl], { encoding: 'utf8' });
  note('範本範例列（10/07 下載的官方範本）', ex.trim());
  expect.soft(m.join('｜'), '空檔的訊息應該是中文').not.toMatch(/The submitted file is empty/);
  expect.soft(ex, '範本範例列不應該有錯字 Hostanme').not.toMatch(/Hostanme/);
});

// ───────── 7. 網段管理真的匯入（背景工作修好了嗎） ─────────

test('網段管理：匯入一筆新網段，應該建立成功（測完刪掉）', async ({ page }) => {
  const dir = '網段管理_匯入沒有建立';
  const H = ['網段', 'Subnet', '說明', 'Gateway', '管理人員姓名', '管理人員部門', '管理人員', '保管人員姓名', '保管人員部門', '保管人員', 'Domain', '機房位置'];
  // 2026-10-20 改用 QA 專用資料：舊的 192.0.2.0 跟種子網段 192.0.2.0/24 重疊（成功時刪除會刪到種子），
  // 機房「H89201金門金寧次集線端」是正式資料，空環境沒有。改成 10.99.2.0/29＋種子機房 QA-SEED-機房A。
  const NET = '10.99.2.0';
  const file = xlsx('網段_新增.xlsx', H, [[NET, '255.255.255.248', 'QA-網段-匯入測試', '10.99.2.6', '', '', 'admin', '', '', 'admin', '', 'QA-SEED-機房A']]);
  const calls = apiLog(page);
  await open(page, PAGES.網段管理);
  const before = await total(page);
  await chooseFile(page, /^\s*\S?\s*匯入\s*$/, file);
  const dlg = checkDialog(page);
  note('檢查視窗', await readCheck(dlg));
  await shot(page, dir, '1_檢查視窗');
  calls.length = 0;
  await dlg.getByRole('button', { name: '確定匯入' }).click();
  const m = await messages(page);
  const box = page.locator('.el-message-box:visible');
  if (await box.count()) { note('確認框', await box.innerText()); await box.getByRole('button', { name: /確定|確認/ }).last().click(); m.push(...(await messages(page))); }
  await shot(page, dir, '2_按確定匯入後');
  note('畫面訊息', m);
  note('API', calls);
  // 背景建立可能要一點時間：最多等 60 秒
  let found = 0;
  for (let i = 0; i < 6 && !found; i++) {
    await open(page, PAGES.網段管理);
    await search(page, NET);
    found = await page.locator('.el-table__body tr').filter({ hasText: NET }).count();
    if (!found) await page.waitForTimeout(7000);
  }
  await shot(page, dir, '3_搜尋剛匯入的網段');
  note('結果', `匯入前共 ${before} 列；${NET} ${found ? '有建立' : '60 秒內沒有建立'}`);
  if (found) note('清除', await deleteRow(page, NET));
  expect.soft(found, `網段 ${NET} 應該建立成功`).toBeGreaterThan(0);
});
