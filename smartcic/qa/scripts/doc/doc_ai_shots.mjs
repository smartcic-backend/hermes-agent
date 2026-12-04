// 比對文件（全 AI 判斷，11-24）用：拍「現在的畫面」給 AI 看——頁面一張，再把只開視窗的按鈕（新增、編輯、檢視、進階搜尋…）各點開拍一張。
// 唯讀：按鈕規則跟 doc_verify_live 共用 scripts/lib/safe_open.mjs（送出、確定、刪除…一律不點；視窗的「下一步」只換頁、不送出）。
// 張數有上限（--max，預設 10；頁面＋頁籤先拍，再拍視窗）：使用者要求不要丟一堆給 AI。
// 用法：node scripts/doc/doc_ai_shots.mjs --page=/assetsmanager/#/assetsManager/userIpAllotment/apply --out=<資料夾> [--max=10]
//   輸出 <資料夾>/NN_<什麼>.png ＋ shots.json [{ file, what }]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { DLG, settle, closeAll, openCandidates, safePick } from '../lib/safe_open.mjs';
import { screenshotWithPrivacy } from '../lib/privacy_shot.mjs';
import { loadEnv } from '../lib/env.mjs';
loadEnv();

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const PAGE = arg('page'), OUT = arg('out'), MAX = Number(arg('max') || 10);
if (!PAGE || !OUT) { console.error('用法：node scripts/doc/doc_ai_shots.mjs --page=</模組/#/路由> --out=<資料夾> [--max=10]'); process.exit(2); }
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const shots = [];
const safeName = (s) => String(s).replace(/[\\/:*?"<>|\s]/g, '_').slice(0, 20) || '圖示';
async function shoot(page, what) {
  if (shots.length >= MAX) return false;
  const file = `${String(shots.length).padStart(2, '0')}_${safeName(what)}.png`;
  // 人名馬賽克：這些圖會進比對報告、草稿，發佈到文件中心（11-24 使用者）
  fs.writeFileSync(path.join(OUT, file), await screenshotWithPrivacy(page));
  shots.push({ file, what });
  console.log(`📷 ${file}（${what}）`);
  return true;
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ storageState: process.env.DOC_AUTH || 'playwright/.auth/agents-admin.json', acceptDownloads: false, viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
let code = 0;
try {
  await page.goto(B + PAGE, { timeout: 60000 });
  await settle(page);
  if (/login/i.test(page.url())) throw new Error('被導到登入頁，登入狀態過期');
  await shoot(page, '頁面');
  // 頁籤（11-24 第一次實跑：AI 說「已配發／已抽單／已退回」沒拍到）：先拍頁籤，再拍視窗；切完回第一個頁籤
  const tabs = page.locator('.el-tabs__item:visible, [role=tab]:visible');
  const nTab = Math.min(await tabs.count().catch(() => 0), 6);
  for (let i = 1; i < nTab && shots.length < MAX; i++) {
    const t = tabs.nth(i); const name = (await t.innerText().catch(() => '')).trim();
    // 頁籤只切換顯示、不改資料，不套 DANGER（「已配發／已抽單／已退回」含配發、抽單、退回會被誤擋，11-24 實跑）
    if (!name || !(await t.isVisible().catch(() => false))) continue;
    await t.click({ timeout: 3000 }).catch(() => {}); await settle(page);
    await shoot(page, `頁籤${name}`);
  }
  if (nTab > 1) { await tabs.first().click({ timeout: 3000 }).catch(() => {}); await settle(page); }
  const pick = safePick(await openCandidates(page), 14);
  for (const c of pick) {
    if (shots.length >= MAX) break;
    const before = page.url();
    const el = page.locator(`[data-dv="${c.id}"]`).first();
    if (!(await el.isVisible().catch(() => false))) continue;
    // 只有圖示的按鈕：用滑鼠提示文字當名字
    let name = c.text;
    if (!name) {
      await el.hover({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(350);
      name = (await page.locator('.el-tooltip__popper:visible, [role=tooltip]:visible').first().innerText({ timeout: 1000 }).catch(() => '')).trim() || c.icons.join(',');
    }
    await el.click({ timeout: 3000 }).catch(() => {});
    await settle(page);
    const dlg = page.locator(DLG).first();
    if (await dlg.isVisible().catch(() => false)) {
      await shoot(page, `${c.inRow ? '列上' : ''}${name}`);
      // 精靈式表單：「下一步」只換頁、不送出，最多 2 次
      for (let k = 1; k <= 2 && shots.length < MAX; k++) {
        const next = dlg.getByRole('button', { name: /^下一步$/ }).first();
        if (!(await next.isVisible().catch(() => false))) break;
        await next.click({ timeout: 3000 }).catch(() => {}); await settle(page);
        await shoot(page, `${name}_第${k + 1}步`);
      }
      // 視窗裡的「新增」再開一層（例：IP配發申請第二步的新增 → 新增單筆），拍完只關最上面那層
      const inner = page.locator(DLG).getByRole('button').filter({ hasText: /^\s*[+＋]?\s*新增\s*$/ }).last();
      if (shots.length < MAX && await inner.isVisible().catch(() => false)) {
        await inner.click({ timeout: 3000 }).catch(() => {}); await settle(page);
        await shoot(page, `${name}_視窗裡新增`);
        const c2 = page.locator('.el-dialog__wrapper:visible, body > .panel:visible').getByRole('button', { name: /^(取消|關閉|取 消)$/ }).first();
        if (await c2.isVisible().catch(() => false)) await c2.click({ timeout: 2000 }).catch(() => {}); else await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(400);
      }
    } else if (page.url() !== before) {
      await shoot(page, `${name}（換頁）`);
    }
    await closeAll(page);
    if (page.url() !== before) { await page.goto(before).catch(() => {}); await settle(page); }
  }
} catch (e) { console.error(`❌ ${e.message.split('\n')[0]}`); code = 1; }
await browser.close();
fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(shots, null, 1));
console.log(`完成：${shots.length} 張 → ${OUT}`);
process.exit(shots.length ? code : 1);
