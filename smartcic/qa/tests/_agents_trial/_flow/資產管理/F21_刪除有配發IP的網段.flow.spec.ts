// 流程：刪除有已配發 IP 的網段｜代號：F21｜頁面：—
// F21 資產管理 › 網段管理：網段裡有已配發 IP，畫面刪除要被擋；回收後畫面再刪成功。API 版在 _api/資產管理/04_網段.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F21（使用者 11-03：要擋，網段裡的 IP 先回收完才能刪）。
// 前置（建網段、配發 1 顆）與回收用 API；刪除用畫面點。網段用 198.51.100.72/29（跟 F20 的 .64、04 的 .80 錯開）。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, mark } from '../../_api/資產管理/_lib';
import { 網段管理頁 } from '../../../../pom/pages/網段管理頁';

const NET = '198.51.100.72';
const IP = '198.51.100.75';
const IP_FILTER = `ip = '%198.51.100.7'`; // .72～.79（.70、.71 不屬於任何自建網段）

test('F21 網段有已配發 IP：畫面刪除被擋、網段和 IP 都還在；回收後畫面刪除成功', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const segs = async () => ((await api.get(`${AM}network-segment/?page=1&size=200`, PATH.網段管理)).json?.results ?? []).filter((s: any) => String(s.Network).startsWith('198.51.100.'));
  for (const s of await segs()) await api.call('DELETE', `${AM}network-segment/${s.id}/`, undefined, PATH.網段管理);

  try {
    const b = await api.post(`${AM}network-segment-build/run/`, { Network: NET, Description: mark('F21畫面'), Mask: '255.255.255.248', Gateway: '198.51.100.73', DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA', keep_ips: [] }, PATH.網段管理);
    expect(b.status, b.text).toBe(200);
    await expect.poll(async () => (await api.aggRows('network-ip-status', IP_FILTER)).length, { timeout: 120_000, intervals: [2000], message: '新網段的 8 顆 IP 沒產生' }).toBe(8);
    expect((await api.allocate([IP], ADMIN)).status).toBe(201);
    await api.waitAllotted(IP, true);

    const 頁 = new 網段管理頁(page);
    const 畫面刪除 = async () => {
      await 頁.開啟();
      await 頁.列操作(NET, '刪除');
      const del = page.waitForResponse((r) => /network-segment\/\d+\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'DELETE', { timeout: 60_000 });
      await 頁.按視窗按鈕('提醒｜刪除', '確認');
      return del;
    };

    // 1. 有已配發 IP 時畫面刪除 → 要擋
    const r1 = await 畫面刪除();
    expect(r1.status(), `網段裡有已配發 IP 卻刪得掉：${(await r1.text()).slice(0, 200)}`).toBeGreaterThanOrEqual(400);
    expect.soft(r1.status(), '被擋應回 4xx，不是 500').toBeLessThan(500);
    expect.soft((await segs()).some((s: any) => s.Network === NET), '被擋時網段應該還在').toBe(true);
    expect.soft((await api.ip(IP)).allotted, '被擋時 IP 應該仍已配發').toBe(true);
    await 頁.開啟();
    expect.soft((await 頁.讀取資料列()).some((r) => r.join(' ').includes(NET)), `被擋後網段管理列表應還有 ${NET}`).toBe(true);

    // 2. 回收後畫面再刪 → 成功、IP 消失
    expect((await api.easyRevoke([IP])).status).toBe(201);
    await api.waitAllotted(IP, false);
    const r2 = await 畫面刪除();
    expect(r2.status(), `回收完應該刪得掉：${(await r2.text()).slice(0, 200)}`).toBeLessThan(300);
    await expect.poll(async () => (await api.aggRows('network-ip-status', IP_FILTER)).length, { timeout: 60_000, message: '刪除網段後 IP 應消失' }).toBe(0);
  } finally {
    await api.easyRevoke([IP]).catch(() => {});
    for (const s of await segs().catch(() => [])) await api.call('DELETE', `${AM}network-segment/${s.id}/`, undefined, PATH.網段管理).catch(() => {});
  }
});
