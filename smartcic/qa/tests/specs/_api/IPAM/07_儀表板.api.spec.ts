// 流程：配發後儀表板數字變｜代號：P23｜頁面：IPAM固網儀表板、IPAM行網儀表板｜模組：IPAM固網管理、IPAM行動網路管理
// IPAM固網管理 › 儀表板、IPAM行動網路管理 › 儀表板：P23 配發後儀表板數字變（API 版）。畫面版 _flow/IPAM/P23_儀表板.flow.spec.ts。
// 規格：系統知識/業務流程/IPAM.md P23；業務規則/IPAM.md 問題 #1（計算單位 IPv4＝/24，小於 /24 不動，使用者 10-14 確認）、
//   「儀表板 Top 6 預設不列已 100% 配滿的 Pool（show_all=false）」。
// 請求照前端（11-24 probe）：固網 GET ipam/fixed-network-dashboard/?ip_version=ipv4&unit_cidr=24、…/details/?…&top=6；
//   行網 GET ipam_mobile/dashboard/…（同參數）。
// 資料：自己建 /23 Pool（固網 198.18.16.0/23、行網 198.18.24.0/23，避開其他測試），配一個 /24 → 50%、再配一個 → 100%。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判（見 業務規則/IPAM.md）。
import { test, expect } from '@playwright/test';
import { Ipam, IP, rows } from './_lib';
import { 依據 } from '../../../basis';

依據('使用者 2026-10-14 回答：IPAM 計算單位 IPv4＝/24，小於 /24 不動');

/** 清固網：釋回過的配發還會讓 Pool 刪不掉（409 public_ip_pool_in_use，11-24 實測），要先 DELETE 這段的配發（含已釋回）再刪 Pool */
async function 清固網(api: Ipam) {
  const 全 = rows((await api.get(`${IP}public-ip-customer-allocations/?show_all_levels=true&ip_version=ipv4&page=1&size=500`)).json);
  for (const a of 全.filter((x) => /^198\.18\.1[67]\./.test(x.network_address ?? ''))) await api.call('DELETE', `${IP}public-ip-customer-allocations/${a.id}/`);
  const p = await api.pool('198.18.16.0', 23);
  if (p) expect((await api.call('DELETE', `${IP}public-ip-pools/${p.id}/`)).status, '清理：刪固網 Pool').toBe(204);
}


test.beforeEach(() => { test.setTimeout(400000); });
const 備註 = 'QA-FLOW-P23';

test('P23 固網：/23 Pool 配一個 /24 → 儀表板配發數＋1、使用率上升、Top 6 列出這個 Pool；配滿後不列在 Top 6', async ({ page }) => {
  const api = await Ipam.as(page);
  const D = `${IP}fixed-network-dashboard/`;
  const 總覽 = async () => (await api.get(`${D}?ip_version=ipv4&unit_cidr=24`)).json;
  const top6 = async () => (await api.get(`${D}details/?ip_version=ipv4&unit_cidr=24&top=6`)).json?.top_pools_by_utilization ?? [];
  // 上次殘留
  await 清固網(api);

  const 前 = await 總覽();
  const r = await api.newPool('198.18.16.0', 23, 備註);
  expect(r.status, r.text).toBe(201);
  const pool = await api.pool('198.18.16.0', 23);
  try {
    const 建後 = await 總覽();
    expect(建後.summary.total_segments, '建 /23 Pool 後總資源應多 2 個 /24').toBe(前.summary.total_segments + 2);

    const a1 = await api.allocate(pool.id, '198.18.16.0/24', `${備註}-1`);
    expect(a1.res.status, a1.res.text).toBe(201);
    const 配一 = await 總覽();
    expect(配一.allocation_status.allocated_segments, '配一個 /24 後配發數應＋1').toBe(建後.allocation_status.allocated_segments + 1);
    expect(配一.allocation_status.allocated_ratio, '使用率（配發占比）應上升').toBeGreaterThan(建後.allocation_status.allocated_ratio);
    const 列 = (await top6()).find((x: any) => x.pool_label === '198.18.16.0/23');
    expect(列, 'Top 6 應列出這個 50% 的 Pool').toBeTruthy();
    expect(列.allocated_segments).toBe(1);
    expect(列.utilization_ratio).toBeCloseTo(0.5, 2);

    const a2 = await api.allocate(pool.id, '198.18.17.0/24', `${備註}-2`);
    expect(a2.res.status, a2.res.text).toBe(201);
    expect((await top6()).map((x: any) => x.pool_label), '配滿 100% 的 Pool 不列在 Top 6（設計如此）').not.toContain('198.18.16.0/23');
  } finally {
    await 清固網(api);
  }
  expect((await 總覽()).summary.total_segments, '清掉後總資源回原值').toBe(前.summary.total_segments);
});

test('P23 行網：行網 /23 Pool 直接配發一個 /24 → 行網儀表板配發數＋1、Top 6 列出；配滿後不列在 Top 6', async ({ page }) => {
  const api = await Ipam.as(page);
  const D = '/ipamapi/ipam_mobile/dashboard/';
  const 總覽 = async () => (await api.get(`${D}?ip_version=ipv4&unit_cidr=24`)).json;
  const top6 = async () => (await api.get(`${D}details/?ip_version=ipv4&unit_cidr=24&top=6`)).json?.top_pools_by_utilization ?? [];
  const 我的配發 = async () => rows((await api.get(`${IP}mappings/?page=1&size=500`)).json).filter((x) => String(x.description ?? '').startsWith(備註) && !['released', 'retired'].includes(x.status));
  const 找Pool = async () => (await api.pools('Mobile')).find((x) => x.subnet === '198.18.24.0' && x.cidr === 23);
  for (const x of await 我的配發()) await api.call('DELETE', `${IP}mappings/${x.id}/`);
  const 舊 = await 找Pool();
  if (舊) await api.call('DELETE', `${IP}public-ip-pools/${舊.id}/`);

  const 前 = await 總覽();
  const r = await api.post(`${IP}public-ip-pools/`, {
    pool_type: 'Mobile', department: 'TWM', ip_version: 'ipv4', subnet: '198.18.24.0', cidr: 23, enabled: true, description: 備註,
    twnic_request_no: '', registered_at: new Date().toLocaleDateString('sv-SE'),
  });
  expect(r.status, r.text).toBe(201);
  const pool = await 找Pool();
  try {
    const 建後 = await 總覽();
    expect(建後.summary.total_segments, '建 /23 Pool 後 Public Pool 總資源應多 2 個 /24').toBe(前.summary.total_segments + 2);

    const m1 = await api.newMapping('direct', 'SRMGA02', 'Internet', ['198.18.24.0/24'], [], `${備註}-1`);
    expect(m1.status, m1.text).toBeLessThan(300);
    const 配一 = await 總覽();
    expect(配一.allocation_status.allocated_segments, '直接配發一個 /24 後配發數應＋1').toBe(建後.allocation_status.allocated_segments + 1);
    expect(配一.allocation_status.allocated_ratio, '使用率應上升').toBeGreaterThan(建後.allocation_status.allocated_ratio);
    const 列 = (await top6()).find((x: any) => x.pool_label === '198.18.24.0/23');
    expect(列, 'Top 6 高使用率應列出這個 50% 的 Pool').toBeTruthy();
    expect(列.utilization_ratio).toBeCloseTo(0.5, 2);

    const m2 = await api.newMapping('direct', 'SRMGA02', 'Internet', ['198.18.25.0/24'], [], `${備註}-2`);
    expect(m2.status, m2.text).toBeLessThan(300);
    expect((await top6()).map((x: any) => x.pool_label), '配滿 100% 的 Pool 不列在 Top 6（設計如此）').not.toContain('198.18.24.0/23');
  } finally {
    for (const x of await 我的配發()) await api.call('DELETE', `${IP}mappings/${x.id}/`);
    if (pool) await api.call('DELETE', `${IP}public-ip-pools/${pool.id}/`);
  }
  expect((await 總覽()).summary.total_segments, '清掉後總資源回原值').toBe(前.summary.total_segments);
});
