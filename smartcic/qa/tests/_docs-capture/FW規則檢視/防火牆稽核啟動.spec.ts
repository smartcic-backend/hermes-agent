import { test } from '@playwright/test';
import { captureDocShot, resetDocShots } from '../doc-capture';

const MODULE = 'FW規則檢視';
const PAGE = '防火牆稽核啟動';

/**
 * 「防火牆稽核啟動」操作文件導覽腳本。
 *
 * 來源：tests/FW規則檢視_新/05_防火牆稽核啟動.spec.ts（回歸腳本），這裡只取它的
 * 操作動線，不做任何斷言——這支的職責是產生文件截圖，不是驗收。
 *
 * 兩個跟原回歸腳本不同、刻意為之的地方：
 *
 * 1. 網址用 baseURL 相對路徑，不寫死 IP。原回歸腳本是錄製產物，裡面寫死
 *    http://10.11.233.86/...，靠 tests/fixtures.ts 的 302 轉址改寫成 .env 的
 *    TEST_BASE_URL。這支是新手寫的腳本、不是錄製產物，直接吃 playwright.docs.config.ts
 *    的 baseURL 最單純：少一趟 302 來回，storageState 的 cookie origin 也直接對上。
 *
 * 2. 彈窗一律用「取消／關閉」離開，絕不按「儲存」，也絕不碰每列第三顆的刪除鈕
 *    （Safe-Navigation Rule）。此頁的 3 筆排程是既有環境資料，跑文件截圖不該動到它們。
 *
 * 版面定位備忘（2026-09-24 在 .89 實地確認）：
 * - 列表容器是 .views（含上方 .btnWrap 工具列、表格、下方分頁），跟 IP配發申請 那支一致。
 * - 「確認原因編輯」開的是標準 Element Plus 彈窗 .el-dialog.SetReason。
 * - 「新增／編輯／複製」開的**不是** .el-dialog，而是自訂的 .panel（帶最小化/最大化鈕），
 *   用 .el-dialog 會完全定位不到，這點跟本專案其他頁面的慣例不同，改動前請先確認。
 * - 每列「功能」欄的三顆圓鈕沒有 accessible name，只能靠語意 class 區分：
 *   複製 = .el-button--warning、編輯 = .el-button--primary、刪除 = .el-button--danger。
 */
test('文件截圖：防火牆稽核啟動', async ({ page }) => {
  // 重跑前先清掉上一次的 png 與 manifest，避免新舊截圖疊在同一份 manifest 裡
  resetDocShots({ module: MODULE, page: PAGE });

  // 預設的 1280 寬會讓這頁表格出現水平捲軸，「目前通知次數/稽核次數」與「通知主管」
  // 兩欄會被右側釘住的「功能」欄蓋掉、截圖上看不到。拉寬到 1920 讓整張表一次入鏡；
  // 順帶也讓下面幾個 .panel 表單能多露出一點內文欄位。
  await page.setViewportSize({ width: 1920, height: 1080 });

  await page.goto('/fwaudit/#/cpfwSchedule');
  await page.waitForLoadState('networkidle');

  const listView = page.locator('.views').first();
  await listView.waitFor({ state: 'visible', timeout: 15000 });

  // 禁止截空畫面：等列表真的有資料列渲染出來再拍，不然拍到的是「暫無資料」的空表格。
  const rows = page.locator('.el-table__body-wrapper tbody tr');
  await rows.first().waitFor({ state: 'visible', timeout: 15000 });

  // 1. 主要清單列表（含工具列與分頁）
  await captureDocShot(listView, { module: MODULE, page: PAGE, label: '主要清單列表', section: 'main' });

  // 2-3. 確認原因編輯 → 保留／不保留兩個頁籤
  //      這是工具列按鈕開的彈窗、屬於全域設定，不是針對某一列資料的操作，
  //      所以 section 明寫 'button'，歸到手冊的 `# 按鈕功能`（跟同模組的「進階搜尋」同一層級）。
  await page.getByRole('button', { name: /確認原因編輯/ }).click();
  const reasonDialog = page.locator('.el-dialog.SetReason');
  await reasonDialog.waitFor({ state: 'visible', timeout: 10000 });
  await captureDocShot(reasonDialog, { module: MODULE, page: PAGE, label: '確認原因編輯視窗', section: 'button' });

  await reasonDialog.getByText('不保留', { exact: true }).click();
  await page.waitForTimeout(500);
  await captureDocShot(reasonDialog, { module: MODULE, page: PAGE, label: '不保留原因設定', section: 'button' });

  // exact: true 不可省略——標題列那顆 X 的 aria-label 是「關閉此對話框」，
  // 不加 exact 會同時命中它跟底部的「關閉」鈕，觸發 strict mode violation。
  await reasonDialog.getByRole('button', { name: '關閉', exact: true }).click();
  await reasonDialog.waitFor({ state: 'hidden', timeout: 10000 });

  // 以下擷取順序刻意排成「新增 → 複製 → 編輯 → 批量刪除」，對齊 文件中心_Markdown文件/
  // 底下既有文件一致的章節順序——build_manual.mjs 是照 manifest 的順序輸出的，
  // 這裡順手排好，組出來的草稿骨架就不用再人工搬動。

  // 4-5. 新增行程 → 預設的員工通知信，以及主管通知信頁籤
  await page.getByRole('button', { name: /新增/ }).click();
  const addPanel = page.locator('.panel').first();
  await addPanel.waitFor({ state: 'visible', timeout: 10000 });
  await captureDocShot(addPanel, { module: MODULE, page: PAGE, label: '新增行程視窗', section: 'step' });

  await addPanel.getByText('主管通知信', { exact: true }).click();
  await page.waitForTimeout(500);
  await captureDocShot(addPanel, { module: MODULE, page: PAGE, label: '主管通知信設定', section: 'step' });

  await addPanel.getByRole('button', { name: '取消' }).click();
  await addPanel.waitFor({ state: 'hidden', timeout: 10000 });

  // 6. 複製行程（第一列的複製鈕）——開的是「新增行程」但帶入來源排程內容
  const firstRow = rows.first();
  await firstRow.locator('button.el-button--warning').click();
  const copyPanel = page.locator('.panel').first();
  await copyPanel.waitFor({ state: 'visible', timeout: 10000 });
  await captureDocShot(copyPanel, { module: MODULE, page: PAGE, label: '複製行程視窗', section: 'step' });
  await copyPanel.getByRole('button', { name: '取消' }).click();
  await copyPanel.waitFor({ state: 'hidden', timeout: 10000 });

  // 7. 編輯行程（第一列的鉛筆鈕）——欄位帶入既有內容、稽核事件鎖定不可改
  await firstRow.locator('button.el-button--primary').click();
  const editPanel = page.locator('.panel').first();
  await editPanel.waitFor({ state: 'visible', timeout: 10000 });
  await captureDocShot(editPanel, { module: MODULE, page: PAGE, label: '編輯行程視窗', section: 'step' });
  await editPanel.getByRole('button', { name: '取消' }).click();
  await editPanel.waitFor({ state: 'hidden', timeout: 10000 });

  // 8. 批量刪除：工具列的「刪除已選」平常不存在，要勾選至少一列才會冒出來，
  //    所以一定要先勾再截圖。只勾選、絕不按下「刪除已選」——勾選是純前端狀態，
  //    不會動到任何資料。
  await firstRow.locator('.el-checkbox').click();
  await page.waitForTimeout(300);
  await captureDocShot(listView, { module: MODULE, page: PAGE, label: '批量刪除操作', section: 'step' });
  await firstRow.locator('.el-checkbox').click(); // 還原勾選狀態
});
