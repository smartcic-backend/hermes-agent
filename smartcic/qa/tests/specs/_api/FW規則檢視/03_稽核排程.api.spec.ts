// 流程：稽核啟動：新增排程 → 稽核事件｜代號：W03｜頁面：防火牆稽核啟動
// W03 FW規則檢視 › 稽核啟動：新增排程 → 稽核事件（API 版）。畫面版在 _flow/FW規則檢視/W03_稽核排程.flow.spec.ts。
// 規格：系統知識/業務流程/FW規則檢視.md W03。
// 預期結果來源：操作說明「列表出現、狀態＝啟用中；任一必填空白存不了；排程通知關閉」。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { fwcall, SCHED, EVENT, PATH, markFW, 建稽核排程, 讀稽核排程, 刪稽核排程 } from './_lib';

test('W03 API 稽核啟動：新增排程成功、必填空白被擋、讀回驗證後清理', async ({ page }) => {
  const api = await Api.as(page);
  const title = markFW('W03A');

  // 1. 取得現有稽核事件 ID
  const eventRes = await fwcall(api, 'GET', `${EVENT}?sync_status=true`, undefined, PATH.防火牆稽核啟動);
  const events = eventRes.json?.results ?? eventRes.json ?? [];
  // 只用還沒排程的事件：已排程的是真的在盤點，不能再掛一個（畫面也不給選）
  const 排程 = await fwcall(api, 'GET', `${SCHED}?page=1&size=200`, undefined, PATH.防火牆稽核啟動);
  const 已排 = new Set((排程.json?.results ?? 排程.json ?? []).map((x: any) => x.fw_audit_eventid));
  const eventId = events.find((e: any) => !已排.has(e.id))?.id;
  test.skip(!eventId, '沒有還沒排程的稽核事件可以用（現有的都已排程），要先同步新的稽核事件');

  // 2. 測試必填空白儲存失敗
  const emptyRes = await fwcall(api, 'POST', SCHED, {
    title: '', // 空白標題
    fw_audit_event_id: null,
  }, PATH.防火牆稽核啟動);
  expect(emptyRes.status, '必填欄位空白應回傳失敗 (>=400)').toBeGreaterThanOrEqual(400);

  // 3. 正常建立排程（排程通知關閉）
  const id = await 建稽核排程(api, title, eventId);
  try {
    const detail = await 讀稽核排程(api, id);
    expect(detail.title).toBe(title);
    expect(detail.status, '排程狀態應為 active').toBe('active');
    expect(detail.task_email_enabled, '排程通知必須關閉').toBe(false);
  } finally {
    await 刪稽核排程(api, id);
    const afterDel = await fwcall(api, 'GET', `${SCHED}${id}/`, undefined, PATH.防火牆稽核啟動);
    expect(afterDel.status, '刪除後應回 404').toBe(404);
  }
});
