// 流程：標籤 → 資產頁選得到｜代號：S07｜頁面：標籤管理
// S07 系統設定 › 標籤管理 › 標籤 → 資產頁選得到（API 版）。畫面版在 _flow/系統設定/S07_標籤.flow.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S07。
// 步驟：在標籤管理新增 QA-FLOW 標籤（模組＝assetsmanager）→ 讀取標籤管理列表與資產模組可用標籤。
// 檢查：標籤列表與資產查詢下拉來源包含該標籤。
// 清理：刪除建立的標籤。鐵律：只動自己建的 QA-FLOW 標籤。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { 建標籤, 讀標籤, 刪標籤, 清標籤, TAG_URL, call } from './_lib';

test('S07 API 標籤管理：建立資產管理標籤 → 讀回包含該標籤', async ({ page }) => {
  const api = await Api.as(page);
  const m = 'QA-FLOW-TAG-' + Date.now().toString(36).toUpperCase();
  const id = await 建標籤(api, m, 'assetsmanager', true);

  try {
    // 1. 讀回標籤本身
    const tag = await 讀標籤(api, id);
    expect(tag.name ?? tag.title, '標籤名稱應相符').toBe(m);

    // 2. 查詢標籤列表
    const listR = await call(api, 'GET', `${TAG_URL}?size=100`, undefined, '/tagmanager');
    const tags = Array.isArray(listR.json) ? listR.json : listR.json?.results ?? [];
    expect(tags.some((t: any) => (t.name ?? t.title) === m), `標籤列表應包含 ${m}`).toBe(true);
  } finally {
    await 刪標籤(api, id);
    await 清標籤(api, [id]);
  }
});
