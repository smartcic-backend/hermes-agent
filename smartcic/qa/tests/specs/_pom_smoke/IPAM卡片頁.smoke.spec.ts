// IPAM 卡片式頁面冒煙測試（2026-10-14，手寫：gen_pom 不處理卡片版型）。
// 前提：已跑 node scripts/seed/seed_ipam.mjs（空環境的種子資料）。斷言用種子資料的「存在」與「搜尋結果都符合」，
// 不寫死總數（環境裡可能還有別人建的 Pool）。
// 只讀：開頁、切頁籤、切 IPv4／IPv6、搜尋；不按新增、編輯。
import { test, expect } from '@playwright/test';
import { IPAM固網TWNICPool頁, IPAM行網IPPool頁 } from '../../../pom/pages/IPAM卡片頁';

test.describe('IPAM固網管理 › TWNIC Pool 管理（卡片）冒煙測試', () => {
  test('固定網路 IPv4：種子 Pool 都在、狀態與使用率讀得到', async ({ page }) => {
    const p = new IPAM固網TWNICPool頁(page);
    await p.開啟();
    const cards = await p.讀取卡片();
    const nets = cards.map((c) => c.網段);
    for (const n of ['203.0.113.0/24', '192.0.2.0/25', '192.0.2.128/28', '192.0.2.192/28']) expect.soft(nets, `種子 Pool ${n} 應該在列表上（先跑 seed_ipam.mjs）`).toContain(n);
    expect(await p.讀取總筆數()).toBeGreaterThanOrEqual(cards.length);
    const byNet = Object.fromEntries(cards.map((c) => [c.網段, c]));
    expect.soft(byNet['192.0.2.192/28']?.啟用, '停用的種子 Pool 卡片應顯示停用').toBe(false);
    expect.soft(byNet['192.0.2.128/28']?.已配發, '配滿的種子 Pool 已配發應為 100%').toBe(100);
    expect.soft(byNet['203.0.113.0/24']?.已配發 ?? 0, '主要 Pool 有配發，已配發 > 0').toBeGreaterThan(0);
  });

  test('搜尋網段：結果都包含搜尋字、清除後恢復', async ({ page }) => {
    const p = new IPAM固網TWNICPool頁(page);
    await p.開啟();
    const before = await p.讀取總筆數();
    await p.搜尋('192.0.2');
    const nets = await p.讀取網段();
    expect(nets.length).toBeGreaterThan(0);
    for (const n of nets) expect.soft(n, '搜尋結果應包含「192.0.2」').toContain('192.0.2');
    await p.清除搜尋();
    expect(await p.讀取總筆數()).toBe(before);
  });

  test('IPv6：種子 IPv6 Pool 在', async ({ page }) => {
    const p = new IPAM固網TWNICPool頁(page);
    await p.開啟();
    await p.切換版本('IPv6');
    expect(await p.讀取網段()).toContain('2001:db8::/48');
  });

  test('行動網路頁籤：種子行動網路 Pool 在', async ({ page }) => {
    const p = new IPAM固網TWNICPool頁(page);
    await p.開啟();
    await p.切換分頁('行動網路');
    expect(await p.讀取網段()).toContain('198.51.100.0/24');
  });
});

test.describe('IPAM行動網路管理 › IP Pool管理 › Public Pool（卡片）冒煙測試', () => {
  test('來自固網配發（業務類型＝行動網路）與行動網路 TWNIC Pool 的池子都在', async ({ page }) => {
    const p = new IPAM行網IPPool頁(page);
    await p.開啟();
    const nets = await p.讀取網段();
    expect.soft(nets, '固網配發（業務類型＝行動網路）的 203.0.113.16/28').toContain('203.0.113.16/28');
    expect.soft(nets, '行動網路 TWNIC Pool 198.51.100.0/24').toContain('198.51.100.0/24');
  });

  test('搜尋網段：結果都包含搜尋字', async ({ page }) => {
    const p = new IPAM行網IPPool頁(page);
    await p.開啟();
    await p.搜尋('198.51');
    const nets = await p.讀取網段();
    expect(nets.length).toBeGreaterThan(0);
    for (const n of nets) expect.soft(n).toContain('198.51');
  });
});
