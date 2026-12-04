// 匯入測試：IP資產指派/回收 →「匯入資料 ▾ 資產指派／資產變更」的合法流程，每支測完都還原。
// 規劃見 專案管理/規劃_匯入功能測試.md。會改資料（使用者 2026-10-07 同意）；每支只動一個 IP。
// 讀資料用 Page Object；匯入視窗、回收沒有 Page Object，定位器來自 2026-10-06～07 的實際探查（截圖 state/import-probe/）。
// 已知規則（實測）：「資產指派」只能用在未配發的 IP，已配發的會回 400「此 IPAddress 己被配發，無法重覆指派」；
//   已配發的 IP 要用「資產變更」。
import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { IP資產指派_回收頁 } from '../../../pom/pages/IP資產指派_回收頁';

const ROOT = path.resolve(__dirname, '../../..');
const TEMPLATE = {
  資產指派: path.join(ROOT, 'tests/_共用附件/匯入範本/資產指派_官方範本.xlsx'), // IPAddress、Hostname、一級維運、二級維運
  資產變更: path.join(ROOT, 'tests/_共用附件/匯入範本/資產變更_官方範本.xlsx'), // IPAddress、一級維運、二級維運
};
// 用種子網段的 IP（scripts/seed/seed_asset.mjs），環境重置後也有。以前寫死 10.0.0.5／61.31.81.2，重置後不存在（2026-10-27）
// API 測試只拿 192.0.2.100～.249，這兩顆不會被搶
const UNASSIGNED_IP = '192.0.2.250'; // 種子刻意留成未配發
const ASSIGNED_IP = '192.0.2.251'; // 種子指派：一級 admin、二級 qa_no_ipam

function makeFile(kind: keyof typeof TEMPLATE, name: string, rows: string[][]): string {
  fs.mkdirSync(test.info().outputDir, { recursive: true });
  const out = path.join(test.info().outputDir, name);
  execFileSync('python', [path.join(ROOT, 'scripts/seed/make_import_xlsx.py'), TEMPLATE[kind], out, JSON.stringify(rows)]);
  return out;
}

/** 整頁重新載入再開：這個頁面會記住上一次的篩選，同一個值再篩一次不會重新查詢，等列表回應會卡住 */
async function reopen(p: IP資產指派_回收頁, page: Page) {
  await page.goto('about:blank');
  await p.開啟();
}

/** 「帳號(中文名)」→「帳號」；空的（—）→ 空字串 */
const account = (cell: string | null) => (!cell || /^[—-]?$/.test(cell.trim()) ? '' : cell.split('(')[0]!.trim());

/** 用 IP 篩選（頁面預設標籤是「配發狀態：已配發」，所以查不到＝未配發），回傳該列；查不到回 null */
async function readRow(p: IP資產指派_回收頁, page: Page, ip: string) {
  await p.篩選文字('請輸入 IP', ip);
  const heads = await p.讀取表頭();
  const rows = await p.讀取資料列();
  if (rows.length === 0) return null;
  expect(rows, `IP ${ip} 最多 1 列`).toHaveLength(1);
  const col = (n: string) => rows[0]![heads.indexOf(n)] ?? '';
  // 表格沒有「二級維運」欄，要展開該列才看得到（展開內容：…二級維運： 帳號(中文名)）
  await page.locator('.el-table__body-wrapper tbody tr', { hasText: ip }).locator('.el-table__expand-icon').click();
  const detail = (await page.locator('.el-table__expanded-cell').innerText()).replace(/\s+/g, ' ');
  return { hostname: col('Hostname'), first: col('一級維運'), second: detail.match(/二級維運：\s*(\S+)/)?.[1] ?? '', detail };
}

/** 確認視窗：有輸入框就填 QA 原因，按送出／確定 */
async function answerPrompt(page: Page, reason: string) {
  const box = page.locator('.el-message-box').last();
  await box.waitFor();
  if (await box.getByRole('textbox').count()) await box.getByRole('textbox').fill(reason);
  await box.getByRole('button', { name: /送出|確定|確認/ }).click();
}

async function importFile(page: Page, kind: keyof typeof TEMPLATE, file: string) {
  await page.locator('button', { hasText: '匯入資料' }).click();
  await page.locator('.el-dropdown-menu__item', { hasText: kind }).click();
  await page.locator('input[type=file]').last().setInputFiles(file);
  await expect(page.getByText(`${kind}匯入申請`)).toBeVisible();
  // 寫入的請求在確認視窗按「送出」之後才發出，先開始等
  // agg-query 是用 POST 的「查詢」，不是寫入，要排除
  const write = page.waitForResponse((r) => r.request().method() !== 'GET' && /assetsmanagerapi/.test(r.url()) && !/agg-query/.test(r.url()));
  await page.getByRole('button', { name: '確定匯入' }).click();
  await answerPrompt(page, 'QA-匯入測試'); // 例：「請輸入指派原因」（預填「簡易配發流程，自動產生」）
  const res = await write;
  const r = { status: res.status(), url: res.url().replace(/^https?:\/\/[^/]+/, ''), body: (await res.text().catch(() => '')).slice(0, 300) };
  test.info().annotations.push({ type: `${kind} 寫入 API`, description: `${r.url} → ${r.status} ${r.body}` });
  return r;
}

// 不用 serial：兩支互不相依，一支失敗不該讓另一支被跳過（一律 --workers=1 執行）

test('資產指派：未配發的 IP 匯入指派，結果正確；回收後還原成未配發', async ({ page }) => {
  test.fail(true, 'Notion「資產管理_IP資產指派/回收_匯入資產指派時Hostname沒寫進去」（10-07 起每輪都重現）。修好會變紅→拿掉這行');
  const p = new IP資產指派_回收頁(page);
  await p.開啟();
  const before = await test.step('前置：IP 是未配發（已配發清單查不到）', () => readRow(p, page, UNASSIGNED_IP));
  test.skip(before !== null, `${UNASSIGNED_IP} 已經是已配發，不是乾淨的起點：${JSON.stringify(before)}`);

  const qaHost = `QA-assign-${Date.now().toString().slice(-6)}`;
  try {
    await test.step('匯入指派（Hostname QA-…、一級／二級維運 admin）', async () => {
      const r = await importFile(page, '資產指派', makeFile('資產指派', 'assign.xlsx', [[UNASSIGNED_IP, qaHost, 'admin', 'admin']]));
      expect(r.status, '指派寫入 API 不該是 4xx/5xx').toBeLessThan(400);
    });
    await test.step('已配發清單查得到，欄位跟檔案一致', async () => {
      await reopen(p, page);
      const now = await readRow(p, page, UNASSIGNED_IP);
      expect(now, '指派後應該變成已配發').not.toBeNull();
      test.info().annotations.push({ type: '指派後', description: JSON.stringify(now) });
      // 缺陷（Notion：資產管理_IP資產指派/回收_匯入資產指派時Hostname沒寫進去，2026-10-27 查到原因）：
      // 前端送 applydetail__Hostname，easy-allocate 認的是 Hostname，後端直接忽略。修好前這裡會失敗，soft 不中斷後面的檢查
      expect.soft(now!.hostname, '匯入檔的 Hostname 應該寫進去').toBe(qaHost);
      expect(account(now!.first)).toBe('admin');
      expect(account(now!.second)).toBe('admin');
    });
  } finally {
    await test.step('清理：回收這個 IP', async () => {
      await reopen(p, page);
      const row = await readRow(p, page, UNASSIGNED_IP);
      if (!row) return; // 指派沒成功，不用回收
      await page.locator('.el-table__body-wrapper tbody tr', { hasText: UNASSIGNED_IP }).locator('.el-checkbox').click();
      await page.locator('button', { hasText: '回收已選' }).click();
      await answerPrompt(page, 'QA-匯入測試清理');
      await page.waitForLoadState('networkidle');
      await reopen(p, page);
      expect(await readRow(p, page, UNASSIGNED_IP), '回收後應該回到未配發').toBeNull();
    });
  }
});

test('資產變更：已配發的 IP 匯入變更維運人員，結果正確；用原始值匯入改回來', async ({ page }) => {
  const p = new IP資產指派_回收頁(page);
  await p.開啟();
  const before = await test.step('記下原始值', () => readRow(p, page, ASSIGNED_IP));
  test.skip(before === null, `${ASSIGNED_IP} 不是已配發，無法測變更`);
  test.info().annotations.push({ type: '原始值', description: JSON.stringify(before) });
  // 改成跟原本不同的帳號，才看得出有沒有改到
  // 用種子建的 QA 帳號（scripts/seed/seed_basicsetting.mjs）；以前用 secondadmin，重置後沒有這個帳號
  const qaUser = account(before!.first) === 'admin' ? 'qa_ipam_mobile' : 'admin';
  try {
    await test.step(`匯入變更（一級／二級維運 → ${qaUser}）`, async () => {
      const r = await importFile(page, '資產變更', makeFile('資產變更', 'change.xlsx', [[ASSIGNED_IP, qaUser, qaUser]]));
      expect(r.status, '變更寫入 API 不該是 4xx/5xx').toBeLessThan(400);
    });
    await test.step('列表上的維運人員改了，Hostname 不變', async () => {
      await reopen(p, page);
      const now = (await readRow(p, page, ASSIGNED_IP))!;
      expect(account(now.first)).toBe(qaUser);
      expect(account(now.second)).toBe(qaUser);
      expect(now.hostname, '資產變更不該動到 Hostname').toBe(before!.hostname);
    });
  } finally {
    await test.step('還原：用原始值再匯入一次', async () => {
      await reopen(p, page);
      const now = await readRow(p, page, ASSIGNED_IP);
      if (now && account(now.first) === account(before!.first) && account(now.second) === account(before!.second)) return;
      await importFile(page, '資產變更', makeFile('資產變更', 'restore.xlsx', [[ASSIGNED_IP, account(before!.first), account(before!.second)]]));
      await reopen(p, page);
      const after = (await readRow(p, page, ASSIGNED_IP))!;
      expect(account(after.first), '還原後一級維運').toBe(account(before!.first));
      expect(account(after.second), '還原後二級維運').toBe(account(before!.second));
    });
  }
});
