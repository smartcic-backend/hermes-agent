// 流程：建 Pool → 卡片出現｜代號：P01｜頁面：IPAM固網TWNIC Pool管理｜模組：IPAM固網管理
// 流程：固網配發 → 釋回｜代號：P02｜頁面：IPAM固定網路配發｜模組：IPAM固網管理
// 流程：規劃 → 配發｜代號：P03｜頁面：IPAM固定網路配發｜模組：IPAM固網管理
// 流程：停用的 Pool 不能配｜代號：P05｜頁面：—｜模組：IPAM固網管理
// 流程：配滿的 Pool 不能配｜代號：P06｜頁面：—｜模組：IPAM固網管理
// 流程：重疊的 Pool 被擋｜代號：P07｜頁面：—｜模組：IPAM固網管理
// 流程：IPv6 配發｜代號：P08｜頁面：—｜模組：IPAM固網管理
// 流程：Loopback 服務｜代號：P09｜頁面：IPAM固定網路配發、IPAM固網LoopbackWAN服務｜模組：IPAM固網管理
// IPAM固網管理 › 業務流程 API 版（P01～P03、P05～P09）。規格：系統知識/業務流程/IPAM.md 第 2 節「固網」。
// 畫面版：_flow/IPAM固網流程.spec.ts（I1～I11）。畫面看 Pool 卡片已配發 %，這裡改看「還能配的網段數」（Ipam.available）。
// 網段：動態從種子 Pool 挑「最後一段」可配的，避開畫面版用的 203.0.113.96/28、198.18.30.0/28。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判（見 業務規則/IPAM.md）。
import { test, expect } from '@playwright/test';
import { Ipam, mark } from './_lib';

const ROOT = '203.0.113.0/24';

test.beforeEach(() => { test.setTimeout(300000); }); // 限流時要照後端說的秒數等

test('P01 建 Pool → 列在 Pool 清單、啟用、整段可配，變更歷程多一筆新增', async ({ page }) => {
  const api = await Ipam.as(page);
  const NEW = { subnet: '198.18.40.0', cidr: 28 };
  const 殘留 = await api.pool(NEW.subnet, NEW.cidr);
  if (殘留) await api.call('DELETE', `/ipamapi/ipam/public-ip-pools/${殘留.id}/`);

  const r = await api.newPool(NEW.subnet, NEW.cidr, mark('P01'));
  expect(r.status, r.text).toBe(201);
  try {
    const p = await api.pool(NEW.subnet, NEW.cidr);
    expect(p, '新 Pool 應出現在 Pool 清單').toBeTruthy();
    expect(p.enabled, '新 Pool 應為啟用').toBe(true);
    expect(await api.available(`${NEW.subnet}/${NEW.cidr}`, NEW.cidr), '全新的 Pool 整段都可配（＝已配發 0%）').toEqual([`${NEW.subnet}/${NEW.cidr}`]);
    const h = await api.history('public_ip_pool', p.id);
    expect(h.map((x) => x.action_type), '變更歷程應有「新增」').toContain('create');
  } finally {
    const p = await api.pool(NEW.subnet, NEW.cidr);
    if (p) await api.call('DELETE', `/ipamapi/ipam/public-ip-pools/${p.id}/`);
  }
});

test('P02 固網配發 → 釋回：配發後少一段可配、釋回後回原狀，變更歷程有配發與釋回', async ({ page }) => {
  const api = await Ipam.as(page);
  await api.releaseMine('QA-API-P02');
  const pool = await api.pool('203.0.113.0', 24);
  expect(pool, `種子 Pool ${ROOT} 要存在（不在就跑 seed_ipam.mjs）`).toBeTruthy();
  const 前 = await api.available(ROOT, 28);
  const seg = 前.at(-1)!;
  expect(seg, `${ROOT} 應還有可配的 /28`).toBeTruthy();

  const { res, row } = await api.allocate(pool.id, seg, mark('P02'));
  expect(res.status, res.text).toBe(201);
  try {
    expect(row, `配發後列表應出現 ${seg}`).toBeTruthy();
    expect(row.status).toBe('allocated');
    const 中 = await api.available(ROOT, 28);
    expect(中, `配發後 ${seg} 不應再可配`).not.toContain(seg);
    expect(中.length, '可配網段應少一段（＝Pool 已配發 % 上升）').toBe(前.length - 1);

    const rel = await api.release(row.id, mark('P02-釋回'));
    expect(rel.status, rel.text).toBeLessThan(300);
    expect(await api.allocation(seg), `釋回後 ${seg} 不應在有效配發列表`).toBeUndefined();
    expect(await api.available(ROOT, 28), '釋回後可配清單應回到配發前').toEqual(前);
    const h = (await api.history('public_ip_allocation', row.id)).map((x) => x.action_type);
    expect(h, '變更歷程應有配發').toContain('allocated');
    expect(h, '變更歷程應有釋回').toContain('released');
  } finally {
    await api.releaseSeg(seg);
  }
});

test('P03 規劃 → 配發：狀態從規劃變已配發，變更歷程有這次轉換', async ({ page }) => {
  const api = await Ipam.as(page);
  await api.releaseMine('QA-API-P03');
  const pool = await api.pool('203.0.113.0', 24);
  const seg = (await api.available(ROOT, 28)).at(-1)!;
  const { res, row } = await api.allocate(pool.id, seg, mark('P03'), { status: 'reserved' });
  expect(res.status, res.text).toBe(201);
  try {
    expect(row?.status, '準備：應先是規劃（reserved）').toBe('reserved');
    const r = await api.post(`/ipamapi/ipam/public-ip-customer-allocations/${row.id}/allocate/`, {});
    expect(r.status, r.text).toBeLessThan(300);
    expect((await api.allocation(seg))?.status, '按配發後狀態應是已配發').toBe('allocated');
    const h = await api.history('public_ip_allocation', row.id);
    expect(h.some((x) => x.status_from === 'reserved' && x.status_to === 'allocated'), `變更歷程應有 規劃→已配發：${JSON.stringify(h.map((x) => [x.action_type, x.status_from, x.status_to]))}`).toBe(true);
  } finally {
    await api.releaseSeg(seg);
  }
});

test('P05 停用的 Pool：新增配發的可配清單不出現它的網段', async ({ page }) => {
  const api = await Ipam.as(page);
  const p = await api.pool('192.0.2.192', 28);
  expect(p?.enabled, '種子 192.0.2.192/28 應是停用（被改就跑 seed_ipam.mjs）').toBe(false);
  const all = await api.availableAll(28);
  expect(all.some((s) => s.startsWith('203.0.113.')), '對照組：其他 Pool 要列得出可配網段').toBe(true);
  expect(all.filter((s) => /^192\.0\.2\.(19[2-9]|20[0-7])\//.test(s)), '停用 Pool 的網段不應可配').toEqual([]);
});

test('P06 配滿的 Pool：新增配發的可配清單不出現它的網段', async ({ page }) => {
  const api = await Ipam.as(page);
  expect(await api.allocation('192.0.2.128/28'), '種子：192.0.2.128/28 整段應已配發（被釋回就跑 seed_ipam.mjs）').toBeTruthy();
  const all = await api.availableAll(28);
  expect(all.some((s) => s.startsWith('203.0.113.')), '對照組：其他 Pool 要列得出可配網段').toBe(true);
  expect(all.filter((s) => /^192\.0\.2\.(12[89]|13\d|14[0-3])\//.test(s)), '配滿 Pool 的網段不應可配').toEqual([]);
});

test('P07 和既有 Pool 重疊的 Pool：被擋、不會建立', async ({ page }) => {
  const api = await Ipam.as(page);
  const O = { subnet: '203.0.113.0', cidr: 25 }; // 落在種子 203.0.113.0/24 裡
  const r = await api.newPool(O.subnet, O.cidr, mark('P07'));
  try {
    expect(r.status, `重疊應被擋：${r.text}`).toBeGreaterThanOrEqual(400);
    expect(await api.pool(O.subnet, O.cidr), '重疊的 Pool 不應被建立').toBeUndefined();
  } finally {
    const p = await api.pool(O.subnet, O.cidr);
    if (p) await api.call('DELETE', `/ipamapi/ipam/public-ip-pools/${p.id}/`);
  }
});

test('P08 IPv6 配發：從 2001:db8::/48 配一個 /64 → 列表出現 → 釋回後消失', async ({ page }) => {
  const api = await Ipam.as(page);
  await api.releaseMine('QA-API-P08', 'ipv6');
  const pool = await api.pool('2001:db8::', 48, 'ipv6');
  expect(pool, '種子 IPv6 Pool 2001:db8::/48 要存在').toBeTruthy();
  const 前 = await api.available('2001:db8::/48', 64, 'ipv6');
  const seg = 前.at(-1)!;
  const { res } = await api.allocate(pool.id, seg, mark('P08'));
  expect(res.status, res.text).toBe(201);
  try {
    const row = await api.allocation(seg, 'ipv6');
    expect(row?.status, `IPv6 列表應出現 ${seg}`).toBe('allocated');
    expect(await api.available('2001:db8::/48', 64, 'ipv6'), `配發後 ${seg} 不應再可配`).not.toContain(seg);
    const rel = await api.release(row.id, mark('P08-釋回'));
    expect(rel.status, rel.text).toBeLessThan(300);
    expect(await api.allocation(seg, 'ipv6'), `釋回後 ${seg} 應從 IPv6 列表消失`).toBeUndefined();
    expect(await api.available('2001:db8::/48', 64, 'ipv6'), `釋回後 ${seg} 回到可配`).toContain(seg);
  } finally {
    await api.releaseSeg(seg, 'ipv6');
  }
});

test('P09 Loopback：在子類別 Loopback 的配發上新增 → 列表出現、可配 IP 少一個 → 取消後回原值', async ({ page }) => {
  const api = await Ipam.as(page);
  const src = await api.allocation('203.0.113.32/28');
  expect(src?.sub_type, '種子 203.0.113.32/28 子類別應是 Loopback').toBe('Loopback');
  for (const x of await api.loopbacks('QA-API-P09')) await api.cancelLoopback(x.id); // 上次殘留
  const 前 = await api.loopbackFree(src.id);
  expect(前.length, '來源配發應還有可用 IP').toBeGreaterThan(0);

  const memo = mark('P09');
  const r = await api.newLoopback(src.id, 前[0], memo);
  expect(r.status, r.text).toBe(201);
  try {
    const list = await api.loopbacks(memo);
    expect(list.map((x) => x.start_ip), 'Loopback 列表應出現剛新增的那筆').toEqual([前[0]]);
    const 中 = await api.loopbackFree(src.id);
    expect(中.length, '來源可配 IP 應少一個（＝可配 % 下降）').toBe(前.length - 1);
    expect(中).not.toContain(前[0]);

    const c = await api.cancelLoopback(r.json.id);
    expect(c.status, c.text).toBeLessThan(300);
    expect(await api.loopbacks(memo), '取消後不應在作用中列表').toEqual([]);
    expect(await api.loopbackFree(src.id), '取消後可配 IP 回原值').toEqual(前);
  } finally {
    for (const x of await api.loopbacks(memo)) await api.cancelLoopback(x.id);
  }
});
