import { test } from '@playwright/test';
import { captureDocShot, resetDocShots } from '../../doc-capture';

const MODULE = '資產管理/IP資產使用者功能';
const PAGE = '資產負責人核可';

/**
 * 「資產負責人核可」操作文件截圖導覽。
 *
 * 這支腳本的操作流程取自既有回歸測試，selector 也沿用那邊已經跑過的寫法：
 *   - tests/資產管理/03_IP資產使用者功能/查詢資料/04_資產負責人核可查詢.spec.ts
 *   - tests/資產管理/03_IP資產使用者功能/編輯資料/02_資產負責人變更核可編輯資料.spec.ts
 * 其中列上的操作鈕（審核／檢視）在這套系統是「只有 icon、沒有可見文字」的按鈕，
 * 真正帶語意的是 description 屬性，所以一律用
 *   getByRole('button', { description: 'xxx', exact: true })
 * 定位，不要退回 row.locator('button').first() 這種靠順序的寫法。
 *
 * 為什麼不再用 `if (await x.isVisible()) { ... }` 把每段包起來：
 * 上一版整支腳本每個區塊都是這種「看不到就跳過」的寫法，結果 7 個預定畫面只截到 4 個
 * （檢視明細 ×2、進階搜尋條件 ×1 全部靜默略過），而測試本身還是 PASS，
 * 是後來比對 manifest.json 才發現少圖。改成：每段用 test.step 包起來、
 * 失敗只記錄不中斷（後面的畫面還是要盡量截到），但最後統一檢查
 * EXPECTED_SHOTS 有沒有到齊，沒到齊就讓這支測試失敗並列出缺哪幾張。
 */

// 這一頁預期要產出的截圖（順序＝組稿順序）。有變動時這份清單跟下面的步驟要一起改。
const EXPECTED_SHOTS = [
  '變更申請清單',
  '審核視窗',
  '變更完成清單',
  '變更完成-檢視明細',
  '變更退回清單',
  '變更退回-檢視明細與原因',
  '進階搜尋條件',
];

test('文件截圖導覽：資產負責人核可', async ({ page }) => {
  resetDocShots({ module: MODULE, page: PAGE });

  const captured: string[] = [];
  const problems: string[] = [];

  /** 跑一段截圖流程；這一段掛掉只記下來，不影響後面其他畫面繼續截。 */
  const section = async (label: string, fn: () => Promise<void>) => {
    await test.step(label, async () => {
      try {
        await fn();
      } catch (err) {
        problems.push(`${label}：${(err as Error).message.split('\n')[0]}`);
      }
    });
  };

  const shoot = async (target: Parameters<typeof captureDocShot>[0], label: string) => {
    await captureDocShot(target, { module: MODULE, page: PAGE, label });
    captured.push(label);
  };

  /**
   * 關閉彈窗：優先點「取消／關閉」，再退回右上角的 el-dialog__headerbtn。
   * 刻意不用 Escape——這套系統有些對話框吃不到 Escape，殘留的遮罩會擋住後面所有點擊，
   * 導致後續步驟全部逾時（跟真正的 selector 問題長得一模一樣，很難查）。
   */
  const closeDialog = async () => {
    const cancel = page.getByRole('button', { name: /^(取消|關閉)$/ }).last();
    if (await cancel.isVisible({ timeout: 2000 }).catch(() => false)) {
      await cancel.click();
    } else {
      await page.locator('.el-dialog__headerbtn:visible').last().click({ timeout: 3000 });
    }
    // 等遮罩真的收掉，否則下一步點擊會被 .el-overlay 吃掉
    await page.locator('.el-overlay:visible').last().waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(400);
  };

  /** 切到指定頁籤，並等該頁籤的表格資料重新帶出來 */
  const gotoTab = async (name: string) => {
    await page.getByRole('tab', { name, exact: true }).click();
    await page.waitForTimeout(1200);
    await page.getByLabel(name).locator('.el-table__body-wrapper tbody tr').first()
      .waitFor({ state: 'visible', timeout: 15000 });
  };

  /** 點某頁籤第一列的操作鈕（審核／檢視），回傳開起來的對話框 */
  const openRowDialog = async (tabName: string, description: string) => {
    const firstRow = page.getByLabel(tabName).locator('.el-table__body-wrapper tbody tr').first();
    await firstRow.getByRole('button', { description, exact: true }).click();
    const dialog = page.locator('.el-dialog:visible, .panel:visible').last();
    await dialog.waitFor({ state: 'visible', timeout: 15000 });
    // 等對話框內的資料／表格帶出來，避免截到還在 loading 的空白框
    await page.waitForTimeout(1500);
    return dialog;
  };

  await page.goto('http://10.11.233.86/assetsmanager/#/assetsManager/userIpChange/approve');
  await page.waitForLoadState('networkidle');

  const container = page.locator('.views:visible').first();
  await container.waitFor({ state: 'visible', timeout: 20000 });
  // 等預設【變更申請】頁籤的清單資料真的帶出來再截，不要截到「暫無資料」的空清單
  await page.getByLabel('變更申請').locator('.el-table__body-wrapper tbody tr').first()
    .waitFor({ state: 'visible', timeout: 20000 });

  await section('變更申請清單', async () => {
    await shoot(container, '變更申請清單');
  });

  await section('審核視窗', async () => {
    const dialog = await openRowDialog('變更申請', '審核');
    await shoot(dialog, '審核視窗');
    await closeDialog();
  });

  await section('變更完成清單', async () => {
    await gotoTab('變更完成');
    await shoot(container, '變更完成清單');
  });

  await section('變更完成-檢視明細', async () => {
    const dialog = await openRowDialog('變更完成', '檢視');
    await shoot(dialog, '變更完成-檢視明細');
    await closeDialog();
  });

  await section('變更退回清單', async () => {
    await gotoTab('變更退回');
    await shoot(container, '變更退回清單');
  });

  await section('變更退回-檢視明細', async () => {
    const dialog = await openRowDialog('變更退回', '檢視');
    await shoot(dialog, '變更退回-檢視明細與原因');
    await closeDialog();
  });

  await section('進階搜尋條件', async () => {
    // 進階搜尋不是獨立的文字按鈕，而是工具列搜尋框（placeholder「請輸入申請人員帳號」）
    // 右側那顆只有 icon 的篩選鈕。回歸腳本裡是用 getByRole('button').nth(4) 點到的——
    // 那是錄製當下整頁按鈕的絕對索引，工具列或頁首按鈕數量一變就會點到別的東西，
    // 這裡改成依序嘗試帶語意的定位方式。
    const searchBtn = page
      .getByRole('button', { description: /進階搜尋|搜尋|篩選/ })
      .or(page.locator('.views:visible button[title*="搜尋"], .views:visible button[title*="篩選"]'))
      .or(page.locator('.views:visible .el-input button, .views:visible .el-input__suffix button'))
      .or(page.locator('.views:visible button:has(i[class*="search"]), .views:visible button:has(i[class*="operation"]), .views:visible button:has(i[class*="filter"])'))
      .first();

    try {
      await searchBtn.click({ timeout: 10000 });
    } catch (err) {
      // 點不到就把工具列現況印出來，讓下一次可以直接照著改 selector，
      // 而不是又只留下一句「找不到元素」什麼線索都沒有。
      const toolbar = await page.evaluate(() => {
        const out: Array<Record<string, string>> = [];
        document.querySelectorAll('.views button').forEach((b) => {
          const rect = (b as HTMLElement).getBoundingClientRect();
          if (rect.width === 0 || rect.top > 160) return; // 只看工具列那一排
          out.push({
            text: ((b as HTMLElement).innerText || '').trim().slice(0, 20),
            title: b.getAttribute('title') || '',
            desc: b.getAttribute('aria-description') || b.getAttribute('description') || '',
            icon: b.querySelector('i')?.className || '',
          });
        });
        return out;
      }).catch(() => []);
      console.error('[文件截圖] 進階搜尋鈕點不到，工具列目前的按鈕如下：', JSON.stringify(toolbar));
      throw err;
    }

    const dialog = page.locator('.el-dialog:visible, .panel:visible').last();
    await dialog.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(800);
    await shoot(dialog, '進階搜尋條件');
    await closeDialog();
  });

  const missing = EXPECTED_SHOTS.filter((label) => !captured.includes(label));
  console.log(`[文件截圖] 已截 ${captured.length}/${EXPECTED_SHOTS.length}：${captured.join('、')}`);
  if (missing.length > 0) {
    throw new Error(
      `文件截圖不完整，缺少 ${missing.length} 張：${missing.join('、')}\n` +
        (problems.length ? `各段失敗原因：\n  - ${problems.join('\n  - ')}` : '')
    );
  }
});
