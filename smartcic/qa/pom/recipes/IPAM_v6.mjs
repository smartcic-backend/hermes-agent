/**
 * 前置資料配方：IPAM固網管理 › IP v6、IPAM行動網路管理 › IP v6
 *
 * 為什麼需要：重置＋種子後這兩頁列表是空的，探索點不到列上的「釋回」（11-05 使用者指出列表空的頁刪除沒測到）。
 * 步驟 11-05 用 scripts/_wip/_probe_ipv6_recipe.mjs 以 API 手動做到底（建 201、列表看得到、釋回 200）：
 *   固網  setup   從種子的 IPv6 Pool 2001:db8::/48 配一個 /64（業務類型 fixed）→ /ipamFixed/#/allocate/v6 列表
 *   行網  setup   配一個 /56（業務類型 mobile）→ 行網 Public Pool ipv6 會出現 → 拿裡面一個 /64 建 IPv6 直接配發
 *                 （status done）→ /ipamMobile/#/mobileAllocate/v6 列表
 *   enter   自己建的被釋回了（狀態不是配發中／done）就再建一筆、重新整理
 *   cleanup 行網配發 retired、固網配發 release（best-effort）
 * ipamapi 會限流（429），照回應秒數等再試（同 seed_ipam.mjs）。
 */
const IP = '/ipamapi/ipam/';
const ROOT = '2001:db8::/48';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let token = null;
async function api(baseUrl, method, url, body) {
  token ||= (await (await fetch(`${baseUrl}/esmanageapi/auth/login/`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }),
  })).json()).access_token;
  for (let i = 0; i < 5; i++) {
    const r = await fetch(baseUrl + url, {
      method, headers: { Authorization: 'Basic ' + token, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    if (r.status === 429 || /throttled/i.test(text)) {
      await sleep((Number(text.match(/available in (\d+) seconds/)?.[1] ?? 60) + 2) * 1000);
      continue;
    }
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: r.status, json, text: text.slice(0, 200) };
  }
  throw new Error('ipamapi 一直限流（429）');
}
const rows = (j) => (Array.isArray(j) ? j : j?.results ?? []);

async function allocate(ctx, cidr, target) {
  const pool = rows((await api(ctx.baseUrl, 'GET', `${IP}public-ip-pools/?pool_type=Fixed&ip_version=ipv6&page=1&size=200`)).json)
    .find((x) => `${x.subnet}/${x.cidr}` === ROOT);
  if (!pool) throw new Error(`找不到 IPv6 Pool ${ROOT}（種子沒灌？）`);
  const seg = rows((await api(ctx.baseUrl, 'GET', `${IP}public-ip-customer-allocations/preview-available-subnets/?root_subnet=${encodeURIComponent(ROOT)}&cidr=${cidr}&ip_version=ipv6&limit=50`)).json)
    .find((x) => x.is_available);
  if (!seg) throw new Error(`${ROOT} 沒有可配的 /${cidr}`);
  const name = `${ctx.name}-${target === 'mobile' ? '行網來源' : '固網'}`;
  const r = await api(ctx.baseUrl, 'POST', `${IP}public-ip-customer-allocations/combo-batch/`, {
    region: '內湖', service_type: target === 'mobile' ? 'TWM' : 'IA', sub_type: 'Test', status: 'allocated',
    allocation_target_type: target, allocation_target_name: name, allocation_target_contact: 'qa@example.com',
    description: name, demands: [{ public_ip_pool_id: pool.id, segments: [{ network_address: seg.network_address, cidr }] }],
  });
  if (r.status !== 201) throw new Error(`IPv6 配發失敗 HTTP ${r.status}：${r.text}`);
  const row = rows((await api(ctx.baseUrl, 'GET', `${IP}public-ip-customer-allocations/?status_in=allocated,reserved&show_all_levels=true&ip_version=ipv6&page=1&size=500`)).json)
    .find((x) => x.network_address === seg.network_address && Number(x.cidr) === cidr);
  if (!row) throw new Error(`配了 ${seg.network_address}/${cidr} 列表卻找不到`);
  ctx.allocations.push(row.id);
  return { id: row.id, seg: `${seg.network_address}/${cidr}` };
}

async function createFixed(ctx) {
  ctx.current = (await allocate(ctx, 64, 'fixed')).id;
}

async function createMobile(ctx) {
  const src = await allocate(ctx, 56, 'mobile');
  const r = await api(ctx.baseUrl, 'POST', `${IP}mappings/batch_create/`, {
    mapping_type: 'direct', ip_table_name: 'MQN_IP-table', ne_location: 'MQN', pgw_name: 'SRMGA02', apn_name: 'Internet',
    ip_version: 'ipv6', public_ip_array: [src.seg.replace('/56', '/64')], private_ip_array: [], description: `${ctx.name}-行網配發`, status: 'done',
  });
  if (r.status !== 201) throw new Error(`行網 IPv6 配發失敗 HTTP ${r.status}：${r.text}`);
  const m = rows((await api(ctx.baseUrl, 'GET', `${IP}mappings/?ip_version=ipv6&page=1&size=500`)).json)
    .find((x) => x.description === `${ctx.name}-行網配發` && x.status === 'done');
  if (!m) throw new Error('行網 IPv6 配發建了列表卻找不到');
  ctx.mappings.push(m.id);
  ctx.current = m.id;
}

const setupFor = (kind) => async (page, { baseUrl }) => {
  const ctx = { kind, baseUrl, name: `QA-探索-v6-${Date.now().toString().slice(-6)}`, allocations: [], mappings: [] };
  await (kind === 'mobile' ? createMobile : createFixed)(ctx);
  return ctx;
};
export const setupFixed = setupFor('fixed');
export const setupMobile = setupFor('mobile');

export async function enter(page, ctx) {
  const url = ctx.kind === 'mobile' ? `${IP}mappings/${ctx.current}/` : `${IP}public-ip-customer-allocations/${ctx.current}/`;
  const r = await api(ctx.baseUrl, 'GET', url);
  const alive = r.status === 200 && (ctx.kind === 'mobile' ? r.json?.status === 'done' : ['allocated', 'reserved'].includes(r.json?.status));
  if (alive) return;
  await (ctx.kind === 'mobile' ? createMobile : createFixed)(ctx);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.waitForTimeout(2000);
}

// 探索按過「釋回」的再釋回一次會 400（11-05 驗證），先看狀態，已經不在用的跳過
export async function cleanup(page, ctx) {
  const fails = [];
  for (const id of ctx.mappings) {
    if ((await api(ctx.baseUrl, 'GET', `${IP}mappings/${id}/`)).json?.status !== 'done') continue;
    const r = await api(ctx.baseUrl, 'POST', `${IP}mappings/${id}/retired/`, { remark: `${ctx.name}-清理` });
    if (r.status >= 300 && r.status !== 404) fails.push(`行網配發 ${id}: HTTP ${r.status}`);
  }
  for (const id of ctx.allocations) {
    if (!['allocated', 'reserved'].includes((await api(ctx.baseUrl, 'GET', `${IP}public-ip-customer-allocations/${id}/`)).json?.status)) continue;
    const r = await api(ctx.baseUrl, 'POST', `${IP}public-ip-customer-allocations/${id}/release/`, { release_reason: `${ctx.name}-清理` });
    if (r.status >= 300 && r.status !== 404) fails.push(`固網配發 ${id}: HTTP ${r.status}`);
  }
  return fails.length ? `清不掉：${fails.join('、')}` : null;
}
