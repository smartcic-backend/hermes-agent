// 流程：IP資產明細變更：編輯｜代號：F14｜頁面：IP資產明細變更、IP資產指派/回收
// F14 資產管理 › IP資產明細變更：編輯（畫面版）。API 版在 _api/資產管理/05_共用.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F14。前置、清理用 API；編輯用畫面點，結果在 IP資產指派/回收 看。
import { test, expect } from '@playwright/test';
import { Api, ADMIN } from '../../_api/資產管理/_lib';
import { IP資產明細變更頁 } from '../../../../pom/pages/IP資產明細變更頁';
import { IP資產指派_回收頁 } from '../../../../pom/pages/IP資產指派_回收頁';

test('F14 IP資產明細變更：畫面編輯 Hostname → 儲存，IP資產指派/回收 看到新值', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  const host = 'QA-F14-' + Date.now().toString().slice(-6);
  try {
    const p = new IP資產明細變更頁(page);
    await p.開啟();
    await p.篩選文字('IP', ip);
    await p.列操作(ip, '編輯');
    await p.填視窗('更改 Network Ip Status', { Hostname: host });
    const saved = page.waitForResponse((r) => r.url().includes('apply-detail/') && r.request().method() !== 'GET', { timeout: 60_000 });
    await p.按視窗按鈕('更改 Network Ip Status', '儲存');
    const res = await saved;
    expect(res.status(), `儲存失敗：${(await res.text()).slice(0, 200)}`).toBeLessThan(300);

    expect.soft((await api.ip(ip)).hostname, 'IP 的 Hostname＝畫面改的新值').toBe(host);
    const q = new IP資產指派_回收頁(page);
    await q.開啟();
    await q.篩選文字('請輸入 IP', ip);
    const 列 = (await q.讀取資料列()).find((r) => r.some((c) => c.trim() === ip));
    expect.soft(列?.join(' ') ?? '', `IP資產指派/回收 ${ip} 那一列要顯示新 Hostname`).toContain(host);
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
  }
});
