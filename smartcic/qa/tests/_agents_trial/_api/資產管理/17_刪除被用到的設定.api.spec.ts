// 流程：刪除被用到的機房、作業系統｜代號：F23｜頁面：作業系統管理、機房地點管理
// F23 資產管理 › 機房地點管理、作業系統管理：還有 IP 在用就不能刪（API 版）。畫面版在 _flow/資產管理/F23_刪除被用到的機房作業系統.flow.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F23（使用者 11-03：還有 IP 在用就不能刪，或擋下並提示仍有 N 筆使用中）。
// 前置：建機房、作業系統（code＝name＝同一個 mark，明細存哪個都對得到）→ easy-allocate 1 顆，明細 Location／OsType 設成它們。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, mark, expectNot500 } from './_lib';

const P_DC = '/assetsManager/DataCenter';
const P_OS = '/assetsManager/DeviceOs';

test('F23 機房、作業系統還有 IP 在用：刪除要擋、兩筆都還在；回收後刪得掉', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await Api.as(page);
  const m = mark('F23');
  const [ip] = await api.freeIps(1);
  const dc = await api.post(`${AM}data-center/`, { code: m, name: m, location: 'QA', descript: m, DataCenter_model: '' }, P_DC);
  expect(dc.status, dc.text).toBe(201);
  const os = await api.post(`${AM}device-os/`, { name: m, vendor: 'QA', category: 'Windows', eolstatus: false, eoldate: null, eoldesc: '', descript: m }, P_OS);
  expect(os.status, os.text).toBe(201);
  const exists = async (res: string, id: number, path: string) => (await api.get(`${AM}${res}/${id}/`, path)).status === 200;
  try {
    const a = await api.post(`${AM}allocate/easy-allocate/`, { detail: [{ IP: true, IPAddress: ip, Hostname: `QA-HOST-F23-${ip.split('.')[3]}`, Location: m, OsType: m, AdminName: ADMIN, SecondAdminName: '', ApplyNotes: '管理者配發' }], custom_reason: m }, PATH.指派回收);
    expect(a.status, a.text).toBe(201);
    const row = await api.waitAllotted(ip);
    expect(JSON.stringify(row), `配發後明細沒有帶到機房／作業系統 ${m}`).toContain(m);

    for (const [res, id, path, 名] of [['data-center', dc.json.id, P_DC, '機房'], ['device-os', os.json.id, P_OS, '作業系統']] as const) {
      const d = await api.call('DELETE', `${AM}${res}/${id}/`, undefined, path);
      expect.soft(d.status, `${名}還有 IP 在用卻刪得掉：${d.text}`).toBeGreaterThanOrEqual(400);
      expectNot500(d, `刪除使用中的${名}`);
      expect.soft(await exists(res, id, path), `被擋時${名}應該還在`).toBe(true);
    }

    expect((await api.easyRevoke([ip])).status).toBe(201);
    await api.waitAllotted(ip, false);
    for (const [res, id, path, 名] of [['data-center', dc.json.id, P_DC, '機房'], ['device-os', os.json.id, P_OS, '作業系統']] as const) {
      if (!(await exists(res, id, path))) continue; // 上面沒擋住已經刪掉了
      const d = await api.call('DELETE', `${AM}${res}/${id}/`, undefined, path);
      expect(d.status, `回收後${名}應該刪得掉：${d.text}`).toBeLessThan(300);
    }
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
    await api.call('DELETE', `${AM}data-center/${dc.json.id}/`, undefined, P_DC).catch(() => {});
    await api.call('DELETE', `${AM}device-os/${os.json.id}/`, undefined, P_OS).catch(() => {});
  }
});
