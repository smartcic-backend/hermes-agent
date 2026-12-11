// 流程：Rapid7 同步排程：暫停 ↔ 啟動｜代號：V06｜頁面：Rapid7同步排程
// V06 弱點管理 › Rapid7同步排程：暫停 ↔ 啟動（API 版）。畫面版在 _flow/弱點管理/V06_Rapid7排程暫停啟動.flow.spec.ts。
// 規格：系統知識/業務流程/弱點管理.md V06。預期來源：業務規則〔操作說明〕「暫停」後不自動同步，「啟動」恢復。只驗狀態（.89 連不到 Rapid7）。
// 〔實測 11-20 probe〕前端暫停＝PATCH rapid7-base/<id>/ {"status":"disabled"}，啟動＝{"status":"active"}；沒有確認視窗。
// 資料：自己建一筆無害排程（文件專用 IP、不寄信、每年 1/1 才跑），finally 刪掉。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { R7, VP, vcall, 建排程, 排程, 清排程 } from './_lib';
import { 依據 } from '../../../basis';

依據('操作說明 弱點管理：「暫停」後不自動同步，「啟動」恢復');

test('V06 API Rapid7 排程：暫停 → 讀回 disabled；啟動 → 讀回 active', async ({ page }) => {
  const api = await Api.as(page);
  const id = await 建排程(api, 'QA-FLOW-V06A' + Date.now().toString(36).toUpperCase());
  try {
    expect((await 排程(api, id)).status).toBe('active');

    const p = await vcall(api, 'PATCH', `${R7}${id}/`, { status: 'disabled' }, VP.Rapid7同步排程);
    expect(p.status, `暫停：${p.text.slice(0, 200)}`).toBe(200);
    const off = await 排程(api, id);
    expect(off.status, '暫停後讀回').toBe('disabled');

    const s = await vcall(api, 'PATCH', `${R7}${id}/`, { status: 'active' }, VP.Rapid7同步排程);
    expect(s.status, `啟動：${s.text.slice(0, 200)}`).toBe(200);
    const on = await 排程(api, id);
    expect(on.status, '啟動後讀回').toBe('active');
  } finally {
    await 清排程(api, [id]);
  }
});
