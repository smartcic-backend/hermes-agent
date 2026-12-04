// IPAM 儀表板冒煙測試（2026-10-14，手寫）。前提：已跑 node scripts/seed/seed_ipam.mjs。
// 只檢查「打得開、區塊讀得到、種子 Pool 出現在 Top 表格」；不驗數字（/24 單位問題待開發確認）。
import { test, expect } from '@playwright/test';
import { IPAM固網儀表板, IPAM行網儀表板 } from '../../../pom/pages/IPAM儀表板頁';

test('IPAM固網管理 › 儀表板：區塊讀得到、種子 Pool 在 Top 表格', async ({ page }) => {
  const d = IPAM固網儀表板(page);
  await d.開啟();
  expect(await d.全文()).toMatch(/計算單位/);
  expect(await d.讀取總資源()).not.toBeNull();
  const s = await d.讀取配發狀態();
  for (const k of ['配發', '規劃', '剩餘'] as const) expect.soft(Number.isFinite(s[k]), `配發狀態「${k}」讀得到數字`).toBe(true);
  const pools = (await d.讀取Top表格()).map((r) => r[0]);
  expect.soft(pools, '種子 Pool 203.0.113.0/24 應出現在 Top 表格').toContain('203.0.113.0/24');
});

test('IPAM行動網路管理 › 儀表板：區塊讀得到、行網 Pool 在 Top 表格', async ({ page }) => {
  const d = IPAM行網儀表板(page);
  await d.開啟();
  expect(await d.全文()).toMatch(/計算單位/);
  expect(await d.讀取總資源()).not.toBeNull();
  const pools = (await d.讀取Top表格()).map((r) => r[0]);
  expect.soft(pools.some((p) => /^(203\.0\.113\.16|198\.51\.100\.0)\//.test(p)), `行網 Pool 應出現在 Top 表格（讀到：${pools.join('、')}）`).toBe(true);
});
