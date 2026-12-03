// 流程：Scan 參數 → 掃描排程｜代號：F31｜頁面：Nmap Scan 排程、Scan 參數
// F31 Scan 參數 → 掃描排程（畫面版）
// 規格：系統知識/業務流程/資產管理.md F31
// 步驟：Scan 參數 › 新增 mark → Nmap Scan 排程 › 新增，參數下拉選它 → 暫停／啟動；SNMP Scan 排程 同樣 → 清理
import { test, expect } from '../../../fixtures';
import { Api, AM, mark } from '../../_api/資產管理/_lib';
import { Scan_參數頁 } from '../../../../pom/pages/Scan 參數頁';
import { Nmap_Scan_排程頁 } from '../../../../pom/pages/Nmap Scan 排程頁';
import { SNMP_Scan_排程頁 } from '../../../../pom/pages/SNMP Scan 排程頁';
import { 選Scan參數, 選掃瞄範圍 } from './_畫面共用';

test('F31 Scan 參數 → 掃描排程：新增參數 → Nmap排程選參數 → 暫停／啟動 → SNMP排程 → 暫停／啟動 → 清理', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await Api.as(page);
  const m = mark('F31UI');
  const paramName = m;
  const nmapTitle = `NMAP-${Date.now().toString().slice(-6)}`;
  const snmpTitle = `SNMP-${Date.now().toString().slice(-6)}`;

  const 參數頁 = new Scan_參數頁(page);
  const nmap頁 = new Nmap_Scan_排程頁(page);
  const snmp頁 = new SNMP_Scan_排程頁(page);

  let paramCreated = false;
  let nmapCreated = false;
  let snmpCreated = false;

  try {
    // 1. Scan 參數 › 新增
    await 參數頁.開啟();
    await 參數頁.按頁面按鈕('新增');
    const paramDlg = 參數頁.視窗('新增scanParameter');
    await paramDlg.getByRole('textbox', { name: '* 名稱 ：' }).fill(paramName);
    
    // Nmap 欄位：處理 autoComplete 輸入
    const nmapInput = paramDlg.getByRole('textbox', { name: '* Nmap ：' });
    await nmapInput.click();
    await nmapInput.fill('');
    await nmapInput.pressSequentially('-sn', { delay: 50 });
    await nmapInput.evaluate((el: HTMLInputElement) => {
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.blur();
    });
    const suggestion = page.locator('.el-autocomplete-suggestion li, .el-select-dropdown__item').filter({ visible: true });
    if (await suggestion.count() > 0) {
      await suggestion.first().click();
    }

    await paramDlg.getByRole('textbox', { name: '描述 ：' }).fill(paramName);

    const paramPost = page.waitForResponse(
      (r) => r.url().includes('/scan-parameter/') && r.request().method() === 'POST',
      { timeout: 30_000 }
    );
    await 參數頁.按視窗按鈕('新增scanParameter', '儲存');
    const paramRes = await paramPost;
    expect(paramRes.status(), `新增 Scan 參數失敗: ${await paramRes.text()}`).toBeLessThan(300);
    paramCreated = true;

    // 驗證 Scan 參數列表中查得到
    await expect(page.locator('.el-table').first()).toContainText(paramName);

    // 2. Nmap Scan 排程 › 新增，參數下拉選它
    await nmap頁.開啟();
    await nmap頁.按頁面按鈕('新增');
    const nmapDlg = nmap頁.視窗('新增 scan 排程');

    // 填寫基本資料
    await nmapDlg.getByRole('textbox', { name: '* 名稱 ：' }).fill(nmapTitle);
    await nmapDlg.getByRole('textbox', { name: '描述 ：' }).fill(nmapTitle);

    // 掃描模式選 custom → 「掃描參數」下拉選剛建的參數；掃瞄範圍用穿梭框選種子網段（_畫面共用.ts，11-26 重測）
    await 選Scan參數(page, nmapDlg, paramName);
    await 選掃瞄範圍(page, nmapDlg);

    // 儲存 Nmap Scan 排程
    const nmapPost = page.waitForResponse(
      (r) => r.url().includes('/celery/nmap-result-stored/') && r.request().method() === 'POST',
      { timeout: 30_000 }
    );
    await nmapDlg.getByRole('button', { name: '儲存' }).click();
    const nmapRes = await nmapPost;
    expect(nmapRes.status(), `新增 Nmap 排程失敗: ${await nmapRes.text()}`).toBeLessThan(300);
    nmapCreated = true;

    // 檢查列表中出現該排程
    const nmapRow = page.locator('.el-table__row').filter({ hasText: nmapTitle }).first();
    await expect(nmapRow).toBeVisible({ timeout: 15_000 });

    // 狀態切換（點擊啟動／暫停按鈕）
    const nmapToggleBtn = nmapRow.locator('.el-icon-video-play, .el-icon-video-pause').first();
    const nmapPatch = page.waitForResponse(
      (r) => r.url().includes('/celery/nmap-result-stored/') && r.request().method() === 'PATCH',
      { timeout: 30_000 }
    );
    await nmapToggleBtn.click();
    const nmapPatchRes = await nmapPatch;
    expect(nmapPatchRes.status(), `Nmap 排程狀態切換失敗: ${await nmapPatchRes.text()}`).toBeLessThan(300);

    // 3. SNMP Scan 排程 › 新增
    await snmp頁.開啟();
    await snmp頁.按頁面按鈕('新增');
    const snmpDlg = snmp頁.視窗('新增 scan 排程');

    // 填寫基本資料
    await snmpDlg.getByRole('textbox', { name: '* 名稱 ：' }).fill(snmpTitle);
    await snmpDlg.getByRole('textbox', { name: '描述 ：' }).fill(snmpTitle);

    // Network 範圍（穿梭框；舊版樹狀時退回勾第一項）
    await 選掃瞄範圍(page, snmpDlg);

    // 儲存 SNMP Scan 排程
    const snmpPost = page.waitForResponse(
      (r) => r.url().includes('/celery/snmp-result-stored/') && r.request().method() === 'POST',
      { timeout: 30_000 }
    );
    await snmpDlg.getByRole('button', { name: '儲存' }).click();
    const snmpRes = await snmpPost;
    expect(snmpRes.status(), `新增 SNMP 排程失敗: ${await snmpRes.text()}`).toBeLessThan(300);
    snmpCreated = true;

    // 檢查列表中出現該排程
    const snmpRow = page.locator('.el-table__row').filter({ hasText: snmpTitle }).first();
    await expect(snmpRow).toBeVisible({ timeout: 15_000 });

    // 狀態切換（點擊啟動／暫停按鈕）
    const snmpToggleBtn = snmpRow.locator('.el-icon-video-play, .el-icon-video-pause').first();
    const snmpPatch = page.waitForResponse(
      (r) => r.url().includes('/celery/snmp-result-stored/') && r.request().method() === 'PATCH',
      { timeout: 30_000 }
    );
    await snmpToggleBtn.click();
    const snmpPatchRes = await snmpPatch;
    expect(snmpPatchRes.status(), `SNMP 排程狀態切換失敗: ${await snmpPatchRes.text()}`).toBeLessThan(300);

    // 4. 畫面刪除排程與參數
    // 刪除 SNMP Scan 排程
    const snmpDeleteBtn = snmpRow.locator('.el-icon-delete').first();
    const snmpDelResp = page.waitForResponse(
      (r) => r.url().includes('/celery/snmp-result-stored/') && r.request().method() === 'DELETE',
      { timeout: 30_000 }
    );
    await snmpDeleteBtn.click();
    await snmp頁.按視窗按鈕('提醒｜刪除', '確認');
    expect((await snmpDelResp).status()).toBeLessThan(300);
    snmpCreated = false;

    // 刪除 Nmap Scan 排程
    await nmap頁.開啟();
    const nmapRowToDel = page.locator('.el-table__row').filter({ hasText: nmapTitle }).first();
    const nmapDeleteBtn = nmapRowToDel.locator('.el-icon-delete').first();
    const nmapDelResp = page.waitForResponse(
      (r) => r.url().includes('/celery/nmap-result-stored/') && r.request().method() === 'DELETE',
      { timeout: 30_000 }
    );
    await nmapDeleteBtn.click();
    await nmap頁.按視窗按鈕('提醒｜刪除', '確認');
    expect((await nmapDelResp).status()).toBeLessThan(300);
    nmapCreated = false;

    // 刪除 Scan 參數
    await 參數頁.開啟();
    const paramRowToDel = page.locator('.el-table__row').filter({ hasText: paramName }).first();
    const paramDeleteBtn = paramRowToDel.locator('.el-icon-delete').first();
    const paramDelResp = page.waitForResponse(
      (r) => r.url().includes('/scan-parameter/') && r.request().method() === 'DELETE',
      { timeout: 30_000 }
    );
    await paramDeleteBtn.click();
    await 參數頁.按視窗按鈕('提醒｜刪除', '確認');
    expect((await paramDelResp).status()).toBeLessThan(300);
    paramCreated = false;
  } finally {
    // 兜底清理：如果 UI 流程中斷，以 API 清除殘留資料
    try {
      if (snmpCreated) {
        const list = await api.get('/esmanageapi/celery/snmp-result-stored/?size=100', '/scan/snmpscan');
        const item = list.json?.results?.find((x: any) => x.title === snmpTitle);
        if (item?.id) {
          await api.call('DELETE', `/esmanageapi/celery/snmp-result-stored/${item.id}/`, undefined, '/scan/snmpscan');
        }
      }
      if (nmapCreated) {
        const list = await api.get('/esmanageapi/celery/nmap-result-stored/?size=100', '/scan/ScanTask');
        const item = list.json?.results?.find((x: any) => x.title === nmapTitle);
        if (item?.id) {
          await api.call('DELETE', `/esmanageapi/celery/nmap-result-stored/${item.id}/`, undefined, '/scan/ScanTask');
        }
      }
      if (paramCreated) {
        const list = await api.get(`${AM}scan-parameter/?size=100`, '/scan/parameter');
        const item = list.json?.results?.find((x: any) => x.ParameterName === paramName);
        if (item?.id) {
          await api.call('DELETE', `${AM}scan-parameter/${item.id}/`, undefined, '/scan/parameter');
        }
      }
    } catch {
      // 忽略兜底例外
    }
  }
});
