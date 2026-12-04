// 流程：列表頁批量刪除（勾選 → 刪除已選）｜代號：F36｜頁面：作業系統管理、報表排程管理、網段管理、機房地點管理、Nmap Scan 排程、Scan 參數、SNMP Scan 排程
// F36 資產管理 › 列表頁批量刪除（API 版）。畫面版在 _flow/資產管理/F36_批量刪除.flow.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F36。〔實測 11-13〕畫面的「刪除已選」是前端對每筆各送 DELETE <資源>/<id>/，沒有批次 API，
// 所以 API 版照前端：建 3 筆、連刪 2 筆，讀回確認勾的 404、沒勾的還在、列表搜得到的只剩 1 筆。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH } from './_lib';

// 網段：建網段是背景工作（network-segment-build/run/），另寫一支；用 198.51.100.0/24 底下 3 個 /28（同畫面版）
test('F36 API 網段管理：連刪勾的 2 個網段 → 讀回 404，沒勾的還在', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await Api.as(page);
  const m = 'QAF36A' + Date.now().toString(36).toUpperCase();
  const nets = [0, 16, 32].map((n) => `198.51.100.${n}`);
  const find = async (net: string) => ((await api.get(`${AM}network-segment/?page=1&size=50&search=${net}`, PATH.網段管理)).json?.results ?? []).find((s: any) => s.Network === net);
  const ids: number[] = [];
  const status = async (id: number) => (await api.get(`${AM}network-segment/${id}/`, PATH.網段管理)).status;
  try {
    for (const [i, net] of nets.entries()) {
      const r = await api.post(`${AM}network-segment-build/run/`, { Network: net, Description: m, Mask: '255.255.255.240', Gateway: `198.51.100.${i * 16 + 1}`, DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA', keep_ips: [] }, PATH.網段管理);
      expect(r.status, `建網段 ${net}`).toBeLessThan(300);
      let seg: any;
      await expect.poll(async () => !!(seg = await find(net)), { timeout: 60_000, message: `網段 ${net} 沒建出來` }).toBe(true);
      ids.push(seg.id);
    }
    for (const id of ids.slice(0, 2)) expect((await api.call('DELETE', `${AM}network-segment/${id}/`, undefined, PATH.網段管理)).status, `刪網段 ${id}`).toBeLessThan(300);
    expect(await Promise.all(ids.map(status)), '勾的 2 個 404、沒勾的 200').toEqual([404, 404, 200]);
    expect(await Promise.all(nets.map(async (n) => !!(await find(n)))), '列表只剩沒勾的網段').toEqual([false, false, true]);
  } finally {
    for (const id of ids) if ((await status(id)) === 200) await api.call('DELETE', `${AM}network-segment/${id}/`, undefined, PATH.網段管理);
  }
});

const CASES = [
  { 頁: '機房地點管理', 資源: 'data-center', path: '/assetsManager/DataCenter', body: (n: string) => ({ code: n, name: n, location: 'QA', descript: 'QA', DataCenter_model: '' }) },
  { 頁: '作業系統管理', 資源: 'device-os', path: '/assetsManager/DeviceOs', body: (n: string) => ({ name: n, vendor: 'QA', category: 'Linux', descript: 'QA', eolstatus: false, eoldesc: '' }) },
];

for (const c of CASES) {
  test(`F36 API ${c.頁}：連刪勾的 2 筆 → 讀回 404，沒勾的還在`, async ({ page }) => {
    const api = await Api.as(page);
    const m = 'QAF36A' + Date.now().toString(36).toUpperCase();
    const ids: number[] = [];
    const status = async (id: number) => (await api.get(`${AM}${c.資源}/${id}/`, c.path)).status;
    try {
      for (const x of 'ABC') {
        const r = await api.post(`${AM}${c.資源}/`, c.body(m + x), c.path);
        expect(r.status, `建 ${m + x}`).toBe(201);
        ids.push(r.json.id);
      }
      for (const id of ids.slice(0, 2)) expect((await api.call('DELETE', `${AM}${c.資源}/${id}/`, undefined, c.path)).status, `刪 ${id}`).toBeLessThan(300);
      expect(await Promise.all(ids.map(status)), '勾的 2 筆 404、沒勾的 200').toEqual([404, 404, 200]);
      const list = (await api.get(`${AM}${c.資源}/?page=1&size=50&search=${m}`, c.path)).json;
      expect((list?.results ?? list ?? []).map((x: any) => x.id), '列表搜 mark 只剩沒勾的那筆').toEqual([ids[2]]);
    } finally {
      for (const id of ids) if ((await status(id)) === 200) await api.call('DELETE', `${AM}${c.資源}/${id}/`, undefined, c.path);
    }
  });
}
