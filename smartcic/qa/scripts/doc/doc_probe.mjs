// 比對文件草稿的〔待確認〕由 AI 自己上 .89 查（11-25 使用者：「上 .89 看也是要讓 AI 做」）。
// 一個問題一次：開頁 → 每一步截圖（人名馬賽克）＋列出畫面上能點的東西 → AI 選一個點、或直接回答、或說查不到 → 最多 --steps 步。
// 唯讀：送出／確定／刪除…（safe_open 的 DANGER）一律不列給 AI 點；例外只有視窗外的「匯入／上傳／匯出／下載」（只開視窗）和視窗裡的「下一步」（只換頁）。
// 開關、頁籤、下拉、勾選在視窗裡可以點：只改表單畫面，沒按確定就不會存。
//
// 用法：node scripts/doc/doc_probe.mjs --page=/assetsmanager/#/… --question="SwitchPort 開關打開後多出哪些欄位" --out=<資料夾> [--steps=5]
//   輸出 <資料夾>/result.json：{ 結果: '答到'|'查不到', 答: '…', 圖: [{ file, what }], 步驟: [...], aiCalls }
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DLG, DANGER, settle, closeAll } from '../lib/safe_open.mjs';
import { screenshotWithPrivacy } from '../lib/privacy_shot.mjs';
import { isAiDown, aiDownText } from '../flow/ask_ai.mjs';
import { askFor } from '../flow/ai_models.mjs';
import { ROOT } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';

loadEnv();

// 能不能點（純函式，單元測試用）：視窗外只開視窗的例外、視窗裡下一步
export function allowed({ text, inDialog }) {
  const t = String(text || '').trim();
  if (!DANGER.test(t)) return true;
  if (!inDialog && /^[+＋]?\s*(匯入|上傳|匯出|下載)/.test(t)) return true;
  if (inDialog && /^下一步$/.test(t)) return true;
  return false;
}

// AI 回的一行 JSON：{"點":N} | {"答":"…","附圖":true} | {"查不到":"…"}
export function parseStep(text = '') {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    if (Number.isInteger(j.點)) return { click: j.點, why: String(j.為什麼 || '') };
    if (typeof j.答 === 'string' && j.答.trim()) return { answer: j.答.trim(), keep: j.附圖 !== false };
    if (typeof j.查不到 === 'string') return { none: j.查不到 || '查不到' };
  } catch { /* 不是 JSON */ }
  return null;
}

export function stepPrompt(question, items, history, step, max) {
  return ['你正在 .89 受測系統上查一件操作說明要寫的事。看截圖，決定下一步。',
    `要查的事：${question}`,
    `第 ${step}/${max} 步。${step === max ? '這是最後一步：一定要回「答」或「查不到」。' : ''}`,
    ...(history.length ? ['已經做過：', ...history.map((h, i) => `${i + 1}. ${h}`)] : []),
    '只回一行 JSON，三選一：{"點":編號,"為什麼":"…"}、{"答":"…","附圖":true}（附圖＝這張截圖適合放進文件）、{"查不到":"為什麼"}',
    '', '=== 畫面上能點的（編號. 位置 類型 文字）===',
    ...(items.length ? items.map((x) => `${x.n}. ${x.inDialog ? '[視窗]' : '[頁面]'} ${x.kind} ${x.text}`) : ['（沒有能點的）'])].join('\n');
}

async function listItems(page) {
  const raw = await page.evaluate((DLGSEL) => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const dlgs = [...document.querySelectorAll('body > .panel, .el-dialog__wrapper, .el-drawer__wrapper, .vxe-modal--wrapper, [role=dialog]')].filter(vis);
    const top = dlgs.at(-1);
    const sel = 'button, .el-button, [role=button], .el-switch, .el-tabs__item, [role=tab], .el-radio, .el-checkbox, .el-select, .el-collapse-item__header, a[href], i[class*="el-icon-"]';
    const out = [];
    document.querySelectorAll('[data-pb]').forEach((e) => e.removeAttribute('data-pb'));
    let n = 0;
    for (const e of document.querySelectorAll(sel)) {
      if (!vis(e)) continue;
      // 有視窗開著：只列最上層視窗裡的（底下被蓋住點不到）
      if (top && !top.contains(e)) continue;
      if (e.closest('.el-pagination, .el-menu, .sidebar, nav, .el-select-dropdown')) continue;
      if (e.matches('i') && e.closest('button, .el-button, [role=button], .el-switch, .el-select')) continue;
      if (e.matches('.el-button, [role=button]') && e.parentElement?.closest('button')) continue;
      const row = e.closest('.el-table__row');
      if (row && row.rowIndex > 0) continue;
      let text = (e.innerText || e.getAttribute('aria-label') || e.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 30);
      const label = e.closest('.el-form-item')?.querySelector('.el-form-item__label')?.textContent?.trim();
      const kind = e.matches('.el-switch') ? '開關' : e.matches('.el-tabs__item, [role=tab]') ? '頁籤' : e.matches('.el-radio') ? '單選' : e.matches('.el-checkbox') ? '勾選' : e.matches('.el-select') ? '下拉' : e.matches('i') ? '圖示' : e.matches('a') ? '連結' : '按鈕';
      if (['開關', '下拉', '勾選'].includes(kind) && label) text = `${label}${text ? `：${text}` : ''}`;
      if (!text && kind === '圖示') text = [...e.classList].find((c) => /el-icon-/.test(c)) || '';
      if (e.matches('.el-switch')) text += e.classList.contains('is-checked') ? '（現在開）' : '（現在關）';
      if (row) text = `表格第一列 ${text}`;
      e.setAttribute('data-pb', String(++n));
      out.push({ n, text, kind, inDialog: !!top });
    }
    return out;
  }, DLG);
  return raw.filter(allowed).slice(0, 60);
}

async function main() {
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const PAGE = arg('page'), Q = arg('question'), OUT = arg('out'), MAX = Number(arg('steps') || 5);
  if (!PAGE || !Q || !OUT) { console.error('用法：node scripts/doc/doc_probe.mjs --page=</模組/#/頁> --question="…" --out=<資料夾> [--steps=5]'); process.exit(2); }
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ storageState: process.env.DOC_AUTH || path.join(ROOT, 'playwright/.auth/agents-admin.json'), acceptDownloads: false, viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  // 原生 alert/confirm 一律取消（不要讓「確定刪除？」這類對話框被接受）
  page.on('dialog', (dg) => dg.dismiss().catch(() => {}));
  const res = { 結果: '查不到', 答: '', 圖: [], 步驟: [], aiCalls: 0 };
  try {
    await page.goto(B + PAGE, { timeout: 60000 });
    await settle(page);
    if (/login/i.test(page.url())) throw new Error('被導到登入頁，登入狀態過期');
    for (let step = 1; step <= MAX; step++) {
      // 點了之後跳出「確定要…嗎」的確認框：取消，不往下
      const box = page.locator('.el-message-box__wrapper:visible');
      if (await box.isVisible().catch(() => false)) { await box.getByRole('button', { name: /取消|關閉/ }).first().click({ timeout: 2000 }).catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(400); res.步驟.push('跳出確認框，已取消'); }
      const shot = path.join(OUT, `${String(step).padStart(2, '0')}.png`);
      fs.writeFileSync(shot, await screenshotWithPrivacy(page));
      const items = await listItems(page);
      let v = null;
      for (let k = 0; k < 2 && !v; k++) {
        res.aiCalls++;
        try { v = parseStep((await askFor('doc', stepPrompt(Q, items, res.步驟, step, MAX), { images: [shot], skill: 'compare-doc' })).text); } catch (e) {
          if (isAiDown(e)) { res.aiDown = aiDownText(e); break; } // AI 沒開起來：再試也一樣（ask_ai.mjs 的共用判斷）
          res.步驟.push(`AI 失敗：${e.message.slice(0, 100)}`);
        }
      }
      if (res.aiDown) { res.答 = res.aiDown; break; }
      if (!v) { res.答 = 'AI 沒照格式回'; break; }
      if (v.answer) { res.結果 = '答到'; res.答 = v.answer; if (v.keep) res.圖.push({ file: shot, what: Q.slice(0, 40) }); break; }
      if (v.none) { res.答 = v.none; break; }
      const it = items.find((x) => x.n === v.click);
      if (!it) { res.步驟.push(`AI 要點 ${v.click}，清單裡沒有`); continue; }
      res.步驟.push(`點 ${it.kind}「${it.text}」${v.why ? `（${v.why}）` : ''}`);
      const el = page.locator(`[data-pb="${it.n}"]`).first();
      if (it.kind === '下拉') await el.locator('input').first().click({ timeout: 3000 }).catch(() => el.click({ timeout: 3000 }).catch(() => {}));
      else await el.click({ timeout: 3000 }).catch(() => {});
      await settle(page);
      if (step === MAX) res.答 = `${MAX} 步內沒查到`;
    }
  } catch (e) { res.答 = `查證失敗：${e.message.split('\n')[0]}`; }
  await closeAll(page).catch(() => {});
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(res, null, 1));
  console.log(`${res.結果}：${res.答}（${res.步驟.length} 步、AI ${res.aiCalls} 次）`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
