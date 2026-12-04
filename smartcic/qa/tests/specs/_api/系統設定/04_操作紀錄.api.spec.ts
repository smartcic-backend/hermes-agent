// 流程：寫入動作 → 操作紀錄／稽核記錄｜代號：S04｜頁面：稽核記錄、操作紀錄
// S04 系統設定 › 寫入動作 → 操作紀錄／稽核記錄（API 版）。畫面版在 _flow/系統設定/S04_操作紀錄.flow.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S04。
// 步驟：建一個 QA-FLOW 角色後，查詢操作紀錄或稽核記錄，確認有對應操作紀錄。
// 檢查：查得到這次動作，異動物件＝剛建的那筆。
// 清理：刪除建立的角色。鐵律：不碰 admin 與既有資料。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { 建角色, 刪角色, 清角色, 查操作紀錄, call, ACTION_AUDIT_URL } from './_lib';

test('S04 API 寫入動作 → 操作紀錄：建立角色後操作紀錄可查到異動紀錄', async ({ page }) => {
  const api = await Api.as(page);
  const m = 'QA-FLOW-S04A' + Date.now().toString(36).toUpperCase();
  const id = await 建角色(api, m, false);

  try {
    // 查詢最近操作紀錄（輪詢直到查到或超時）
    await expect.poll(async () => {
      const records = await 查操作紀錄(api, { size: 50 });
      return records.some((r: any) =>
        JSON.stringify(r).includes(m) ||
        r.content?.includes(m) ||
        r.target?.includes(m) ||
        r.object?.includes(m)
      );
    }, {
      timeout: 30_000,
      message: `操作紀錄應包含異動物件 ${m}`,
    }).toBe(true);
  } finally {
    await 刪角色(api, id);
    await 清角色(api, [id]);
  }
});
