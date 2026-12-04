// IPAM（固網＋行網）› 業務流程 API 版的共用工具。畫面版在 _flow/IPAM固網流程.spec.ts、IPAM行網流程.spec.ts。
//
// 跟 _api/資產管理/_lib.ts 同一套做法：
//   - 在頁面裡用 fetch 打（trace 才錄得到請求／回應內容，出錯時當證據）
//   - 登入用 Node 的 fetch 換 token（fixtures 會把頁面送出的登入帳密改寫成 .env 的 admin）
// IPAM 特有：後端限流門檻很低（2026-10-14 實測），每次請求先隔 1.5 秒，回 429／throttled 就照它說的秒數等完再試
// （同 scripts/seed/seed_ipam.mjs）。這是應付限流，不是等畫面。
// 請求格式：scripts/seed/seed_ipam.mjs（前端實際送的）＋ API 文件 state/materials/2026-11-03/_api-schema/ipamapi.yaml。
// 資料：種子見 系統知識/業務流程/IPAM.md 第 1 節；自己建的備註一律 QA-API- 開頭，測完釋回／刪除。
import { type Page } from '@playwright/test';

export const BASE = (process.env.TEST_BASE_URL ?? '').replace(/\/$/, '');
const ADMIN = process.env.TEST_USERNAME ?? 'admin';
const ADMIN_PW = process.env.TEST_PASSWORD ?? '';
export const IP = '/ipamapi/ipam/';
export const mark = (tag: string) => `QA-API-${tag}-${Date.now().toString().slice(-6)}`;
export const rows = (j: any): any[] => (Array.isArray(j) ? j : j?.results ?? []);

export type Res = { status: number; json: any; text: string };

let token = '';
async function tokenOf(): Promise<string> {
  if (!token) {
    const r = await fetch(`${BASE}/esmanageapi/auth/login/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: ADMIN, password: ADMIN_PW, auth_type: 'local', ldap_set: null }),
    });
    token = (await r.json().catch(() => ({}))).access_token;
    if (!token) throw new Error(`${ADMIN} 登入失敗（HTTP ${r.status}）`);
  }
  return token;
}

export class Ipam {
  private constructor(private page: Page, private tok: string) {}

  /** 頁面要先在受測系統的網域上，fetch 才是同源、才會錄進 trace */
  static async as(page: Page): Promise<Ipam> {
    // 準備資料用的導頁：fixtures.ts 看畫面模式不因此把瀏覽器叫出來（11-20）
    if (!page.url().startsWith(BASE)) await page.goto('/ipamFixed/', { waitUntil: 'commit', qaPrep: true } as any);
    return new Ipam(page, await tokenOf());
  }

  async call(method: string, path: string, body?: unknown): Promise<Res> {
    for (let i = 0; i < 5; i++) {
      const r = await this.page.evaluate(
        async ({ method, url, body, tok }) => {
          await new Promise((ok) => setTimeout(ok, 1500));
          const res = await fetch(url, {
            method,
            // X-QA-API-Test：tests/fixtures.ts 的 API 監控看到就跳過（狀態碼由測試自己斷言）
            headers: { Authorization: 'Basic ' + tok, 'content-type': 'application/json', Accept: 'application/json', 'X-QA-API-Test': '1' },
            body: body === undefined ? undefined : JSON.stringify(body),
          });
          return { status: res.status, text: await res.text() };
        },
        { method, url: path, body, tok: this.tok },
      );
      if (r.status === 429 || /throttled/i.test(r.text)) {
        const 秒 = Number(r.text.match(/available in (\d+) seconds/)?.[1] ?? 60);
        await this.page.waitForTimeout((秒 + 2) * 1000); // 後端限流：照它說的秒數等
        continue;
      }
      let json: any = null;
      try { json = JSON.parse(r.text); } catch {}
      return { status: r.status, json, text: r.text.slice(0, 2000) };
    }
    throw new Error(`後端一直限流：${method} ${path}`);
  }
  get(p: string) { return this.call('GET', p); }
  post(p: string, body: unknown) { return this.call('POST', p, body); }

  // ── 固網 Pool ──
  async pools(type: 'Fixed' | 'Mobile' = 'Fixed', v: 'ipv4' | 'ipv6' = 'ipv4') {
    return rows((await this.get(`${IP}public-ip-pools/?pool_type=${type}&ip_version=${v}&page=1&size=200`)).json);
  }
  async pool(subnet: string, cidr: number, v: 'ipv4' | 'ipv6' = 'ipv4') {
    return (await this.pools('Fixed', v)).find((x) => x.subnet === subnet && x.cidr === cidr);
  }
  newPool(subnet: string, cidr: number, description: string, v: 'ipv4' | 'ipv6' = 'ipv4') {
    return this.post(`${IP}public-ip-pools/`, {
      pool_type: 'Fixed', department: 'TFN', ip_version: v, subnet, cidr, enabled: true, description,
      twnic_request_no: '', registered_at: new Date().toLocaleDateString('sv-SE'),
    });
  }

  // ── 固網配發 ──
  /** 根網段底下還能配的 /cidr（預設只回可用的推薦） */
  async available(root: string, cidr: number, v: 'ipv4' | 'ipv6' = 'ipv4'): Promise<string[]> {
    const r = await this.get(`${IP}public-ip-customer-allocations/preview-available-subnets/?root_subnet=${encodeURIComponent(root)}&cidr=${cidr}&ip_version=${v}&limit=1000`);
    return rows(r.json).filter((x) => x.is_available).map((x) => `${x.network_address}/${x.cidr}`);
  }
  /** 沒指定根網段：所有啟用中的 Pool 能配出的 /cidr（新增配發「遞進式推薦」那類清單） */
  async availableAll(cidr: number, v: 'ipv4' | 'ipv6' = 'ipv4'): Promise<string[]> {
    const r = await this.get(`${IP}public-ip-customer-allocations/calculate-available-subnets/?cidr=${cidr}&ip_version=${v}&pool_type=Fixed&size=1000&page=1`);
    return rows(r.json).flatMap((x) => (x.subnets_included?.length ? x.subnets_included : [x])).map((x: any) => x.subnet ?? `${x.network_address}/${x.cidr}`);
  }
  /** 建一筆固網配發（combo-batch）；回傳後端建立的那一筆（找不到就 undefined） */
  async allocate(poolId: number, seg: string, name: string, opt: { status?: 'allocated' | 'reserved'; sub_type?: string; target?: 'fixed' | 'mobile' } = {}) {
    const [network_address, cidr] = seg.split('/');
    const r = await this.post(`${IP}public-ip-customer-allocations/combo-batch/`, {
      region: '內湖', service_type: 'IA', sub_type: opt.sub_type ?? 'Test', status: opt.status ?? 'allocated',
      allocation_target_type: opt.target ?? 'fixed', allocation_target_name: name, allocation_target_contact: 'qa@example.com',
      description: name, demands: [{ public_ip_pool_id: poolId, segments: [{ network_address, cidr: Number(cidr) }] }],
    });
    return { res: r, row: r.status < 300 ? await this.allocation(seg) : undefined };
  }
  /** 有效（allocated／reserved）的那筆配發 */
  async allocation(seg: string, v: 'ipv4' | 'ipv6' = 'ipv4') {
    const [net, cidr] = seg.split('/');
    const list = rows((await this.get(`${IP}public-ip-customer-allocations/?status_in=allocated,reserved&show_all_levels=true&ip_version=${v}&page=1&size=500`)).json);
    return list.find((x) => x.network_address === net && String(x.cidr) === cidr);
  }
  release(id: number, reason: string) { return this.post(`${IP}public-ip-customer-allocations/${id}/release/`, { release_reason: reason }); }
  /** 清理用：自己這段還有效就釋回 */
  async releaseSeg(seg: string, v: 'ipv4' | 'ipv6' = 'ipv4') {
    const a = await this.allocation(seg, v);
    if (a) await this.release(a.id, 'QA-API-清理');
  }
  /** 清理用：備註是 prefix 開頭、還有效的配發全部釋回（上次殘留） */
  async releaseMine(prefix: string, v: 'ipv4' | 'ipv6' = 'ipv4') {
    const list = rows((await this.get(`${IP}public-ip-customer-allocations/?status_in=allocated,reserved&show_all_levels=true&ip_version=${v}&page=1&size=500`)).json);
    for (const a of list.filter((x) => String(x.description ?? '').startsWith(prefix))) await this.release(a.id, 'QA-API-清理');
  }

  // ── 變更歷程（固網、行網共用 lifecycle-history）──
  /** domain：public_ip_pool／public_ip_allocation／mapping …；新的在前 */
  async history(domain: string, targetId: number) {
    return rows((await this.get(`${IP}lifecycle-history/?domain_type=${domain}&target_id=${targetId}&page=1&size=50`)).json);
  }

  // ── Loopback（來源＝子類別 Loopback 的固網配發）──
  /** 來源配發底下還能當 start_ip 的 IP（畫面「可配 %」的分子） */
  async loopbackFree(sourceId: number): Promise<string[]> {
    return rows((await this.get(`${IP}public-ip-customer-allocations/${sourceId}/preview-loopback-ip-grid/?page=1&size=256`)).json)
      .filter((x) => x.status === 'available').map((x) => x.ip);
  }
  newLoopback(sourceId: number, startIp: string, memo: string) {
    return this.post(`${IP}fixed-network-loopbacks/`, { source_allocation_id: sourceId, start_ip: startIp, quantity: 1, region: '全區', usage_memo: memo, description: memo });
  }
  async loopbacks(memo: string) {
    return rows((await this.get(`${IP}fixed-network-loopbacks/?status=done&keyword=${encodeURIComponent(memo)}&page=1&size=100`)).json);
  }
  cancelLoopback(id: number) { return this.post(`${IP}fixed-network-loopbacks/${id}/cancel/`, {}); }

  // ── 行網 ──
  async mobilePoolUsed(net: string): Promise<number | undefined> {
    return rows((await this.get('/ipamapi/ipam_mobile/public-ip-pool/ipv4/?page=1&size=200')).json).find((x) => x.network_address === net)?.allocated_ips;
  }
  /** 行網 Private Pool（IP-Table 底下的一段）已用 IP */
  async privatePoolUsed(subnet: string, table = 'MQN_IP-table'): Promise<number | undefined> {
    return rows((await this.get(`/ipamapi/ipam_mobile/private-ip-pool/ipv4/${encodeURIComponent(table)}/?page=1&size=200`)).json).find((x) => x.subnet === subnet)?.allocate_ips;
  }
  /** 有效（不是 retired／released）的行網配發 */
  async mappings(seg: string) {
    return rows((await this.get(`${IP}mappings/?page=1&size=500`)).json).filter((x) => JSON.stringify(x).includes(seg) && !['released', 'retired'].includes(x.status));
  }
  retire(id: number, remark: string) { return this.post(`${IP}mappings/${id}/retired/`, { remark }); }
  newMapping(type: 'direct' | 'standard' | 'internal', pgw: string, apn: string, pub: string[], ue: string[], description: string) {
    return this.post(`${IP}mappings/batch_create/`, {
      mapping_type: type, ip_table_name: 'MQN_IP-table', ne_location: 'MQN', pgw_name: pgw, apn_name: apn,
      ip_version: 'ipv4', public_ip_array: pub, private_ip_array: ue, description, status: 'done',
    });
  }
}

// ── P24 批次刪除（11-13）：Private Pool、SD 列表 ──
export const PRIV_LIST = '/ipamapi/ipam_mobile/private-ip-pool/ipv4/MQN_IP-table/?page=1&size=200';
export const SD_LIST = `/ipamapi/ipam_internal/internal-service-pools/?page=1&size=200&department_code=${encodeURIComponent('IP網路部')}`;
/** 批次刪除用的網段（種子沒用到）：Private 100.91.<i>.0/24、SD 100.92.<i>.0/24 */
export const P24 = {
  privPrefix: '100.91.', sdPrefix: '100.92.',
  priv: (i: number) => `100.91.${i}.0`, sd: (i: number) => `100.92.${i}.0`,
  privBody: { ip_table_name: 'MQN_IP-table', ue_location: 'MQN', start_subnet: '100.91.0.0', cidr: '24', description: 'QA-FLOW-P24', segment_count: '3', ip_version: 'ipv4', enabled: true },
  sdBody: { department_code: ['IP網路部'], start_subnet: '100.92.0.0', cidr: 24, segment_count: 3, remark: 'QA-FLOW-P24' },
};

// ── P18／P19 畫面版（11-20）：UE 要全新的 Private Pool（業務規則問題 #13），每支自己建一段 /24、測完刪 ──
/** P18 用 100.93.0.0/24、P19 用 100.93.1.0/24；UE 段＝那段的 .224/28 */
export const P1819 = {
  priv: (i: 0 | 1) => `100.93.${i}.0`,
  ue: (i: 0 | 1) => `100.93.${i}.224/28`,
};
