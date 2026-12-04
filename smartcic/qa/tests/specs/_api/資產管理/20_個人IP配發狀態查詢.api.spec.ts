// 流程：個人IP配發狀態查詢：詳細內容 → 單筆清除＋批量清除｜代號：F39｜頁面：個人IP配發狀態查詢
// F39 資產管理 › 個人IP配發狀態查詢：網段數字 → 詳細內容 → 單筆清除＋批次清除 → 數字跟著變（API 版）。畫面版在 _flow/資產管理/F39_個人IP配發狀態查詢.flow.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F39（使用者 11-20：選一個「已配發/已使用」有數字的點詳細內容，功能列可單筆清除、左側勾選可批量清除）。
// 文件中心：清除使用＝把 IP 變更為未使用；批次清除＝勾多筆一次清除、統一變更為未使用。
// API（11-20 probe）：網段數字 GET nt-ip-status-tree/user-tree/?network=<網段>（_detail.allotted_used／allotted_unused）；
//   詳細內容 GET /esmanageapi/assetsmanager/network-ip-status/?network=<網段>；清除 POST network-ip-status-update/clear-used/ {ips}。
// 限制：「已配發/已使用」只有掃描來的真資料，清了補不回來（F18 同一限制）。使用者 11-05／11-20：真資料夠用，這支一輪用 3 筆。
import { test, expect } from '../../../fixtures';
import { Api, AM } from './_lib';

const P = '/dcnquery/personalIp';
const 數字 = async (api: Api, net: string) => {
  const r = await api.get(`${AM}nt-ip-status-tree/user-tree/?network=${net}&page=1&size=30`, P);
  expect(r.status, r.text).toBe(200);
  return (r.json.results as any[]).find((x) => x.title === net)._detail as { allotted_used: number; allotted_unused: number };
};
const 詳細 = async (api: Api, net: string) => {
  const r = await api.get(`/esmanageapi/assetsmanager/network-ip-status/?network=${net}`, P);
  expect(r.status, r.text).toBe(200);
  return r.json as any[];
};

test('F39 個人IP配發狀態查詢：已配發/已使用的數字＝詳細內容筆數；單筆清除 1、批次清除 2 → 數字 -3、IP 變未使用', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await Api.as(page);
  // 找一個「已配發/已使用」至少 3 顆、而且沒被鎖的網段
  const rows = (await api.aggRows('network-ip-status', `used = 'True' and allotted = 'True'`)).filter((r) => !r.locked);
  const byNet = new Map<string, string[]>();
  for (const r of rows) byNet.set(r.network, [...(byNet.get(r.network) ?? []), r.ip]);
  const net = [...byNet.keys()].find((n) => byNet.get(n)!.length >= 3);
  test.skip(!net, '沒有「已配發/已使用」至少 3 顆的網段（真資料用完了）');
  const [a, b, c] = byNet.get(net!)!;
  test.info().annotations.push({ type: '清掉的真資料', description: `${net}：${a}（單筆）、${b}、${c}（批次）` });

  // 1. 網段數字＝詳細內容裡已配發又已使用的筆數
  const before = await 數字(api, net!);
  const used = (await 詳細(api, net!)).filter((x) => x.allotted && x.used);
  expect(used.length, '「已配發/已使用」數字跟詳細內容筆數不一致').toBe(before.allotted_used);

  // 2. 單筆清除
  const r1 = await api.post(`${AM}network-ip-status-update/clear-used/`, { ips: [a] }, P);
  expect(r1.status, r1.text).toBeLessThan(300);
  // 3. 批次清除
  const r2 = await api.post(`${AM}network-ip-status-update/clear-used/`, { ips: [b, c] }, P);
  expect(r2.status, r2.text).toBeLessThan(300);

  for (const ip of [a, b, c]) await expect.poll(async () => (await api.ip(ip)).used, { timeout: 30_000, message: `${ip} 清除後要變未使用` }).toBe(false);
  for (const ip of [a, b, c]) expect((await api.ip(ip)).allotted, `${ip} 清除使用不該動到配發`).toBe(true);
  const after = await 數字(api, net!);
  expect(after.allotted_used, '已配發/已使用 要少 3').toBe(before.allotted_used - 3);
  expect(after.allotted_unused, '已配發/未使用 要多 3').toBe(before.allotted_unused + 3);
});
