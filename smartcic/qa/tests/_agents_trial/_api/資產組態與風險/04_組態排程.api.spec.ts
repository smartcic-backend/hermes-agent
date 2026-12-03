// 流程：組態排程：暫停 ↔ 啟動、複製｜代號：G04｜頁面：資產組態排程管理
// G04 資產組態與風險 › 組態排程：暫停 ↔ 啟動、複製（API 版）。畫面版在 _flow/資產組態與風險/G04_組態排程.flow.spec.ts。
// 規格：系統知識/業務流程/資產組態與風險.md G04。
// 前置：建 QA-FLOW 排程（啟動狀態）；測試暫停 ↔ 啟動，以及複製排程。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { 建排程, 讀排程, 清排程, markG, gcb, SCHED, PAGE } from './_lib';

test('G04 API 組態排程：暫停 → 讀回 disabled；啟動 → 讀回 active；複製出新排程', async ({ page }) => {
  const api = await Api.as(page);
  const prefix = markG('G04A');
  const title1 = `${prefix}-原排程`;
  const id1 = await 建排程(api, title1, 'active');

  const title2 = `${prefix}-複製排程`;
  let id2: number | undefined;

  try {
    // 1. 初始確認為 active
    const s1 = await 讀排程(api, id1);
    expect(s1.status, '初始為 active').toBe('active');

    // 2. 暫停排程
    const pauseRes = await gcb(api, 'PATCH', `${SCHED}${id1}/`, { status: 'disabled' }, PAGE.排程);
    expect(pauseRes.status, `暫停排程：${pauseRes.text.slice(0, 200)}`).toBe(200);
    const s1Paused = await 讀排程(api, id1);
    expect(s1Paused.status, '暫停後 status 為 disabled').toBe('disabled');

    // 3. 啟動排程
    const activeRes = await gcb(api, 'PATCH', `${SCHED}${id1}/`, { status: 'active' }, PAGE.排程);
    expect(activeRes.status, `啟動排程：${activeRes.text.slice(0, 200)}`).toBe(200);
    const s1Active = await 讀排程(api, id1);
    expect(s1Active.status, '啟動後 status 為 active').toBe('active');

    // 4. 複製排程（依原排程參數建立新標題排程）
    const copyRes = await gcb(api, 'POST', SCHED, {
      task_type: s1Active.task_type || 'gcb_compare',
      title: title2,
      description: title2,
      status: 'disabled',
      schedule_type: s1Active.schedule_type || 'crontab',
      crontab_display: s1Active.crontab_display || '0 3 * * *',
      task_email_enabled: false,
      task_email_to: [],
    }, PAGE.排程);
    expect(copyRes.status, `複製排程：${copyRes.text.slice(0, 200)}`).toBe(201);
    id2 = copyRes.json.id;

    // 5. 驗證新排程已存在，原排程不受影響
    const s2 = await 讀排程(api, id2!);
    expect(s2.title, '新排程標題符合').toBe(title2);
    const s1Check = await 讀排程(api, id1);
    expect(s1Check.title, '原排程依然存在且未改變').toBe(title1);
  } finally {
    await 清排程(api, prefix);
  }
});
