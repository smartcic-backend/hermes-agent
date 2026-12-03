// 流程：RAS Token 同步排程：暫停 ↔ 啟動｜代號：R01｜頁面：RASToken同步排程
// R01 RAS連線查閱 › RAS Token 同步排程：暫停 ↔ 啟動（API 版）。畫面版在 _flow/RAS連線查閱/R01_排程暫停啟動.flow.spec.ts。
// 規格：系統知識/業務流程/RAS連線查閱.md R01。
// 步驟：暫停 → 啟動（PATCH /fwauditapi/celery/syncidmvpntoken-scheduler/<id>/）。
// 檢查：狀態跟著變（active ↔ disabled）。
// 清理：finally 刪除排程。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { RAS_CASES, ownerId, 建, 讀, 改, 刪 } from './_lib';

const c = RAS_CASES[2]; // RASToken同步排程

test('R01 API RAS Token 同步排程：啟動 → 讀回 active；暫停 → 讀回 disabled', async ({ page }) => {
  const api = await Api.as(page);
  const m = 'QA-FLOW-R01A' + Date.now().toString(36).toUpperCase();
  const owner = await ownerId(api);
  const id = await 建(api, c, m, owner);

  try {
    // 預設建出來是 disabled，先啟動
    const r1 = await 改(api, c, id, { status: 'active' });
    expect(r1.status, `啟動：${r1.text.slice(0, 200)}`).toBe(200);
    const s1 = await 讀(api, c, id);
    expect(s1.status, '啟動後讀回狀態').toBe('active');

    // 暫停
    const r2 = await 改(api, c, id, { status: 'disabled' });
    expect(r2.status, `暫停：${r2.text.slice(0, 200)}`).toBe(200);
    const s2 = await 讀(api, c, id);
    expect(s2.status, '暫停後讀回狀態').toBe('disabled');
  } finally {
    await 刪(api, c, id);
  }
});
