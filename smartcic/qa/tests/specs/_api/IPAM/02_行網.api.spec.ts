// 流程：停用的 PGW／APN 選不到｜代號：P16｜頁面：IPAM行動網路配發｜模組：IPAM行動網路管理
// 流程：直接配發 → 釋回｜代號：P17｜頁面：—｜模組：IPAM行動網路管理
// 流程：一般配發（Public＋UE）｜代號：P18｜頁面：IPAM行動網路配發｜模組：IPAM行動網路管理
// 流程：內部配發（只有 UE）｜代號：P19｜頁面：—｜模組：IPAM行動網路管理
// IPAM行動網路管理 › 業務流程 API 版（P16～P19）。規格：系統知識/業務流程/IPAM.md 第 2 節「行網」。
// 畫面版：_flow/IPAM行網流程.spec.ts（I6、M1）。畫面版用 203.0.113.24/30，這裡用 203.0.113.28/30。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判（見 業務規則/IPAM.md）。
import { test, expect } from '@playwright/test';
import { Ipam, IP, mark, rows } from './_lib';

const POOL_NET = '203.0.113.16'; // 種子：固網配發 /28（業務類型＝行動網路）→ 行網 Public Pool
const SEG = '203.0.113.28/30';

test.beforeEach(() => { test.setTimeout(300000); });

async function 清殘留(api: Ipam) {
  for (const x of await api.mappings(SEG)) await api.call('DELETE', `${IP}mappings/${x.id}/`);
}

test('P16 停用的 PGW＋APN：用它建行網配發要被擋', async ({ page }) => {
  // 業務規則 #17（使用者 2026-11-05）：停用的 PGW／APN 後端也要拒絕；失敗＝系統缺陷，不改斷言
  const api = await Ipam.as(page);
  const cfg = rows((await api.get(`${IP}common-configs/?pgw_name=UPFA01`)).json).find((x) => x.apn_name === 'test.iot');
  expect(cfg?.is_active, '種子 UPFA01＋test.iot 應是停用').toBe(false);
  await 清殘留(api);
  const r = await api.newMapping('direct', 'UPFA01', 'test.iot', [SEG], [], mark('P16'));
  try {
    expect(r.status, `停用的 PGW＋APN 不應配得出去：${r.text}`).toBeGreaterThanOrEqual(400);
    expect(await api.mappings(SEG), '不應建立配發').toEqual([]);
  } finally {
    await 清殘留(api);
  }
});

test('P17 直接配發 → 釋回：列表出現、Public Pool 已用增加 → 狀態 retired、已用回原值', async ({ page }) => {
  const api = await Ipam.as(page);
  await 清殘留(api);
  const 前 = await api.mobilePoolUsed(POOL_NET);
  expect(前, `種子行網 Public Pool ${POOL_NET}/28 要存在（不在就跑 seed_ipam.mjs）`).not.toBeUndefined();

  const r = await api.newMapping('direct', 'SRMGA02', 'Internet', [SEG], [], mark('P17'));
  expect(r.status, r.text).toBeLessThan(300);
  try {
    const list = await api.mappings(SEG);
    expect(list.length, `列表應出現 ${SEG}`).toBe(1);
    expect(await api.mobilePoolUsed(POOL_NET), 'Public Pool 已用 IP 應增加').toBeGreaterThan(前!);

    const ret = await api.retire(list[0].id, mark('P17-釋回'));
    expect(ret.status, ret.text).toBeLessThan(300);
    const one = (await api.get(`${IP}mappings/${list[0].id}/`)).json;
    expect(one?.status, '釋回後狀態應是 retired').toBe('retired');
    expect(await api.mappings(SEG), '釋回後不應再有有效配發').toEqual([]);
    expect(await api.mobilePoolUsed(POOL_NET), 'Public Pool 已用 IP 應回到配發前').toBe(前);
  } finally {
    await 清殘留(api);
  }
});

// P18／P19：Public 用 TWNIC 種子 198.51.100.0/24（種子一般配發占 .252/30）；UE 用 MQN_IP-table 的兩段種子 Private Pool（各 /24，種子各占 .240/28），
// 用說明找（「全新」那段給 P18、另一段給 P19），UE 段＝那段的 .224/28。Private 網段不是文件網段，不寫死（機械檢查會擋）。
// 畫面上用過一塊的 Private Pool 不會再出現在 UE 下拉（業務規則問題 #13），API 不受影響，兩段都可再配。
const PUB_NET = '198.51.100.0';
const P18_PUB = '198.51.100.244/30';

/** 種子 Private Pool：全新＝說明以「全新」結尾那段，否則另一段；回傳 subnet 與這支要用的 UE /28 */
async function 種子Private(api: Ipam, 全新: boolean) {
  const list = rows((await api.get(`/ipamapi/ipam_mobile/private-ip-pool/ipv4/MQN_IP-table/?page=1&size=200`)).json)
    .filter((x) => String(x.description ?? '').startsWith('QA-IPAM種子-Private'));
  const p = list.find((x) => String(x.description).endsWith('全新') === 全新);
  expect(p, `種子 Private Pool（MQN_IP-table${全新 ? '、全新' : ''}）要存在（不在就跑 seed_ipam.mjs）`).toBeTruthy();
  return { subnet: p.subnet as string, ue: `${p.subnet.split('.').slice(0, 3).join('.')}.224/28` };
}

async function 刪(api: Ipam, seg: string) {
  for (const x of await api.mappings(seg)) await api.call('DELETE', `${IP}mappings/${x.id}/`);
}

test('P18 一般配發（Public＋UE）：列表出現、Public Pool 與 Private Pool 已用都增加 → 釋回後回原值', async ({ page }) => {
  const api = await Ipam.as(page);
  const { subnet, ue: P18_UE } = await 種子Private(api, true);
  await 刪(api, P18_PUB); await 刪(api, P18_UE);
  const pub前 = await api.mobilePoolUsed(PUB_NET);
  const ue前 = await api.privatePoolUsed(subnet);
  expect(pub前, `種子行網 Public Pool ${PUB_NET}/24 要存在（不在就跑 seed_ipam.mjs）`).not.toBeUndefined();

  const r = await api.newMapping('standard', 'SRMGA01', 'Internet', [P18_PUB], [P18_UE], mark('P18'));
  expect(r.status, r.text).toBeLessThan(300);
  try {
    const list = await api.mappings(P18_PUB);
    expect(list.length, `列表應出現 ${P18_PUB}`).toBe(1);
    expect(JSON.stringify(list[0]), '同一筆配發要帶 UE 段').toContain(P18_UE.split('/')[0]);
    expect(await api.mobilePoolUsed(PUB_NET), 'Public Pool 已用 IP 應增加').toBeGreaterThan(pub前!);
    expect(await api.privatePoolUsed(subnet), 'Private Pool 已用 IP 應增加').toBeGreaterThan(ue前!);

    const ret = await api.retire(list[0].id, mark('P18-釋回'));
    expect(ret.status, ret.text).toBeLessThan(300);
    expect(await api.mappings(P18_PUB), '釋回後不應再有有效配發').toEqual([]);
    expect(await api.mobilePoolUsed(PUB_NET), 'Public Pool 已用 IP 應回到配發前').toBe(pub前);
    expect(await api.privatePoolUsed(subnet), 'Private Pool 已用 IP 應回到配發前').toBe(ue前);
  } finally {
    await 刪(api, P18_PUB); await 刪(api, P18_UE);
  }
});

test('P19 內部配發（只有 UE）：列表出現、Private Pool 已用增加 → 釋回後回原值', async ({ page }) => {
  const api = await Ipam.as(page);
  const { subnet, ue: P19_UE } = await 種子Private(api, false);
  await 刪(api, P19_UE);
  const ue前 = await api.privatePoolUsed(subnet);

  const r = await api.newMapping('internal', 'SRMGA01', 'mms', [], [P19_UE], mark('P19'));
  expect(r.status, r.text).toBeLessThan(300);
  try {
    const list = await api.mappings(P19_UE);
    expect(list.length, `列表應出現 ${P19_UE}`).toBe(1);
    expect(await api.privatePoolUsed(subnet), 'Private Pool 已用 IP 應增加').toBeGreaterThan(ue前!);

    const ret = await api.retire(list[0].id, mark('P19-釋回'));
    expect(ret.status, ret.text).toBeLessThan(300);
    expect(await api.mappings(P19_UE), '釋回後不應再有有效配發').toEqual([]);
    expect(await api.privatePoolUsed(subnet), 'Private Pool 已用 IP 應回到配發前').toBe(ue前);
  } finally {
    await 刪(api, P19_UE);
  }
});
