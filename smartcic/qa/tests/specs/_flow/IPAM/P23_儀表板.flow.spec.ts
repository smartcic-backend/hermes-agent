// 流程：配發後儀表板數字變｜代號：P23｜頁面：IPAM固網儀表板、IPAM行網儀表板｜模組：IPAM固網管理、IPAM行動網路管理
// IPAM固網管理 › 儀表板、IPAM行動網路管理 › 儀表板：P23 配發後儀表板數字變（畫面版）。API 版 _api/IPAM/07_儀表板.api.spec.ts。
// 規格：系統知識/業務流程/IPAM.md P23；業務規則/IPAM.md 問題 #1（計算單位 /24）、Top 6 不列 100% 配滿的 Pool（設計如此）。
// 〔實測 11-24 probe〕儀表板文字：「固網 Pool 總資源 N」／「Public Pool 總資源 N」、「配發狀態 配發 N 規劃 N 剩餘 N」；
//   Top 6 是表格（Pool、總容量、配發量、規劃量、使用率、剩餘），列點了沒反應（業務規則 G9）。
// 前置（不是這條要測的，用 API）：自己建 /23 Pool（固網 198.18.16.0/23、行網 198.18.24.0/23），配 /24；測完 finally 清。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判。
import { test, expect, type Page } from '@playwright/test';
import { Ipam, IP, rows } from '../../_api/IPAM/_lib';
import { 依據 } from '../../../basis';

依據('使用者 2026-10-14 回答：IPAM 計算單位 IPv4＝/24，小於 /24 不動');

/** 清固網：釋回過的配發還會讓 Pool 刪不掉（409 public_ip_pool_in_use，11-24 實測），要先 DELETE 這段的配發（含已釋回）再刪 Pool */
async function 清固網(api: Ipam) {
  const 全 = rows((await api.get(`${IP}public-ip-customer-allocations/?show_all_levels=true&ip_version=ipv4&page=1&size=500`)).json);
  for (const a of 全.filter((x) => /^198\.18\.1[67]\./.test(x.network_address ?? ''))) await api.call('DELETE', `${IP}public-ip-customer-allocations/${a.id}/`);
  const p = await api.pool('198.18.16.0', 23);
  if (p) expect((await api.call('DELETE', `${IP}public-ip-pools/${p.id}/`)).status, '清理：刪固網 Pool').toBe(204);
}


const 備註 = 'QA-FLOW-P23';

async function 讀儀表板(p: Page, path: string, api: string) {
  const done = p.waitForResponse((r) => r.url().includes(api) && r.url().includes('details') && r.request().method() === 'GET', { timeout: 60000 });
  await p.goto('about:blank');
  await p.goto(path);
  await done;
  const 主 = p.locator('.mainContent');
  await expect(主).toContainText('配發狀態');
  await expect(主).not.toContainText(/總資源\s*-?\s*配發狀態/); // 數字畫出來
  const t = (await 主.innerText()).replace(/\s+/g, ' ');
  return {
    總資源: Number(t.match(/總資源 (\d+)/)?.[1]),
    配發: Number(t.match(/配發狀態 配發 (\d+)/)?.[1]),
    Top6列: (label: string) => 主.locator('.el-table__body tr').filter({ hasText: label }),
  };
}
const 回去 = async (p: Page) => { await p.goto('/ipamFixed/', { waitUntil: 'commit' }); }; // API 呼叫要在受測系統網域上

test('P23 固網儀表板：/23 Pool 配一個 /24 → 總資源、配發數變，Top 6 列出 50%；配滿後不列', async ({ page }) => {
  test.setTimeout(400000);
  const api = await Ipam.as(page);
  const 頁 = '/ipamFixed/#/dashboard', A = '/fixed-network-dashboard/';
  await 清固網(api);
  const 前 = await 讀儀表板(page, 頁, A);
  await 回去(page);
  expect((await api.newPool('198.18.16.0', 23, 備註)).status).toBe(201);
  const pool = await api.pool('198.18.16.0', 23);
  try {
    expect((await api.allocate(pool.id, '198.18.16.0/24', `${備註}-1`)).res.status).toBe(201);
    const 後 = await 讀儀表板(page, 頁, A);
    expect(後.總資源, '固網 Pool 總資源應多 2 個 /24').toBe(前.總資源 + 2);
    expect(後.配發, '配發數應＋1').toBe(前.配發 + 1);
    await expect(後.Top6列('198.18.16.0/23').first(), 'Top 6 應列出這個 Pool、使用率 50%').toContainText('50%');

    await 回去(page);
    expect((await api.allocate(pool.id, '198.18.17.0/24', `${備註}-2`)).res.status).toBe(201);
    const 滿 = await 讀儀表板(page, 頁, A);
    await expect(滿.Top6列('198.18.16.0/23'), '100% 配滿的 Pool 不列在 Top 6').toHaveCount(0);
  } finally {
    await 回去(page);
    await 清固網(api);
  }
});

test('P23 行網儀表板：行網 /23 Pool 直接配發一個 /24 → 配發數變，Top 6 高使用率列出 50%；配滿後不列', async ({ page }) => {
  test.setTimeout(400000);
  const api = await Ipam.as(page);
  const 頁 = '/ipamMobile/#/mobileDashboard', A = '/ipam_mobile/dashboard/';
  const 我的配發 = async () => rows((await api.get(`${IP}mappings/?page=1&size=500`)).json).filter((x) => String(x.description ?? '').startsWith(備註) && !['released', 'retired'].includes(x.status));
  const 找Pool = async () => (await api.pools('Mobile')).find((x) => x.subnet === '198.18.24.0' && x.cidr === 23);
  for (const x of await 我的配發()) await api.call('DELETE', `${IP}mappings/${x.id}/`);
  const 舊 = await 找Pool();
  if (舊) await api.call('DELETE', `${IP}public-ip-pools/${舊.id}/`);
  const 前 = await 讀儀表板(page, 頁, A);
  await 回去(page);
  const r = await api.post(`${IP}public-ip-pools/`, {
    pool_type: 'Mobile', department: 'TWM', ip_version: 'ipv4', subnet: '198.18.24.0', cidr: 23, enabled: true, description: 備註,
    twnic_request_no: '', registered_at: new Date().toLocaleDateString('sv-SE'),
  });
  expect(r.status, r.text).toBe(201);
  const pool = await 找Pool();
  try {
    expect((await api.newMapping('direct', 'SRMGA02', 'Internet', ['198.18.24.0/24'], [], `${備註}-1`)).status).toBeLessThan(300);
    const 後 = await 讀儀表板(page, 頁, A);
    expect(後.總資源, 'Public Pool 總資源應多 2 個 /24').toBe(前.總資源 + 2);
    expect(後.配發, '配發數應＋1').toBe(前.配發 + 1);
    await expect(後.Top6列('198.18.24.0/23').first(), 'Top 6 高使用率應列出這個 Pool、使用率 50%').toContainText('50%');

    await 回去(page);
    expect((await api.newMapping('direct', 'SRMGA02', 'Internet', ['198.18.25.0/24'], [], `${備註}-2`)).status).toBeLessThan(300);
    const 滿 = await 讀儀表板(page, 頁, A);
    await expect(滿.Top6列('198.18.24.0/23'), '100% 配滿的 Pool 不列在 Top 6').toHaveCount(0);
  } finally {
    await 回去(page);
    for (const x of await 我的配發()) await api.call('DELETE', `${IP}mappings/${x.id}/`);
    if (pool) await api.call('DELETE', `${IP}public-ip-pools/${pool.id}/`);
  }
});
