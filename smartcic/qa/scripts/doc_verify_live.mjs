// 文件 vs 畫面：實際到 .89 確認（2026-11-04）。doc_check 只看快照，視窗裡的東西看不到；這支每頁真的打開，
// 點「只會開視窗」的按鈕（新增、編輯、檢視、進階搜尋、頁籤…）把看得到的字都收起來，再對文件寫的名字。
// 安全：會改資料的按鈕一律不點（送出、確定、刪除、清除、核可、退回、同步、執行、啟動、上傳…）；打開的視窗按 Esc／取消關掉；不填任何欄位。
// 用法：node scripts/doc_verify_live.mjs --in=reports/<日期>/_doc_check.json --out=reports/<日期>/_verify.json [--only=關鍵字]
//   --in 是 doc_check.mjs --all --json 的輸出
import { chromium } from '@playwright/test';
import dotenv from 'dotenv';
import fs from 'node:fs';
import { DANGER, OPEN_TEXT, DLG, settle, closeAll, openCandidates, safePick } from './lib/safe_open.mjs';
dotenv.config({ quiet: true });

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const rows = JSON.parse(fs.readFileSync(arg('in'), 'utf8')).filter((r) => r.missing.length && (!arg('only') || r.name.includes(arg('only')) || r.page.includes(arg('only'))));
const OUT = arg('out');

// 文件用中文名、畫面只有圖示的按鈕（跟 doc_check 的 ICON 一樣）
const ICON = { 寄送明細: 'el-icon-message', 複製: 'el-icon-document-copy', 編輯: 'el-icon-edit', 刪除: 'el-icon-delete', 通知: 'el-icon-s-promotion', 重新整理: 'el-icon-refresh', 下載: 'el-icon-download', 檢視: 'el-icon-view', 審核: 'icon-stamp', 回收: 'icon-recycle', 進階搜尋: 'el-icon-search', 搜尋: 'el-icon-search' };
const norm = (s) => String(s).replace(/[\s／/：:*\-、，,（）()「」]/g, '').toLowerCase();

async function harvest(page, bag) {
  const r = await page.evaluate(() => {
    const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
    // textContent 連沒顯示的也算（沒切到的頁籤、預先放好的視窗、下拉選單選項）；innerText 只有看得到的
    const t = [document.body.innerText, document.body.textContent];
    for (const e of document.querySelectorAll('[placeholder],[title],[aria-label],input[value]')) if (vis(e)) t.push(e.getAttribute('placeholder') || '', e.getAttribute('title') || '', e.getAttribute('aria-label') || '', e.value || '');
    const icons = new Set();
    for (const e of document.querySelectorAll('[class*="el-icon-"],[class*="icon-"]')) if (vis(e)) for (const c of e.classList) if (/icon-/.test(c)) icons.add(c);
    return { text: t.join('\n'), icons: [...icons] };
  });
  bag.text += '\n' + r.text; r.icons.forEach((i) => bag.icons.add(i));
}

async function clickTabs(page, bag, scope, clicked) {
  const tabs = scope.getByRole('tab');
  const n = Math.min(await tabs.count().catch(() => 0), 12);
  for (let i = 0; i < n; i++) {
    const tab = tabs.nth(i);
    const name = (await tab.innerText().catch(() => '')).trim();
    if (!name || DANGER.test(name) || !(await tab.isVisible().catch(() => false))) continue;
    await tab.click({ timeout: 3000 }).catch(() => {});
    await settle(page); await harvest(page, bag); clicked.push(`頁籤:${name}`);
  }
}

async function verify(row, ctx) {
  const page = await ctx.newPage();
  const bag = { text: '', icons: new Set() }; const clicked = []; const errors = [];
  try {
    await page.goto(B + row.page, { timeout: 60000 });
    await settle(page);
    if (/login/i.test(page.url())) throw new Error('被導到登入頁，登入狀態過期');
    await harvest(page, bag);
    await clickTabs(page, bag, page, clicked);
    // 收集「只會開視窗」的按鈕：文字符合 OPEN_TEXT、或只有安全圖示；表格只點第一列的 檢視／編輯
    const cand = await openCandidates(page);
    // 只有圖示的按鈕：滑鼠移過去讀提示文字（不點）
    for (const c of cand.filter((x) => !x.text).slice(0, 25)) {
      const el = page.locator(`[data-dv="${c.id}"]`).first();
      if (!(await el.isVisible().catch(() => false))) continue;
      await el.hover({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(350);
      const tip = await page.evaluate(() => [...document.querySelectorAll('.el-tooltip__popper, [role=tooltip], .el-popover')].map((e) => e.textContent).join('\n')).catch(() => '');
      bag.text += '\n' + tip;
    }
    await page.mouse.move(0, 0).catch(() => {});
    // 下拉選單：點開看選項，不點選項
    const dds = page.locator('.el-dropdown:visible');
    for (let i = 0; i < Math.min(await dds.count().catch(() => 0), 8); i++) {
      const dd = dds.nth(i); const label = (await dd.innerText().catch(() => '')).trim();
      if (DANGER.test(label) && !/^(批量|批次)/.test(label)) continue;
      await dd.hover({ timeout: 2000 }).catch(() => {}); await dd.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(500);
      await harvest(page, bag); clicked.push(`下拉:${label || '圖示'}`);
      await page.keyboard.press('Escape').catch(() => {}); await page.mouse.move(0, 0).catch(() => {}); await page.waitForTimeout(250);
    }
    const pick = safePick(cand, 14);
    for (const c of pick) {
      const before = page.url();
      const el = page.locator(`[data-dv="${c.id}"]`).first();
      if (!(await el.isVisible().catch(() => false))) continue;
      await el.click({ timeout: 3000 }).catch((e) => errors.push(`點 ${c.text || c.icons.join(',')}：${e.message.split('\n')[0]}`));
      await settle(page);
      await harvest(page, bag);
      const dlg = page.locator(DLG).first();
      if (await dlg.isVisible().catch(() => false)) {
        await clickTabs(page, bag, dlg, clicked);
        // 精靈式表單：「下一步」只換頁、不送出，最多按 2 次；「送出」「確定」一律不按
        for (let k = 0; k < 2; k++) {
          const next = dlg.getByRole('button', { name: /^下一步$/ }).first();
          if (!(await next.isVisible().catch(() => false))) break;
          await next.click({ timeout: 3000 }).catch(() => {}); await settle(page); await harvest(page, bag); clicked.push('視窗:下一步');
        }
        // 視窗裡的「新增」再開一層（例：IP配發申請第二頁的新增 → 新增單筆／多筆／網段新增 IP），收完字只關最上面那層
        // 按鈕的無障礙名稱會帶圖示字元，用看得到的文字比
        const inner = page.locator(DLG).getByRole('button').filter({ hasText: /^\s*[+＋]?\s*新增\s*$/ }).last();
        if (await inner.isVisible().catch(() => false)) {
          await inner.click({ timeout: 3000 }).catch(() => {}); await settle(page); await harvest(page, bag); clicked.push('視窗:新增');
          const c2 = page.locator('.el-dialog__wrapper:visible, body > .panel:visible').getByRole('button', { name: /^(取消|關閉|取 消)$/ }).first();
          if (await c2.isVisible().catch(() => false)) await c2.click({ timeout: 2000 }).catch(() => {}); else await page.keyboard.press('Escape').catch(() => {});
          await page.waitForTimeout(400);
        }
      }
      clicked.push(c.text || c.icons.join(','));
      await closeAll(page);
      if (page.url() !== before) { await page.goto(before).catch(() => {}); await settle(page); }
    }
  } catch (e) { errors.push(e.message.split('\n')[0]); }
  await page.close();
  const hay = norm(bag.text);
  const found = [], still = [];
  for (const t of row.missing) {
    const ok = hay.includes(norm(t)) || (ICON[t] && bag.icons.has(ICON[t])) || (/^下載/.test(t) && bag.icons.has('el-icon-download'));
    (ok ? found : still).push(t);
  }
  return { mod: row.mod, name: row.name, page: row.page, doc: row.doc, still, found, unmentioned: row.unmentioned, clicked, errors };
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ storageState: process.env.DOC_AUTH || 'playwright/.auth/agents-admin.json', acceptDownloads: false });
const results = [];
for (const r of rows) {
  const t0 = Date.now();
  const v = await verify(r, ctx);
  results.push(v);
  console.log(`${v.errors.length ? '⚠' : '✓'} ${r.mod} › ${r.name}：文件寫的 ${r.missing.length} 個，畫面找到 ${v.found.length}、還是找不到 ${v.still.length}（點了 ${v.clicked.length} 個，${((Date.now() - t0) / 1000).toFixed(0)}s）${v.errors.length ? '｜' + v.errors[0] : ''}`);
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
}
await browser.close();
