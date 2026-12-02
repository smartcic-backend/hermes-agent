import { test, type Locator } from '@playwright/test';
import { captureDocShot, resetDocShots, type DocShotSection } from '../../doc-capture';

const MODULE = '資產管理/資產盤點';
const PAGE = '資產盤點建立';

/**
 * 「資產盤點建立」操作文件截圖導覽（v26.10 改版後，2026-10-08 寫）。
 *
 * 章節順序照舊文件（文件中心_Markdown文件/資產管理/資產盤點/資產盤點建立.md）：
 * 主要功能說明 → 新增 → 寄送明細 → 複製 → 編輯 → 刪除 → 按鈕功能（無法確認原因編輯）。
 * 舊文件的「通知」（列上紙飛機圖示）和「通知設定」（工具列按鈕）v26.10 已經拿掉，沒有對應截圖。
 * 每個功能跟舊文件一樣拍兩張：按鈕本身、按下去打開的視窗。
 *
 * 只看不改：視窗一律按「取消」或右上角關閉；刪除確認框按「取消」，不按「確認」。
 * 「無法確認原因管理」視窗裡每列都有「刪除」，只截圖、不點。
 * 列上的操作鈕只有圖示沒有文字，用圖示 class 定位（el-icon-message／document-copy／edit／delete）。
 */

const EXPECTED_SHOTS = [
  '主要清單列表',
  '新增按鈕', '新增視窗-員工通知信', '新增視窗-主管通知信', '新增視窗-排程通知開啟',
  '寄送明細按鈕', '寄送明細視窗',
  '複製按鈕', '複製視窗',
  '編輯按鈕', '編輯視窗',
  '刪除按鈕', '刪除確認',
  '無法確認原因編輯按鈕', '無法確認原因管理視窗',
];

test('文件截圖導覽：資產盤點建立', async ({ page }) => {
  resetDocShots({ module: MODULE, page: PAGE });
  page.setDefaultTimeout(15000); // 一步卡住只壞那一段，不要吃掉整支的 5 分鐘
  const captured: string[] = [];
  const problems: string[] = [];

  const section = async (label: string, fn: () => Promise<void>) => {
    await test.step(label, async () => {
      try { await fn(); } catch (err) { problems.push(`${label}：${(err as Error).message.split('\n')[0]}`); }
    });
  };
  const shoot = async (target: Locator, label: string, sec: DocShotSection) => {
    await captureDocShot(target, { module: MODULE, page: PAGE, label, section: sec });
    captured.push(label);
  };
  const panel = () => page.locator('div.panel:visible, .el-dialog:visible').last();
  const waitOpen = async () => {
    await panel().waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1000);
    return panel();
  };
  /** 關掉打開的視窗：只按「取消」或右上角 X，不按儲存／確認 */
  const close = async () => {
    const p = panel();
    const cancel = p.getByRole('button', { name: '取消', exact: true });
    if (await cancel.isVisible().catch(() => false)) await cancel.click();
    else await p.locator('.el-dialog__headerbtn, button[aria-label="關閉此對話框"], .panel-close, .el-icon-close').first().click({ timeout: 5000 });
    await page.locator('.el-overlay:visible').last().waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(500);
  };
  const firstRow = () => page.locator('.el-table__body-wrapper tbody tr').first();
  const rowIcon = (icon: string) => firstRow().locator(`button:has(.${icon})`).first();

  await page.goto('/assetsmanager/#/confirmRequest');
  await page.waitForLoadState('networkidle');
  const container = page.locator('.views:visible').first();
  await container.waitFor({ state: 'visible', timeout: 20000 });
  await firstRow().waitFor({ state: 'visible', timeout: 20000 });

  await section('主要清單列表', async () => { await shoot(container, '主要清單列表', 'main'); });

  await section('新增', async () => {
    // 按鈕名字前面有圖示字元（" 新增"），exact 比對不到；用結尾比對，排除「無法確認原因編輯」
    const btn = page.locator('.views button:visible').filter({ hasText: /新增\s*$/ }).first();
    await shoot(btn, '新增按鈕', 'step');
    await btn.click();
    const p = await waitOpen();
    await shoot(p, '新增視窗-員工通知信', 'step');
    await p.getByRole('tab', { name: '主管通知信' }).click();
    await page.waitForTimeout(600);
    await shoot(p, '新增視窗-主管通知信', 'step');
    // 排程通知打開後才會出現排程欄位；只切開關看畫面，不儲存
    // Element Plus 的 switch：role=switch 是隱藏的 input，點它會等到逾時；要點外層 .el-switch
    await p.locator('.el-form-item').filter({ hasText: '排程通知' }).locator('.el-switch').first().click();
    await page.waitForTimeout(800);
    await shoot(p, '新增視窗-排程通知開啟', 'step');
    await close();
  });

  for (const [name, icon] of [['寄送明細', 'el-icon-message'], ['複製', 'el-icon-document-copy'], ['編輯', 'el-icon-edit']] as const) {
    await section(name, async () => {
      const btn = rowIcon(icon);
      await shoot(btn, `${name}按鈕`, 'step');
      await btn.click();
      await shoot(await waitOpen(), `${name}視窗`, 'step');
      await close();
    });
  }

  await section('刪除', async () => {
    const btn = rowIcon('el-icon-delete');
    await shoot(btn, '刪除按鈕', 'step');
    await btn.click();
    const box = page.locator('.el-message-box:visible');
    await box.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(500);
    await shoot(box, '刪除確認', 'step');
    await box.getByRole('button', { name: '取消', exact: true }).click(); // 絕對不按確認
    await box.waitFor({ state: 'hidden', timeout: 10000 });
  });

  await section('無法確認原因編輯', async () => {
    const btn = page.locator('.views button:visible').filter({ hasText: '無法確認原因編輯' }).first();
    await shoot(btn, '無法確認原因編輯按鈕', 'button');
    await btn.click();
    await shoot(await waitOpen(), '無法確認原因管理視窗', 'button');
    await close();
  });

  const missing = EXPECTED_SHOTS.filter((l) => !captured.includes(l));
  console.log(`[文件截圖] 已截 ${captured.length}/${EXPECTED_SHOTS.length}：${captured.join('、')}`);
  if (missing.length) throw new Error(`文件截圖不完整，缺少 ${missing.length} 張：${missing.join('、')}\n各段失敗原因：\n  - ${problems.join('\n  - ')}`);
});
