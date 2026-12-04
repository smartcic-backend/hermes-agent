// 流程：管理者直接變更負責人｜代號：F19｜頁面：IP資產指派/回收
// F19 資產管理 › IP資產指派/回收 › 列上「變更」：管理者直接變更負責人（畫面版）。API 版在 _api/資產管理/03_變更.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F19：一級維運立刻換人，不用核可。
import { test, expect } from '@playwright/test';
import { Api, ADMIN, OTHER, mark } from '../../_api/資產管理/_lib';
import { IP資產指派_回收頁 } from '../../../../pom/pages/IP資產指派_回收頁';

test('F19 管理者直接變更負責人：畫面變更 → 一級維運立刻換人，不用核可', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  try {
    const p = new IP資產指派_回收頁(page);
    await p.開啟();
    await p.篩選文字('請輸入 IP', ip);
    await p.列操作(ip, '變更負責人');
    await p.填視窗('（無標題）｜變更', { 一級維運: OTHER, 變更原因: mark('F19畫面') });
    const sent = page.waitForResponse((r) => r.url().includes('admin-swap/easy-admin-swap/') && r.request().method() === 'POST', { timeout: 60_000 });
    await p.按視窗按鈕('（無標題）｜變更', '送出');
    const res = await sent;
    expect(res.status(), `送出失敗：${(await res.text()).slice(0, 200)}`).toBeLessThan(300);

    expect.soft((await api.ip(ip)).firstipuserlink__username__username, '一級維運應立刻換成新的人').toBe(OTHER);
    await p.開啟();
    await p.篩選文字('請輸入 IP', ip);
    const 列 = (await p.讀取資料列()).find((r) => r.some((c) => c.trim() === ip));
    expect.soft(列?.join(' ') ?? '', `畫面上 ${ip} 那一列的一級維運應是 ${OTHER}`).toContain(OTHER);
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
  }
});
