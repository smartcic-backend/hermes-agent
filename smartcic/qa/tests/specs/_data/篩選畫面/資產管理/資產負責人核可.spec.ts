// 資產管理 › 資產負責人核可：畫面版篩選（每頁獨立，11-26 試點）。
// 篩選欄位 → 表格欄的對應是 11-25 在 .89 逐頁籤讀表頭確認的，不靠名稱猜；表頭變了測試會紅（不會悄悄跳過）。
// 篩選值用種子（state/seed_asset.json 記的單號，scripts/seed/seed_asset.mjs 建），只讀、不按會寫入的按鈕。
import { test, expect } from '@playwright/test';
import { 資產負責人核可設定 as cfg } from '../../../../../pom/pages/資產負責人核可頁';
import { type 欄位, 種子資料, 種子值, 逐欄檢查, 種子單檢查, 日期檢查, 不存在檢查, 畫面沒有的欄位, 要跑 } from '../_lib';

const 頁籤們 = ['變更申請', '變更完成', '變更退回'];

// 11-25 實測表頭：
//   變更申請：申請序號｜申請人員｜申請說明｜變更數量｜建立時間｜更新時間｜功能
//   變更完成：……｜核准人員｜核可說明｜功能
//   變更退回：……｜退回原因｜功能
const 欄位們: Record<string, 欄位> = {
  申請序號: { 種類: '文字', 表格欄: '申請序號' },
  申請說明: { 種類: '文字', 表格欄: '申請說明' },
  退回說明: { 種類: '文字', 表格欄: '退回原因', 頁籤: ['變更退回'], 說明: '篩選欄叫「退回說明」，表格欄叫「退回原因」；只有變更退回有這欄' },
  申請人員: { 種類: '下拉', 表格欄: '申請人員' },
  核准人員: { 種類: '下拉', 表格欄: '核准人員', 頁籤: ['變更完成'], 說明: '核可後才有核准人員' },
  // 日期（11-26 實測）：篩選欄叫「申請時間」，送 created_at__gte／__lte，對到表格的「建立時間」
  申請時間: { 種類: '日期', 表格欄: '建立時間', 說明: '申請時間＝建立時間（created_at）' },
  // 表格沒有 IP 欄（IP 在變更單明細）：篩種子單自己的 IP，結果要含種子單號。參數 swap_target 是 11-26 畫面實測補的（pom/參數_API文件補.json）
  '查詢申請IP，請輸入完整IP': { 種類: '種子單', 參數: 'swap_target', 單號參數: 'SwapCode__icontains', 表格欄: '申請序號' },
};

if (要跑('資產負責人核可')) test.describe('資產負責人核可（畫面）', () => {
  for (const 頁籤 of 頁籤們) {
    for (const [名稱, f] of Object.entries(欄位們)) {
      if (f.表格欄 === null || (f.頁籤 && !f.頁籤.includes(頁籤))) continue;
      if (f.種類 === '日期') {
        const 表格欄 = f.表格欄;
        test(`${頁籤} × ${名稱}`, async ({ page }) => { await 日期檢查(page, cfg, { 頁籤, 欄位: 名稱, 表格欄 }); });
        continue;
      }
      if (f.種類 === '種子單') {
        const { 種類: _, ...rest } = f;
        test(`${頁籤} × ${名稱}`, async ({ page }, testInfo) => { await 種子單檢查(page, cfg, { 頁籤, 欄位: 名稱, ...rest }, String(testInfo.project.use.baseURL)); });
        continue;
      }
      const 表格欄 = f.表格欄;
      const 種類 = f.種類 as '文字' | '下拉';
      test(`${頁籤} × ${名稱}`, async ({ page }, testInfo) => {
        const seed = await 種子資料(cfg, 頁籤, cfg.textFields!['申請序號']!, String(testInfo.project.use.baseURL));
        expect(seed, `「${頁籤}」的種子不見了：跑 node scripts/seed/seed_asset.mjs 補種子`).toBeTruthy();
        const 參數 = (cfg.textFields?.[名稱] ?? cfg.selectFields?.[名稱])!;
        const 值 = 種子值(seed!, 參數);
        expect(值, `「${頁籤}」種子的「${名稱}」（${參數}）是空的：種子要補這欄`).not.toBe('');
        await 逐欄檢查(page, cfg, { 頁籤, 欄位: 名稱, 種類, 表格欄, 值 });
      });
    }
    test(`${頁籤} × 不存在的值`, async ({ page }) => {
      await 不存在檢查(page, cfg, { 頁籤, 欄位: '申請序號' });
    });
  }
  畫面沒有的欄位(欄位們);
});
