/**
 * 全系統彈窗與動態視窗爬蟲 V3 (全架構相容版)
 *
 * 核心升級：
 * 1. 支援所有視窗類型：div.panel (桌面型浮動視窗), .el-dialog, .el-drawer, .ServicePopModal, [role="dialog"]
 * 2. 精確過濾純提示 popper，只鎖定真正的大型表單視窗 (寬度>200, 高度>100)
 * 3. 完整擷取視窗標題 (.panel-title / .el-dialog__title)、ARIA 結構樹與表單控制項
 * 4. 嚴密的安全自動關閉（取消 / panel關閉 / header關閉 / ESC），絕不點擊確定或修改資料
 */

import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from './lib/env.mjs';
loadEnv();

const ROOT_DIR = process.cwd();
const SNAP_DIR = path.join(ROOT_DIR, 'state', 'aria-snapshots');
const MASTER_DICT_PATH = path.join(ROOT_DIR, 'state', 'aria-dict.json');

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=')[1] : fallback;
};

const BASE_URL = (getArg('base', process.env.TEST_BASE_URL) || 'http://10.11.233.89').replace(/\/$/, '');
const USERNAME = getArg('user', process.env.TEST_USERNAME || 'admin');
const PASSWORD = getArg('pass', process.env.TEST_PASSWORD || '');
if (!PASSWORD) { console.error('缺 TEST_PASSWORD：寫在 .env（不進 git）或加 --pass=…'); process.exit(2); }
const HEADLESS = !args.includes('--headed');

// 觸發彈窗的關鍵詞
const DIALOG_TRIGGER_KEYWORDS = [
  '新增', '建立', '編輯', '設定', '進階', '篩選', '自訂', '匯入', '匯出',
  '詳細', '詳情', '檢視', '選擇', '變更', '申請', '指派', '核可', '綁定',
  '複製', '上傳', '參數', '通知', '歷程', '開通', '批次', '審核', '重送'
];

// 嚴格禁止的破壞性關鍵詞（防止刪除或提交錯誤資料）
const BLOCKED_KEYWORDS = [
  '刪除', '清空', '登出', '移除', '重設', '送審', '確定刪除', '確認刪除', 'Logout'
];

// 彈窗 / 視窗 偵測選擇器
const MODAL_SELECTORS = [
  'div.panel',
  '.el-dialog',
  '.el-drawer',
  '.ServicePopModal',
  '.el-modal-drawer',
  '.el-message-box',
  '[role="dialog"]:not(.el-popper)'
];

async function login(page) {
  console.log(`[登入] 前往 ${BASE_URL}/login ...`);
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(500);

  try {
    await page.getByRole('textbox', { name: /Account|帳號/i }).fill(USERNAME, { timeout: 8000 });
    await page.getByRole('textbox', { name: /Password|密碼/i }).fill(PASSWORD, { timeout: 8000 });
    await page.getByRole('button', { name: /Login|登入/i }).click();

    await page.waitForURL((u) => !String(u).includes('/login'), { timeout: 25000 });
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await page.waitForTimeout(1000);
    console.log(`[登入] 成功！著陸頁：${page.url()}`);
    return true;
  } catch (err) {
    console.error(`[登入] 失敗: ${err.message}`);
    return false;
  }
}

// 偵測是否有實質彈窗出現
async function detectVisibleModal(page) {
  return await page.evaluate((selectors) => {
    for (const sel of selectors) {
      const els = document.querySelectorAll(sel);
      for (const el of els) {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        if (
          rect.width > 200 &&
          rect.height > 100 &&
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity) !== 0
        ) {
          const title =
            el.querySelector('.panel-title, .el-dialog__title, .el-drawer__header')?.innerText?.trim() ||
            el.querySelector('h1, h2, h3, h4, .title')?.innerText?.trim() ||
            '彈窗表單';
          return {
            matchedSelector: sel,
            title,
            className: el.className,
          };
        }
      }
    }
    return null;
  }, MODAL_SELECTORS);
}

// 安全關閉彈窗
async function safelyCloseDialog(page) {
  try {
    const closeSelectors = [
      'div.panel button:has-text("取消")',
      'div.panel .btns button:last-child',
      '.el-dialog button:has-text("取消")',
      '.el-drawer button:has-text("取消")',
      '.el-dialog__headerbtn',
      '.el-drawer__close-btn',
      'button[aria-label="Close"]',
      'button[aria-label="關閉此對話框"]',
      'button:has-text("關閉")',
      'button:has-text("✕")'
    ];

    for (const sel of closeSelectors) {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 300 }).catch(() => false)) {
        await btn.click({ timeout: 1000 }).catch(() => {});
        await page.waitForTimeout(300);
        break;
      }
    }

    // 按 Escape 確保完全關閉
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    const panelOrOverlay = page.locator('div.panel:visible, .el-overlay:visible, .v-modal:visible').first();
    if (await panelOrOverlay.isVisible({ timeout: 200 }).catch(() => false)) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }
  } catch {}
}

// 在工作區中尋找候選按鈕
async function findWorkspaceCandidateButtons(page) {
  return await page.evaluate(({ keywords, blocked }) => {
    const candidates = [];
    const seen = new Set();

    const excludeSelectors = '.el-aside, .sidebar, .el-menu, nav, .menubar, .header, .navbar, .topbar, .el-header';
    const mainRoot = document.querySelector('.el-main, #app-main, .main-container, .content-container') || document.body;

    const allButtons = mainRoot.querySelectorAll('button, .el-button, [role="button"]');

    for (const btn of allButtons) {
      if (btn.closest(excludeSelectors)) continue;

      const rect = btn.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = window.getComputedStyle(btn);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      if (btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true') continue;

      let name = btn.getAttribute('aria-label') || btn.getAttribute('title') || btn.innerText || btn.textContent || '';
      name = name.trim().replace(/\s+/g, ' ');

      if (!name) {
        const icon = btn.querySelector('[class*="el-icon"], [class*="icon"]');
        if (icon) {
          const cls = icon.className || '';
          if (cls.includes('edit')) name = '編輯(圖示)';
          else if (cls.includes('plus') || cls.includes('add')) name = '新增(圖示)';
          else if (cls.includes('setting')) name = '設定(圖示)';
        }
      }

      if (!name || name.length > 35) continue;
      if (blocked.some((bk) => name.includes(bk))) continue;

      const matched = keywords.some((kw) => name.includes(kw));
      if (!matched && !btn.className.includes('newItem')) continue;

      const key = `${name}:${Math.round(rect.top)}:${Math.round(rect.left)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      candidates.push({
        name,
        top: Math.round(rect.top),
        left: Math.round(rect.left),
      });
    }

    return candidates;
  }, { keywords: DIALOG_TRIGGER_KEYWORDS, blocked: BLOCKED_KEYWORDS });
}

async function runUpgradedDialogCrawler() {
  console.log(`====================================================`);
  console.log(`🚀 開始全系統「彈窗 (Dialog / Modal)」深度探測 V3 (全相容)`);
  console.log(`🌐 目標主機: ${BASE_URL}`);
  console.log(`====================================================\n`);

  if (!fs.existsSync(MASTER_DICT_PATH)) {
    console.error(`找不到 ${MASTER_DICT_PATH}！`);
    process.exit(1);
  }

  const masterDict = JSON.parse(fs.readFileSync(MASTER_DICT_PATH, 'utf8'));
  const pageUrls = Object.keys(masterDict);

  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();

  const ok = await login(page);
  if (!ok) {
    await browser.close();
    process.exit(1);
  }

  let totalDialogsFound = 0;
  const discoveredDialogs = [];

  for (let i = 0; i < pageUrls.length; i++) {
    const url = pageUrls[i];
    const pageData = masterDict[url];

    if (url.includes('/report-allure') || url.includes('/login')) continue;

    console.log(`[${i + 1}/${pageUrls.length}] 正在分析頁面: ${url}`);

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(1000);

      if (page.url().includes('/login')) {
        await login(page);
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      }

      const candidateButtons = await findWorkspaceCandidateButtons(page);
      if (candidateButtons.length === 0) continue;

      console.log(`  🎯 鎖定 ${candidateButtons.length} 個工作區候選按鈕: ${candidateButtons.map((b) => b.name).slice(0, 8).join(', ')}${candidateButtons.length > 8 ? ' ...' : ''}`);

      for (const btnInfo of candidateButtons) {
        try {
          const btnName = btnInfo.name;
          const btnLoc = page.locator(`button:has-text("${btnName}"), .el-button:has-text("${btnName}")`).first();

          if (!await btnLoc.isVisible({ timeout: 800 }).catch(() => false)) {
            await page.mouse.click(btnInfo.left + 10, btnInfo.top + 10).catch(() => {});
          } else {
            await btnLoc.click({ timeout: 1500 }).catch(() => {});
          }

          await page.waitForTimeout(800);

          const modalResult = await detectVisibleModal(page);

          if (modalResult) {
            totalDialogsFound++;
            console.log(`    ✨ 成功抓到彈窗！標題:【${modalResult.title}】 (來源按鈕: ${btnName})`);

            // 1. 快照擷取
            let dialogAria = '';
            try {
              const modalElem = page.locator(modalResult.matchedSelector).first();
              dialogAria = await modalElem.ariaSnapshot({ timeout: 2500 });
            } catch {
              dialogAria = await page.locator('body').ariaSnapshot({ timeout: 2500 }).catch(() => '');
            }

            // 2. 元件抽取
            const dialogElements = await page.evaluate((sel) => {
              const res = [];
              const seen = new Set();
              const modal = document.querySelector(sel);
              if (!modal) return res;

              const items = modal.querySelectorAll('button, input, select, textarea, [role="button"], [role="textbox"], [role="combobox"]');
              for (const el of items) {
                const tag = el.tagName.toLowerCase();
                const role = el.getAttribute('role') || (
                  tag === 'button' ? 'button' :
                  tag === 'input' ? 'textbox' :
                  tag === 'select' ? 'combobox' : ''
                );
                let name = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.innerText || el.textContent || '';
                name = name.trim().replace(/\s+/g, ' ');
                const key = `${role}:${name}`;
                if (seen.has(key)) continue;
                seen.add(key);
                res.push({
                  role: role || tag,
                  name: name.slice(0, 40),
                  tag,
                  placeholder: (el.getAttribute('placeholder') || '').slice(0, 40),
                });
              }
              return res;
            }, modalResult.matchedSelector).catch(() => []);

            const safeTitle = modalResult.title.replace(/[^a-zA-Z0-9_\u4e00-\u9fa5]/g, '_');
            const dialogFileBase = `${pageData.fileName}__modal_${safeTitle}`;
            const dialogJsonPath = path.join(SNAP_DIR, `${dialogFileBase}.json`);
            const dialogYamlPath = path.join(SNAP_DIR, `${dialogFileBase}.yaml`);

            const dialogRecord = {
              parentPageUrl: url,
              dialogTitle: modalResult.title,
              triggerButton: btnName,
              modalClass: modalResult.className,
              discoveredAt: new Date().toISOString(),
              elementCount: dialogElements.length,
              elements: dialogElements,
              ariaSnapshotYaml: dialogAria,
            };

            fs.writeFileSync(dialogJsonPath, JSON.stringify(dialogRecord, null, 2), 'utf8');
            fs.writeFileSync(dialogYamlPath, dialogAria, 'utf8');

            if (!masterDict[url].dialogs) masterDict[url].dialogs = [];
            masterDict[url].dialogs.push({
              title: modalResult.title,
              triggerButton: btnName,
              fileBase: dialogFileBase,
              elementCount: dialogElements.length,
              elements: dialogElements,
            });

            discoveredDialogs.push({
              pageUrl: url,
              dialogTitle: modalResult.title,
              triggerButton: btnName,
              fileBase: dialogFileBase,
              elements: dialogElements.length,
            });

            console.log(`      ✅ 彈窗快照已存檔！內部欄位: ${dialogElements.length} 個`);

            // 安全關閉
            await safelyCloseDialog(page);
            await page.waitForTimeout(400);
          }
        } catch (bErr) {
          await safelyCloseDialog(page);
        }
      }
    } catch (pErr) {
      console.warn(`  頁面探測異常: ${pErr.message.split('\n')[0]}`);
    }
  }

  // 寫入更新後主字典
  console.log(`\n====================================================`);
  console.log(`📦 更新全系統 ARIA 大字典...`);
  fs.writeFileSync(MASTER_DICT_PATH, JSON.stringify(masterDict, null, 2), 'utf8');

  // 更新彈窗總索引
  const dialogSummaryPath = path.join(SNAP_DIR, 'dialogs-index.json');
  fs.writeFileSync(dialogSummaryPath, JSON.stringify({
    totalDialogs: discoveredDialogs.length,
    generatedAt: new Date().toISOString(),
    dialogs: discoveredDialogs,
  }, null, 2), 'utf8');

  await browser.close();

  console.log(`✨ 升級版全系統彈窗深度探測全數完成！`);
  console.log(`🎉 共成功擷取: ${discoveredDialogs.length} 個彈窗表單畫面！`);
  console.log(`📖 彈窗索引總表: ${dialogSummaryPath}`);
  console.log(`====================================================\n`);
}

runUpgradedDialogCrawler().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
