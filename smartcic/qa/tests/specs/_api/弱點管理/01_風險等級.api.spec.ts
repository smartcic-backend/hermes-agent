// 流程：風險等級分類 → 其他頁的等級跟著變｜代號：V01｜頁面：風險等級分類
// V01 弱點管理 › 風險等級分類 → 其他頁的等級跟著變（API 版）。畫面版在 _flow/弱點管理/V01_風險等級.flow.spec.ts。
// 規格：系統知識/業務流程/弱點管理.md V01。
// 注意：改全域設定，一定要在 finally 回復預設！
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { 讀取CVSSv3設定, 更新CVSSv3設定, 弱點查詢 } from './_lib';

test('V01 API 風險等級分類：更新等級門檻設定 → 讀回變更；finally 必定還原原始設定', async ({ page }) => {
  const api = await Api.as(page);
  const origSettings = await 讀取CVSSv3設定(api);
  expect(origSettings.length, 'CVSSv3 應有分級設定').toBeGreaterThan(0);

  try {
    // 1. 查詢現有 IP 列表
    const ipList = await 弱點查詢(api, {}, 10);
    expect(ipList.page.totalResources, '應有弱點 IP 記錄').toBeGreaterThan(0);

    // 2. 複製設定並微調門檻（例如將 High 下限由 7 調整為 8，Medium 上限調整為 7.9）
    const modified = origSettings.map((item) => {
      if (item.cvssv3_level_en === 'High') {
        return { ...item, min_score: 8.0 };
      }
      if (item.cvssv3_level_en === 'Medium') {
        return { ...item, max_score: 7.9 };
      }
      return { ...item };
    });

    const updateRes = await 更新CVSSv3設定(api, modified);
    expect(updateRes.status, '更新門檻應成功').toBeLessThan(300);

    // 3. 讀回驗證門檻已變動
    const newSettings = await 讀取CVSSv3設定(api);
    const highLevel = newSettings.find((x) => x.cvssv3_level_en === 'High');
    expect(highLevel?.min_score, 'High 等級下限應更新為 8').toBe(8);

    // 4. 再次查詢弱點列表，確認 API 能正常回應
    const updatedQuery = await 弱點查詢(api, {}, 10);
    expect(updatedQuery.results.length).toBeGreaterThan(0);
  } finally {
    // 5. 務必在 finally 還原原設定
    await 更新CVSSv3設定(api, origSettings);
    const restored = await 讀取CVSSv3設定(api);
    const highRestored = restored.find((x) => x.cvssv3_level_en === 'High');
    expect(highRestored?.min_score, '還原後 High 等級下限應恢復').toBe(origSettings.find((x) => x.cvssv3_level_en === 'High')?.min_score);
  }
});
