// 流程：刪除被用到的機房、作業系統｜代號：F23｜頁面：作業系統管理、機房地點管理
// F23 資產管理 › 機房地點管理、作業系統管理：還有 IP 在用，畫面刪除要被擋（畫面版）。API 版在 _api/資產管理/17_刪除被用到的設定.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F23（使用者 11-03：還有 IP 在用就不能刪，或擋下並提示仍有 N 筆使用中）。
// 前置（建兩筆、配發 1 顆並帶到它們）與回收用 API；刪除用畫面點。〔實測 11-17〕API 刪除沒擋（204），失敗＝系統沒擋。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, mark } from '../../_api/資產管理/_lib';
import { 機房地點管理頁 } from '../../../../pom/pages/機房地點管理頁';
import { 作業系統管理頁 } from '../../../../pom/pages/作業系統管理頁';

const P_DC = '/assetsManager/DataCenter';
const P_OS = '/assetsManager/DeviceOs';

test('F23 機房、作業系統還有 IP 在用：畫面刪除被擋、兩筆都還在', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const m = mark('F23畫面');
  const [ip] = await api.freeIps(1);
  const dc = await api.post(`${AM}data-center/`, { code: m, name: m, location: 'QA', descript: m, DataCenter_model: '' }, P_DC);
  expect(dc.status, dc.text).toBe(201);
  const os = await api.post(`${AM}device-os/`, { name: m, vendor: 'QA', category: 'Windows', eolstatus: false, eoldate: null, eoldesc: '', descript: m }, P_OS);
  expect(os.status, os.text).toBe(201);
  const exists = async (res: string, id: number, path: string) => (await api.get(`${AM}${res}/${id}/`, path)).status === 200;
  try {
    const a = await api.post(`${AM}allocate/easy-allocate/`, { detail: [{ IP: true, IPAddress: ip, Hostname: `QA-HOST-F23-${ip.split('.')[3]}`, Location: m, OsType: m, AdminName: ADMIN, SecondAdminName: '', ApplyNotes: '管理者配發' }], custom_reason: m }, PATH.指派回收);
    expect(a.status, a.text).toBe(201);
    expect(JSON.stringify(await api.waitAllotted(ip)), `配發後明細沒有帶到 ${m}`).toContain(m);

    const 頁們 = [
      { 名: '機房', 頁: new 機房地點管理頁(page), res: 'data-center', id: dc.json.id, path: P_DC },
      { 名: '作業系統', 頁: new 作業系統管理頁(page), res: 'device-os', id: os.json.id, path: P_OS },
    ] as const;
    for (const c of 頁們) {
      await c.頁.開啟();
      await c.頁.關鍵字搜尋(m);
      await c.頁.列操作(m, '刪除');
      const del = page.waitForResponse((r) => new RegExp(`/${c.res}/\\d+/$`).test(new URL(r.url()).pathname) && r.request().method() === 'DELETE', { timeout: 60_000 });
      await c.頁.按視窗按鈕('提醒｜刪除', '確認');
      const r = await del;
      expect.soft(r.status(), `${c.名}還有 IP 在用，畫面卻刪得掉`).toBeGreaterThanOrEqual(400);
      expect.soft(r.status(), `被擋應回 4xx，不是 500`).toBeLessThan(500);
      expect.soft(await exists(c.res, c.id, c.path), `被擋時${c.名}應該還在`).toBe(true);
      await c.頁.開啟();
      await c.頁.關鍵字搜尋(m);
      expect.soft((await c.頁.讀取資料列()).some((row) => row.join(' ').includes(m)), `被擋後${c.名}列表應還有 ${m}`).toBe(true);
    }
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
    await api.call('DELETE', `${AM}data-center/${dc.json.id}/`, undefined, P_DC).catch(() => {});
    await api.call('DELETE', `${AM}device-os/${os.json.id}/`, undefined, P_OS).catch(() => {});
  }
});
