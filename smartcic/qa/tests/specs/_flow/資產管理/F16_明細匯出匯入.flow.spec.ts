// 流程：IP資產明細變更：匯出 → 改 → 匯入｜代號：F16｜頁面：IP資產明細變更｜不用：API
// F16 資產管理 › IP資產明細變更：匯出 → 改 Hostname → 匯入（畫面版）。API 版：匯出是前端產檔（沒有 API），匯入的寫入 API 記在這支的 annotation。
// 規格：系統知識/業務流程/資產管理.md F16（10/08 手動實測正常；使用者 11-20 要補）。
// 〔實測 11-20 probe〕IP 篩選後按「匯出」直接下載「IP資產明細變更.xlsx」（只有目前清單那幾列，前端產檔、沒打 API）；
//   欄位：id、ip、Hostname、作業系統、一級維運、二級維運、系統名稱、系統用途、防毒軟體、機房位置、功能。
//   「匯入」直接跳選檔視窗。改檔用 python openpyxl（同 scripts/seed/make_import_xlsx.py）。
import { test, expect } from '../../../fixtures';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { Api, ADMIN, mark } from '../../_api/資產管理/_lib';
import { IP資產明細變更頁 } from '../../../../pom/pages/IP資產明細變更頁';

const 改Hostname = `
import openpyxl, sys
wb = openpyxl.load_workbook(sys.argv[1]); ws = wb.worksheets[0]
col = [c.value for c in ws[1]].index('Hostname') + 1
assert ws.max_row >= 2 and ws.cell(2, 2).value == sys.argv[3], 'export row is not the IP'
ws.cell(2, col).value = sys.argv[2]
wb.save(sys.argv[1])
`;

test('F16 IP資產明細變更：篩出自己那顆 → 匯出 → 檔案裡改 Hostname → 匯入 → Hostname＝新值', async ({ page }, info) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const m = mark('F16');
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN, m, `${m}-舊`)).status).toBe(201);
  const 新 = `${m}-新`;
  try {
    // 1. 篩出自己那顆 → 匯出
    const p = new IP資產明細變更頁(page);
    await p.開啟();
    const kw = page.getByPlaceholder('請輸入IP').filter({ visible: true }).first();
    await kw.fill(ip);
    await kw.press('Enter');
    await expect(page.getByRole('cell', { name: ip, exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/共\s*1\s*列/).first(), '篩選後應只剩自己那顆').toBeVisible();
    const dl = page.waitForEvent('download', { timeout: 60_000 });
    await page.getByRole('button', { name: '匯出' }).filter({ visible: true }).first().click();
    const file = path.join(info.outputDir, 'IP資產明細變更.xlsx');
    await (await dl).saveAs(file);

    // 2. 檔案裡改 Hostname
    execFileSync('python', ['-c', 改Hostname, file, 新, ip]);

    // 3. 匯入：選檔 → 有確認視窗就確認；記下寫入的 API
    const writes: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && /api\//.test(r.url()) && !/agg-query/.test(r.url())) writes.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    const fc = page.waitForEvent('filechooser', { timeout: 15_000 });
    await page.getByRole('button', { name: '匯入' }).filter({ visible: true }).first().click();
    await (await fc).setFiles(file);
    // 〔實測 11-20〕選檔後跳「資產明細變更匯入資料檢查」（列出檔案內容）→ 按「確定匯入」才寫入；之後若有確認框再按確定
    const 檢查 = page.locator('.el-dialog, div.panel').filter({ visible: true }).filter({ hasText: '匯入資料檢查' }).last();
    await expect(檢查, '選檔後沒有跳匯入資料檢查').toBeVisible({ timeout: 30_000 });
    info.annotations.push({ type: '匯入資料檢查', description: (await 檢查.innerText()).replace(/\s+/g, ' ').slice(0, 300) });
    await 檢查.getByRole('button', { name: '確定匯入' }).click();
    const box = page.locator('.el-message-box').filter({ visible: true }).getByRole('button', { name: /確定|確認|送出/ });
    if (await box.first().isVisible({ timeout: 5_000 }).catch(() => false)) await box.first().click();

    // 4. 讀回：Hostname＝檔案裡的新值
    await expect.poll(async () => (await api.ip(ip)).hostname, { timeout: 60_000, message: '匯入後 Hostname 沒變成檔案裡的新值' }).toBe(新);
    info.annotations.push({ type: '匯入寫入的 API', description: writes.join('、') || '（沒有）' });
    // 畫面上也看得到
    await p.開啟();
    await kw.fill(ip);
    await kw.press('Enter');
    await expect(page.getByRole('cell', { name: 新 }).first(), '畫面上 Hostname 沒變').toBeVisible({ timeout: 30_000 });
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
  }
});
