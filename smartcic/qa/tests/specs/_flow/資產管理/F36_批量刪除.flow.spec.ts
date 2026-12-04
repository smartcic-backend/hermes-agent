// 流程：列表頁批量刪除（勾選 → 刪除已選）｜代號：F36｜頁面：作業系統管理、報表排程管理、網段管理、機房地點管理、Nmap Scan 排程、Scan 參數、SNMP Scan 排程
// F36 資產管理 › 列表頁批量刪除（畫面版）。API 版在 _api/資產管理/15_批量刪除.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F36。預期結果來源：操作說明「可勾選多筆資料後，一次對勾選的項目進行『刪除已選』操作」。
// 〔實測 11-13 probe〕勾了才出現「刪除已選」；提醒「確認刪除？」→ 確認；前端每筆各送 DELETE <資源>/<id>/。
// 每頁自己建 3 筆（名稱帶同一個 mark），勾 2 筆刪，第 3 筆當對照組（不能被一起刪掉）。
// 網段用文件專用網段 198.51.100.0/24 底下 3 個 /28（04_網段 用整段 /24、開跑前會清掉 198.51.100.*；同模組有鎖、不會同時跑）。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH } from '../../_api/資產管理/_lib';
import { 勾選後批量刪除 } from '../../../../pom/lib/批量刪除';

type Case = {
  頁: string;
  url: string;
  資源: string;
  path: string;
  /** 建一筆，回 id；顯示在列上、能被關鍵字篩到的文字＝text */
  建: (api: Api, m: string, i: number) => Promise<{ id: number; text: string }>;
};

const ok = (r: { status: number; json: any }, what: string) => { expect(r.status, `${what}：${JSON.stringify(r.json).slice(0, 200)}`).toBeLessThan(300); return r.json; };

const CASES: Case[] = [
  {
    頁: '機房地點管理', url: '/assetsmanager/#/assetsManager/DataCenter', 資源: 'data-center', path: '/assetsManager/DataCenter',
    建: async (api, m, i) => {
      const code = `${m}${'ABC'[i]}`;
      const j = ok(await api.post(`${AM}data-center/`, { code, name: code, location: m, descript: m, DataCenter_model: '' }, '/assetsManager/DataCenter'), '建機房');
      return { id: j.id, text: code };
    },
  },
  {
    頁: '作業系統管理', url: '/assetsmanager/#/assetsManager/DeviceOs', 資源: 'device-os', path: '/assetsManager/DeviceOs',
    建: async (api, m, i) => {
      const name = `${m}${'ABC'[i]}`;
      const j = ok(await api.post(`${AM}device-os/`, { name, vendor: m, category: 'Linux', descript: m, eolstatus: false, eoldesc: '' }, '/assetsManager/DeviceOs'), '建作業系統');
      return { id: j.id, text: name };
    },
  },
  {
    頁: '網段管理', url: '/assetsmanager/#/twmadmin/network', 資源: 'network-segment', path: PATH.網段管理,
    建: async (api, m, i) => {
      const net = `198.51.100.${i * 16}`;
      ok(await api.post(`${AM}network-segment-build/run/`, { Network: net, Description: m, Mask: '255.255.255.240', Gateway: `198.51.100.${i * 16 + 1}`, DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA', keep_ips: [] }, PATH.網段管理), '建網段');
      // 建網段是背景工作，等它出現
      let seg: any;
      await expect.poll(async () => {
        seg = ((await api.get(`${AM}network-segment/?page=1&size=50&search=${net}`, PATH.網段管理)).json?.results ?? []).find((s: any) => s.Network === net);
        return !!seg;
      }, { timeout: 60_000, message: `網段 ${net} 沒建出來` }).toBe(true);
      return { id: seg.id, text: net };
    },
  },
];

for (const c of CASES) {
  test(`F36 ${c.頁}：勾 2 筆 → 刪除已選 → 這 2 筆刪掉、沒勾的還在`, async ({ page }) => {
    test.setTimeout(240_000);
    const api = await Api.as(page);
    const m = 'QAF36' + Date.now().toString(36).toUpperCase();
    const made: { id: number; text: string }[] = [];
    const exists = async (id: number) => (await api.get(`${AM}${c.資源}/${id}/`, c.path)).status === 200;
    try {
      for (let i = 0; i < 3; i++) made.push(await c.建(api, m, i));
      // 網段的 Description 才帶 mark，用網段前綴篩
      const 標記 = c.資源 === 'network-segment' ? '198.51.100.' : m;
      const r = await 勾選後批量刪除(page, { url: c.url, 標記, 勾: made.slice(0, 2).map((x) => x.text) });
      expect(r.確認文字, '要先跳確認').toContain('確認刪除');
      expect(r.訊息, '刪除後要有成功訊息').toContain('成功');
      await expect.poll(async () => Promise.all(made.map((x) => exists(x.id))), { timeout: 30_000, message: '勾的 2 筆要刪掉、沒勾的第 3 筆要留著' })
        .toEqual([false, false, true]);
      // 畫面上也只剩沒勾的那筆
      await expect(r.rows.filter({ hasText: made[2].text })).toHaveCount(1);
      for (const x of made.slice(0, 2)) await expect(r.rows.filter({ hasText: x.text }), `${x.text} 還在列表`).toHaveCount(0);
    } finally {
      for (const x of made) if (await exists(x.id)) await api.call('DELETE', `${AM}${c.資源}/${x.id}/`, undefined, c.path);
    }
  });
}
