// 流程：弱點描述 → 弱點查詢顯示｜代號：V02｜頁面：弱點描述管理
// V02 弱點管理 › 弱點描述 → 弱點查詢顯示（API 版）。畫面版在 _flow/弱點管理/V02_弱點描述.flow.spec.ts。
// 規格：系統知識/業務流程/弱點管理.md V02。
// 步驟：挑選種子弱點描述（如 qa-seed-vuln-001）→ 編輯中文弱點名稱 `QA-FLOW-...` → 讀回驗證 → finally 改回原名。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { 查詢弱點描述, 更新弱點描述 } from './_lib';

test('V02 API 弱點描述：編輯中文名稱 → 讀回確認更新；finally 還原', async ({ page }) => {
  const api = await Api.as(page);
  const descs = await 查詢弱點描述(api, 'qa-seed-vuln-001');
  expect(descs.length, '應找到種子弱點 qa-seed-vuln-001').toBeGreaterThan(0);

  const target = descs[0];
  const origTitleTw = target.vulnerability_title_tw ?? '';
  const newTitleTw = `QA-FLOW-弱點標題-${Date.now().toString(36).toUpperCase()}`;

  try {
    // 1. PATCH 更新中文弱點名稱
    const updated = await 更新弱點描述(api, target.id, {
      vulnerability_title_tw: newTitleTw,
    });
    expect(updated.vulnerability_title_tw, '回傳內容應包含新中文標題').toBe(newTitleTw);

    // 2. GET 重新查詢確認持久化
    const rechecked = await 查詢弱點描述(api, 'qa-seed-vuln-001');
    expect(rechecked[0].vulnerability_title_tw, '再次讀回應為新中文名稱').toBe(newTitleTw);
  } finally {
    // 3. 還原原本中文弱點名稱
    await 更新弱點描述(api, target.id, {
      vulnerability_title_tw: origTitleTw,
    });
    const restored = await 查詢弱點描述(api, 'qa-seed-vuln-001');
    expect(restored[0].vulnerability_title_tw, '還原後應為原中文名稱').toBe(origTitleTw);
  }
});
