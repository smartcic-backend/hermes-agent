// 上 .89「只開視窗、不改資料」的共用規則（doc_verify_live.mjs、doc_ai_shots.mjs 共用，11-24 抽出來；兩邊規則不能各改各的）。
// 呼叫端（11-27 grep）：doc_ai_shots.mjs、doc_verify_live.mjs 用 openCandidates／safePick；doc_probe.mjs 只用 DANGER／DLG。探索、快照不用這份。
// 安全：會改資料的按鈕一律不點（送出、確定、刪除、清除、核可、退回、同步、執行、啟動、上傳…）；打開的視窗按 Esc／取消關掉；不填任何欄位。
export const DANGER = /刪除|清除|移除|送出|確定|確認|儲存|核可|退回|抽單|同步|執行|啟動|暫停|停用|啟用|重新|上傳|匯入|寄|通知|發佈|發布|套用|還原|重置|登出|配發|回收|批次|批量|立即|產生|建立|合併|下一步|上一步|提交|撤銷|結案|指派|轉件/;
// 「複製」（11-27 契約戊 C2 加入）：依據是既有資料，不是看名字猜——
//   - 系統知識/業務規則/FW規則檢視.md、RAS連線查閱.md（人寫）：〔操作說明〕「複製」開的是新增視窗、帶入原資料，儲存後才建立新的一筆；
//     10-07 探索記到「複製→PATCH」是探索點錯（開到編輯視窗），使用者手動驗證複製正常。
//   - pom/models/*.json 的 rowActions：14 頁實測點「複製」（圖示 el-icon-document-copy）都開「新增…」視窗（網段管理、作業系統管理、協辨單管理、
//     RAS Token 管理、各種排程…），沒有一頁是直接寫資料；另 3 頁沒記到（explored: null），也沒有反例。
//   開了只拍，照樣由 closeAll 按 Esc／取消關掉，不按儲存。
export const OPEN_TEXT = /^[+＋]?\s*(新增|進階搜尋|進階篩選|篩選|搜尋|編輯|檢視|設定|說明|展開|詳細|明細|查看|LOG|紀錄|欄位|複製)/;
export const SAFE_ICONS = ['el-icon-search', 'el-icon-plus', 'el-icon-edit', 'el-icon-view', 'el-icon-setting', 'el-icon-s-operation', 'el-icon-info', 'el-icon-question', 'el-icon-tickets', 'el-icon-document', 'el-icon-more', 'el-icon-document-copy'];
export const DLG = 'body > .panel:visible, .el-dialog__wrapper:visible, .el-drawer__wrapper:visible, .vxe-modal--wrapper.is--visible, .vxe-modal--wrapper.is--active, [role=dialog]:visible';

export async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
}

export async function closeAll(page) {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(250);
  }
  for (const sel of ['.el-dialog__wrapper:visible .el-dialog__headerbtn', '.el-drawer__wrapper:visible .el-drawer__close-btn', '.el-message-box__wrapper:visible .el-message-box__headerbtn', '.vxe-modal--wrapper.is--visible .vxe-modal--close-btn', 'body > .panel:visible .panel-header [class*=close]', '.vxe-modal--wrapper.is--visible .trigger--btn.vxe-icon-close, .vxe-modal--wrapper.is--visible [class*="close"]']) {
    const b = page.locator(sel).first();
    if (await b.isVisible().catch(() => false)) await b.click({ timeout: 2000 }).catch(() => {});
  }
  const cancel = page.locator(DLG).getByRole('button', { name: /^(取消|關閉|關 閉|取 消)$/ }).first();
  if (await cancel.isVisible().catch(() => false)) await cancel.click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(300);
}

// 頁面上「只會開視窗」的候選按鈕（不含視窗裡、分頁、選單；表格只看第一列）。會在元素上標 data-dv 給呼叫端定位。
export async function openCandidates(page) {
  const cand = await page.evaluate(({ SAFE_ICONS }) => {
    const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
    const out = [];
    document.querySelectorAll('button, .el-button, [role=button], i[class*="el-icon-"]').forEach((e, idx) => {
      if (!vis(e) || e.closest('body > .panel, .el-dialog__wrapper, .el-drawer__wrapper, .vxe-modal--wrapper, [role=dialog], .el-pagination, .el-menu, .sidebar, nav')) return;
      if (e.matches('i') && e.closest('button, .el-button, [role=button]')) return;
      const row = e.closest('.el-table__row');
      if (row && row.rowIndex > 0) return;
      const icons = [...(e.matches('i') ? [e] : e.querySelectorAll('i'))].flatMap((i) => [...i.classList]).filter((c) => /el-icon-/.test(c));
      e.setAttribute('data-dv', String(idx));
      out.push({ id: String(idx), text: (e.innerText || '').trim().slice(0, 20), icons, safeIcon: icons.some((c) => SAFE_ICONS.includes(c)), inRow: !!row });
    });
    return out;
  }, { SAFE_ICONS });
  return cand;
}
export const safePick = (cand, max = 14) => cand.filter((c) => !DANGER.test(c.text) && (OPEN_TEXT.test(c.text) || (!c.text && c.safeIcon))).slice(0, max);
