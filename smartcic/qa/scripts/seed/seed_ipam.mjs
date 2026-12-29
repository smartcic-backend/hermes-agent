/**
 * IPAM 種子資料（空環境用，可以重複執行：已經有的跳過，缺的才建）
 *
 * 依據：系統知識/業務流程/IPAM.md 第 1 節（舊版 封存/流程測試設計_IPAM.md 第 2 節）、系統知識/業務規則/IPAM.md（2026-10-14 實測的流程與 API）。
 * 請求格式＝系統前端實際送的（scripts/_ipam_capture_payloads.mjs 攔下來的）。
 * 網段一律用文件專用網段：203.0.113.0/24、198.51.100.0/24、192.0.2.0/24、2001:db8::/32；私有 100.64～100.66；備註 QA-。
 *
 * 用法：node scripts/seed/seed_ipam.mjs [--dry-run]
 *   --dry-run：只列出「會建什麼」，不寫入
 *
 * 帳號（固網管理者、行網管理者…）不在這裡建：見設計文件第 4 節，用畫面建。
 * 後端限流門檻很低（2026-10-14 實測），每個請求之間停 1.5 秒；碰到限流（E4001）就等它說的秒數再重試。
 */
import { DRY, call, list, read, ensure, finish, 停 } from './seed_lib.mjs';
const TODAY = new Date().toLocaleDateString('sv-SE');

// ───────── 種子資料定義 ─────────

const POOLS = [
  // pool_type: Fixed＝固網 TWNIC Pool「固定網路」頁籤；Mobile＝「行動網路」頁籤（行網外部 Pool 的來源）
  { pool_type: 'Fixed', department: 'TFN', ip_version: 'ipv4', subnet: '203.0.113.0', cidr: 24, enabled: true, description: 'QA-IPAM種子-固網主要Pool' },
  { pool_type: 'Fixed', department: 'GCN', ip_version: 'ipv4', subnet: '192.0.2.0', cidr: 25, enabled: true, description: 'QA-IPAM種子-GCN Pool' },
  { pool_type: 'Fixed', department: 'TFN', ip_version: 'ipv4', subnet: '192.0.2.128', cidr: 28, enabled: true, description: 'QA-IPAM種子-配滿的Pool' },
  { pool_type: 'Fixed', department: 'TFN', ip_version: 'ipv4', subnet: '192.0.2.192', cidr: 28, enabled: false, description: 'QA-IPAM種子-停用的Pool' },
  { pool_type: 'Fixed', department: 'TFN', ip_version: 'ipv6', subnet: '2001:db8::', cidr: 48, enabled: true, description: 'QA-IPAM種子-IPv6 Pool' },
  { pool_type: 'Mobile', department: 'TWM', ip_version: 'ipv4', subnet: '198.51.100.0', cidr: 24, enabled: true, description: 'QA-IPAM種子-行動網路Pool' },
];

// 固網配發：pool＝上面 POOLS 的 subnet；status: allocated（配發）／reserved（規劃）；target: fixed／mobile（業務類型）
const ALLOCATIONS = [
  { pool: '203.0.113.0', net: '203.0.113.0', cidr: 28, region: '內湖', service_type: 'IA', sub_type: 'Test', status: 'allocated', target: 'fixed', name: 'QA-固網對象' },
  { pool: '203.0.113.0', net: '203.0.113.16', cidr: 28, region: '內湖', service_type: 'TWM', sub_type: 'Test', status: 'allocated', target: 'mobile', name: 'QA-行網對象' },
  { pool: '203.0.113.0', net: '203.0.113.32', cidr: 28, region: '內湖', service_type: 'TFN', sub_type: 'Loopback', status: 'allocated', target: 'fixed', name: 'QA-Loopback來源' },
  { pool: '203.0.113.0', net: '203.0.113.48', cidr: 28, region: '中和', service_type: 'TFN', sub_type: 'WAN', status: 'allocated', target: 'fixed', name: 'QA-WAN來源' },
  { pool: '203.0.113.0', net: '203.0.113.64', cidr: 28, region: '中和', service_type: 'IDC', sub_type: 'RSV', status: 'reserved', target: 'fixed', name: 'QA-規劃中' },
  { pool: '192.0.2.0', net: '192.0.2.0', cidr: 27, region: '台中', service_type: 'FTTX', sub_type: 'B1', status: 'allocated', target: 'fixed', name: 'QA-GCN對象' },
  { pool: '192.0.2.128', net: '192.0.2.128', cidr: 28, region: '高雄', service_type: 'IA', sub_type: 'Test', status: 'allocated', target: 'fixed', name: 'QA-把Pool配滿' },
];

// PGW／APN 對應：mapping_type standard＝一般配發、direct＝直接配發、internal＝內部配發
const PGW_CONFIGS = [
  // CMGA01：PGW管理預設選左邊第一個 PGW（CMGA01），它沒資料時預設畫面是空的、篩選冒煙測試沒有值可用（2026-10-14）
  { pgw_name: 'CMGA01', apn_name: 'Internet', mapping_type: 'standard', is_active: true },
  { pgw_name: 'CMGA01', apn_name: 'mms', mapping_type: 'direct', is_active: true },
  { pgw_name: 'SRMGA01', apn_name: 'Internet', mapping_type: 'standard', is_active: true },
  { pgw_name: 'SRMGA01', apn_name: 'mms', mapping_type: 'internal', is_active: true },
  { pgw_name: 'SRMGA02', apn_name: 'Internet', mapping_type: 'direct', is_active: true },
  { pgw_name: 'UPFA01', apn_name: 'test.iot', mapping_type: 'direct', is_active: false },
];

import { PRIVATE_POOLS, SD_POOLS } from './seed_ipam_data.mjs'; // 探索的種子答案也照這份算

// 行網配發：pub＝外部網段、ue＝UE 網段（都是完整 CIDR）
const MAPPINGS = [
  { mapping_type: 'direct', pgw_name: 'SRMGA01', apn_name: 'Internet', pub: ['203.0.113.16/29'], ue: [] },
  { mapping_type: 'standard', pgw_name: 'SRMGA01', apn_name: 'Internet', pub: ['198.51.100.252/30'], ue: ['100.65.0.240/28'] },
  { mapping_type: 'internal', pgw_name: 'SRMGA01', apn_name: 'mms', pub: [], ue: ['100.65.1.240/28'] },
];

// ───────── API ─────────

const P = { pace: 1500 }; // IPAM 後端容易限流
// 配發所在的 Pool 被停用時，配發會從列表消失、「已存在」判斷抓不到（2026-10-15 查明 GCN 那筆就是這樣）：後端回「已有有效配發」就當作已存在
const post = async (url, body) => { const r = await call('POST', url, body, P); return { ...r, 已有: /active_allocation_conflict/i.test(JSON.stringify(r.j) + r.t) }; };
const textOf = async (url) => JSON.stringify(await read(url, P));

// ───────── 0. 代碼表 ─────────
// 代碼表沒載入時新增 Pool 後端回 invalid_department，會灌到一半才失敗（2026-10-28）。
// 代碼表由 scripts/seed/seed_syscode.mjs 補（使用者 10-29 改：照 .90 的值，重置後不用找開發）；沒有就一筆都不建、結束碼 2
const roots = await list('/assetsmanagerapi/syscodes/?sys_table=ipam_subnet&parent__isnull=true&size=200', P);
if (!roots.some((r) => r.code === 'SOURCE_FIXED')) await 停('代碼表沒載入（ipam_subnet 沒有 SOURCE_FIXED），一筆都不建。先跑 node scripts/seed/seed_syscode.mjs --apply');

// ───────── 1. Pool ─────────
console.log('\n【1】TWNIC Pool');
const poolList = async () => {
  const all = [];
  for (const t of ['Fixed', 'Mobile']) for (const v of ['ipv4', 'ipv6']) all.push(...await list(`/ipamapi/ipam/public-ip-pools/?pool_type=${t}&ip_version=${v}&page=1&size=200`, P));
  return all;
};
let pools = await poolList();
for (const pl of POOLS) {
  await ensure(`${pl.pool_type} ${pl.subnet}/${pl.cidr}${pl.enabled ? '' : '（停用）'}`,
    pools.some((x) => x.subnet === pl.subnet && x.cidr === pl.cidr),
    () => post('/ipamapi/ipam/public-ip-pools/', { ...pl, twnic_request_no: '', registered_at: TODAY }));
}
pools = DRY ? pools : await poolList();
const poolId = (subnet) => pools.find((x) => x.subnet === subnet)?.id;

// 啟用狀態也要校正：深層探索會點卡片的「編輯」切掉啟用開關（2026-10-15 把「配滿的 Pool」停用了，
// 它底下的配發因此從列表消失），只檢查「存不存在」補不回來
for (const pl of POOLS) {
  const cur = pools.find((x) => x.subnet === pl.subnet && x.cidr === pl.cidr);
  if (!cur || cur.enabled === pl.enabled) continue;
  if (DRY) { console.log(`  ＊ 會校正啟用狀態：${pl.subnet}/${pl.cidr} → ${pl.enabled ? '啟用' : '停用'}`); continue; }
  const r = await call('PATCH', `/ipamapi/ipam/public-ip-pools/${cur.id}/`, { enabled: pl.enabled }, P);
  console.log(`  ＊ 校正啟用狀態：${pl.subnet}/${pl.cidr} → ${pl.enabled ? '啟用' : '停用'}（${r.s}）`);
}

// ───────── 2. 固網配發 ─────────
console.log('\n【2】固定網路配發');
const allocText = await textOf('/ipamapi/ipam/public-ip-customer-allocations/?is_system_generated=false&status_in=allocated,reserved&show_all_levels=true&page=1&size=500');
for (const a of ALLOCATIONS) {
  await ensure(`${a.net}/${a.cidr}（${a.status === 'reserved' ? '規劃' : '配發'}、${a.service_type}/${a.sub_type}、業務類型 ${a.target}）`,
    allocText.includes(`"${a.net}/${a.cidr}"`) || allocText.includes(`"network_address":"${a.net}"`),
    async () => {
      const id = poolId(a.pool);
      if (!id) return { s: 0, t: `找不到 Pool ${a.pool}` };
      return post('/ipamapi/ipam/public-ip-customer-allocations/combo-batch/', {
        region: a.region, service_type: a.service_type, sub_type: a.sub_type, status: a.status,
        allocation_target_type: a.target, allocation_target_name: a.name, allocation_target_contact: 'qa@example.com',
        description: `QA-IPAM種子-${a.name}`, demands: [{ public_ip_pool_id: id, segments: [{ network_address: a.net, cidr: a.cidr }] }],
      });
    });
}

// ───────── 2b. Loopback&WAN服務 ─────────
// 11-20 使用者同意補：篩選種子精確在 IPAM固網LoopbackWAN服務 找不到種子。掛在上面 QA-Loopback來源（203.0.113.32/28、sub_type Loopback）底下
console.log('\n【2b】Loopback&WAN服務');
{
  const LB = { start_ip: '203.0.113.33', quantity: 2, region: '內湖', usage_memo: 'QA-IPAM種子 Loopback', description: 'QA-IPAM種子-Loopback' };
  const findSrc = (o) => { if (!o || typeof o !== 'object') return null; if (o.id && JSON.stringify(o).includes('"203.0.113.32"') && !Array.isArray(o) && Object.values(o).includes('203.0.113.32')) return o.id; for (const v of Object.values(o)) { const r = findSrc(v); if (r) return r; } return null; };
  const lbText = await textOf('/ipamapi/ipam/fixed-network-loopbacks/?status=done&page=1&size=200');
  await ensure(`Loopback ${LB.start_ip} ×${LB.quantity}（來源 203.0.113.32/28）`,
    lbText.includes(`"${LB.start_ip}"`),
    async () => {
      const all = await read('/ipamapi/ipam/public-ip-customer-allocations/?is_system_generated=false&status_in=allocated,reserved&show_all_levels=true&page=1&size=500', P);
      const id = findSrc(all);
      if (!id) return { s: 0, t: '找不到來源配發 203.0.113.32/28（QA-Loopback來源）' };
      return post('/ipamapi/ipam/fixed-network-loopbacks/', { source_allocation_id: id, ...LB });
    });
  // WAN：掛在 QA-WAN來源（203.0.113.48/28、sub_type WAN）；/30 甲乙兩端
  const WAN = { network_address: '203.0.113.48', prefix: 30, region: '中和', a_end_ip: '203.0.113.49', a_end_prefix: 30, a_end_device: 'QA-SEED-A端', b_end_ip: '203.0.113.50', b_end_prefix: 30, b_end_device: 'QA-SEED-B端', usage_memo: 'QA-IPAM種子 WAN', description: 'QA-IPAM種子-WAN' };
  const findWanSrc = (o) => { if (!o || typeof o !== 'object') return null; if (!Array.isArray(o) && o.id && Object.values(o).includes('203.0.113.48')) return o.id; for (const v of Object.values(o)) { const r = findWanSrc(v); if (r) return r; } return null; };
  const wanText = await textOf('/ipamapi/ipam/fixed-network-wans/?status=done&page=1&size=200');
  await ensure(`WAN ${WAN.network_address}/${WAN.prefix}（來源 203.0.113.48/28）`,
    wanText.includes(`"${WAN.a_end_ip}"`),
    async () => {
      const all = await read('/ipamapi/ipam/public-ip-customer-allocations/?is_system_generated=false&status_in=allocated,reserved&show_all_levels=true&page=1&size=500', P);
      const id = findWanSrc(all);
      if (!id) return { s: 0, t: '找不到來源配發 203.0.113.48/28（QA-WAN來源）' };
      return post('/ipamapi/ipam/fixed-network-wans/', { source_allocation_id: id, ...WAN });
    });
}

// ───────── 3. PGW／APN ─────────
console.log('\n【3】PGW管理');
const cfgCache = {};
for (const c of PGW_CONFIGS) {
  cfgCache[c.pgw_name] ??= await list(`/ipamapi/ipam/common-configs/?pgw_name=${c.pgw_name}`, P);
  await ensure(`${c.pgw_name}＋${c.apn_name}（${c.mapping_type}${c.is_active ? '' : '、停用'}）`,
    cfgCache[c.pgw_name].some((x) => x.apn_name === c.apn_name),
    () => post('/ipamapi/ipam/common-configs/', { ...c, radius_1st: '', radius_2nd: '', vas_aaa_name: '', vas_up_name: '', aaa_loopback: '' }));
}

// ───────── 4. Private Pool ─────────
console.log('\n【4】IP Pool管理 › Private Pool');
for (const pp of PRIVATE_POOLS) {
  const prev = await textOf(`/ipamapi/ipam/mappings/private-ip-pool-preview/?ip_table_name=${encodeURIComponent(pp.ip_table_name)}`);
  await ensure(`${pp.ip_table_name} ${pp.start_subnet}/${pp.cidr}`,
    prev.includes(`${pp.start_subnet}/${pp.cidr}`),
    () => post('/ipamapi/ipam/private-ip-pools/auto-split/', { ...pp, segment_count: '1', ip_version: 'ipv4', enabled: true }));
}

// ───────── 5. SD 私有網路配發 ─────────
console.log('\n【5】SD 私有網路配發');
for (const sd of SD_POOLS) {
  const list = await textOf(`/ipamapi/ipam_internal/internal-service-pools/?page=1&size=200&department_code=${encodeURIComponent(sd.department_code)}`);
  await ensure(`${sd.department_code} ${sd.start_subnet}/${sd.cidr}`,
    list.includes(sd.start_subnet),
    () => post('/ipamapi/ipam_internal/internal-service-pools/auto-split/', { department_code: [sd.department_code], start_subnet: sd.start_subnet, cidr: sd.cidr, segment_count: '1', remark: sd.remark }));
}

// ───────── 6. 行網配發 ─────────
console.log('\n【6】行動網路配發');
const mapText = await textOf('/ipamapi/ipam/mappings/?status_in=plan,done&page=1&size=500');
for (const m of MAPPINGS) {
  const key = [...m.pub, ...m.ue][0];
  await ensure(`${m.mapping_type} ${m.pgw_name}＋${m.apn_name}：外部 ${m.pub.join(',') || '—'}、UE ${m.ue.join(',') || '—'}`,
    mapText.includes(key),
    () => post('/ipamapi/ipam/mappings/batch_create/', {
      mapping_type: m.mapping_type, ip_table_name: 'MQN_IP-table', ne_location: 'MQN', pgw_name: m.pgw_name, apn_name: m.apn_name,
      ip_version: 'ipv4', public_ip_array: m.pub, private_ip_array: m.ue, description: 'QA-IPAM種子', status: 'done',
    }));
}

finish();
