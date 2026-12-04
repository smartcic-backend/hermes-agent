// 流程：WAN 服務｜代號：P10｜頁面：IPAM固網LoopbackWAN服務｜模組：IPAM固網管理
// 流程：固網系統設定 → 配發下拉｜代號：P11｜頁面：IPAM固定網路配發、IPAM固網系統設定｜模組：IPAM固網管理
// IPAM固網管理 › Loopback&WAN服務（P10 WAN 服務）、IPAM固網管理 › 系統設定 → 固定網路配發（P11 子類別下拉）：API 版。
// 畫面版 _flow/IPAM/P10_WAN服務.flow.spec.ts、P11_固網系統設定.flow.spec.ts。規格：系統知識/業務流程/IPAM.md P10、P11。
// 請求照前端（11-24 probe）：
//   P10 選網段來源 → GET source-allocations/?fixed_network_type=wan…（下拉「可配 %」＝assignable_ips/total_ips）；
//       Wan Prefix 30、甲乙端 Prefix 32（畫面預設）→ GET fixed-network-wans/available-candidate/?network_address=<來源>&target_prefix=30&cidr=32
//       → POST fixed-network-wans/（欄位照 API 文件＋候選回傳的甲乙端）；移除＝POST …/<id>/cancel/。
//   P11 系統設定 › 服務子類別 › 新增資料 → POST /assetsmanagerapi/syscodes/ {value, description, parent:<SUB_TYPE 根>, serial_number, is_admin:false, code:'', is_enabled:true}；
//       新增配發的子類別下拉 GET syscodes/?sys_table=ipam_subnet&sys_column=SUB_TYPE&parent__isnull=false；刪除 DELETE syscodes/<id>/。
// 種子：WAN 來源 203.0.113.48/28（子類別 WAN）。註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判。
import { test, expect } from '@playwright/test';
import { Ipam, IP, rows } from './_lib';

test.beforeEach(() => { test.setTimeout(300000); });
const SRC = '203.0.113.48/28';
const SYS = '/assetsmanagerapi/syscodes/';

test('P10 WAN 服務：從 WAN 來源新增 /30 → 列表出現、來源可配 % 下降；取消後回原值', async ({ page }) => {
  const api = await Ipam.as(page);
  const 可配 = async () => {
    const n = rows((await api.get(`${IP}source-allocations/?fixed_network_type=wan&ip_version=ipv4&view=tree&show_details=true&has_unused=true`)).json).find((x) => x.network === SRC);
    return n ? n.assignable_ips / n.total_ips : 0;
  };
  const 我的 = async () => rows((await api.get(`${IP}fixed-network-wans/?ip_version=ipv4&status=done&keyword=QA-FLOW-P10&page=1&size=100`)).json);
  for (const x of await 我的()) await api.post(`${IP}fixed-network-wans/${x.id}/cancel/`, {});

  const src = await api.allocation(SRC);
  expect(src?.sub_type, `種子 ${SRC}（子類別 WAN）要存在`).toBe('WAN');
  const 前 = await 可配();
  expect(前, `${SRC} 應出現在網段來源且還有可配`).toBeGreaterThan(0);
  const cand = rows((await api.get(`${IP}fixed-network-wans/available-candidate/?network_address=${encodeURIComponent(SRC)}&target_prefix=30&cidr=32`)).json)[0];
  expect(cand, '應有可用的 /30 候選').toBeTruthy();
  const memo = `QA-FLOW-P10-${Date.now().toString().slice(-6)}`;
  const r = await api.post(`${IP}fixed-network-wans/`, {
    source_allocation_id: src.id, region: '中和', network_address: cand.network_address, prefix: 30,
    a_end_ip: cand.a_end_ip, a_end_prefix: cand.a_end_prefix, a_end_device: 'QA-FLOW-A', a_end_port: '',
    b_end_ip: cand.b_end_ip, b_end_prefix: cand.b_end_prefix, b_end_device: 'QA-FLOW-B', b_end_port: '',
    usage_memo: memo, description: memo,
  });
  expect(r.status, r.text).toBe(201);
  const id = r.json?.id;
  try {
    const 列 = (await 我的()).find((x) => x.id === id);
    expect(列, 'WAN 列表應出現剛新增的那筆').toBeTruthy();
    expect(列.subnet).toBe(`${cand.network_address}/30`);
    expect(列.a_end_ip).toBe(cand.a_end_ip);
    expect(列.b_end_ip).toBe(cand.b_end_ip);
    expect(await 可配(), `新增 WAN 後 ${SRC} 可配 % 應下降`).toBeLessThan(前);
  } finally {
    await api.post(`${IP}fixed-network-wans/${id}/cancel/`, {});
  }
  expect((await 我的()).some((x) => x.id === id), '取消後列表（已配發）不再有').toBe(false);
  expect(await 可配(), '取消後可配 % 回原值').toBeCloseTo(前, 4);
});

test('P11 固網系統設定 新增服務子類別 → 固定網路配發 子類別下拉有它 → 刪掉後沒有', async ({ page }) => {
  const api = await Ipam.as(page);
  const 下拉 = async () => rows((await api.get(`${SYS}?sys_table=ipam_subnet&sys_column=SUB_TYPE&parent__isnull=false`)).json);
  for (const x of (await 下拉()).filter((x) => String(x.value).startsWith('QA-FLOW-P11'))) await api.call('DELETE', `${SYS}${x.id}/`);
  const 根 = rows((await api.get(`${SYS}?sys_table=ipam_subnet&parent__isnull=true`)).json).find((x) => x.sys_column === 'SUB_TYPE');
  expect(根, '代碼表要有服務子類別（SUB_TYPE）根節點（沒有就跑 seed_syscode.mjs）').toBeTruthy();
  const 現有 = rows((await api.get(`${SYS}?parent=${根.id}`)).json);
  const 名 = `QA-FLOW-P11-${Date.now().toString().slice(-6)}`;
  const r = await api.post(SYS, { value: 名, description: 'QA-FLOW-P11', parent: 根.id, serial_number: 現有.length + 1, is_admin: false, code: '', is_enabled: true });
  expect(r.status, r.text).toBe(201);
  try {
    expect((await 下拉()).map((x) => x.value), '新增配發的子類別下拉應有新子類別').toContain(名);
  } finally {
    await api.call('DELETE', `${SYS}${r.json.id}/`);
  }
  expect((await 下拉()).map((x) => x.value), '刪掉後下拉不該再有').not.toContain(名);
});
