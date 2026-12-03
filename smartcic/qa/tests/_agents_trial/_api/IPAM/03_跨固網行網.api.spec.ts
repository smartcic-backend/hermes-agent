// 流程：固網配發（業務類型＝行動網路）→ 行網 Public Pool → 直接配發｜代號：P12｜頁面：IPAM固定網路配發、IPAM行動網路配發、IPAM行網IP Pool管理｜模組：IPAM固網管理、IPAM行動網路管理
// IPAM 固網 ↔ 行網 › 業務流程 API 版（P12）。規格：系統知識/業務流程/IPAM.md 第 2 節「固網 ↔ 行網」。
// 固網配發（業務類型＝行動網路）會變成行網 Public Pool（pool_type＝Fixed，畫面「來源」標固網配發；TWNIC 建的是 Mobile）。
// 從種子固網 Pool 203.0.113.0/24 挑一段還能配的 /28，測完行網釋回 → 固網釋回。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判（見 業務規則/IPAM.md）。
import { test, expect } from '@playwright/test';
import { Ipam, IP, mark } from './_lib';

const ROOT = '203.0.113.0';

test('P12 固網配發（業務類型＝行動網路）→ 行網 Public Pool 出現、來源固網 → 直接配發 /30，已用增加 → 釋回', async ({ page }) => {
  test.setTimeout(300000);
  const api = await Ipam.as(page);
  // 上次中斷的殘留：自己的行網配發先刪、固網配發釋回
  for (const x of await api.mappings('QA-API-P12')) await api.call('DELETE', `${IP}mappings/${x.id}/`);
  await api.releaseMine('QA-API-P12');

  const pool = await api.pool(ROOT, 24);
  expect(pool, `種子固網 Pool ${ROOT}/24 要存在（不在就跑 seed_ipam.mjs）`).toBeTruthy();
  const seg = (await api.available(`${ROOT}/24`, 28))[0];
  expect(seg, `${ROOT}/24 要還有可配的 /28`).toBeTruthy();
  const [net] = seg.split('/');
  const sub30 = `${net}/30`;
  const name = mark('P12');

  try {
    // 1. 固網配發 /28，業務類型＝行動網路
    const { res, row } = await api.allocate(pool.id, seg, name, { target: 'mobile' });
    expect(res.status, res.text).toBeLessThan(300);
    expect(row?.allocation_target_type, '業務類型應是行動網路').toBe('mobile');

    // 2. 行網 Public Pool 出現這段、來源是固網配發
    const 行網Pool = async () => ((await api.get('/ipamapi/ipam_mobile/public-ip-pool/ipv4/?page=1&size=200')).json?.results ?? []).find((x: any) => x.network_address === net && x.cidr === 28);
    const p = await 行網Pool();
    expect(p, `行網 Public Pool 應出現 ${seg}`).toBeTruthy();
    expect(p.pool_type, '來源應是固網配發').toBe('Fixed');
    const 前 = p.allocated_ips;

    // 3. 行網直接配發，用這段配一個 /30
    const m = await api.newMapping('direct', 'SRMGA02', 'Internet', [sub30], [], name);
    expect(m.status, m.text).toBeLessThan(300);
    const list = await api.mappings(sub30);
    expect(list.length, `行網列表應出現 ${sub30}`).toBe(1);
    expect(await api.mobilePoolUsed(net), 'Public Pool 已用 IP 應增加').toBeGreaterThan(前);

    // 清理照規格順序：行網釋回 → 固網釋回
    const ret = await api.retire(list[0].id, mark('P12-釋回'));
    expect(ret.status, ret.text).toBeLessThan(300);
    const a = await api.allocation(seg);
    const rel = await api.release(a.id, mark('P12-釋回'));
    expect(rel.status, `行網已釋回後，固網配發應能釋回：${rel.text}`).toBeLessThan(300);
    expect(await 行網Pool(), '固網釋回後行網 Public Pool 不應再有這段').toBeUndefined();
  } finally {
    for (const x of await api.mappings(sub30)) await api.call('DELETE', `${IP}mappings/${x.id}/`);
    await api.releaseSeg(seg);
  }
});
