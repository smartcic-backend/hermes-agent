// 流程：IP回收：預回收｜代號：F09｜頁面：IP回收申請
// 資產管理 › IP 鎖（locked／locked_by）：申請單鎖住 IP 後，其他動作擋不擋、鎖什麼時候解開。
// 規則來源：系統知識/業務流程/資產管理.md「3.5 鎖的規則」（使用者 11-03 確認），斷言寫正確行為（架構 §9）：
//   - 被鎖的 IP 再送變更、回收、預回收：擋（4xx），訊息帶鎖住它的單號
//   - 管理者直接變更負責人、直接回收：擋，訊息帶單號（使用者 11-03 晚改，以現在系統行為為準）
//   - 改明細、批次變更、清除使用：擋
//   - 一張單多顆、其中一顆被鎖：整張擋，其他顆也不送
//   - 配發申請中又被管理者直接指派：擋（N6）
// 失敗＝系統跟規則不符。改明細／批次變更沒擋＝可接受、列優化（test.fail）。
// 會改資料：種子網段 192.0.2.0/24 的 IP；網段情境用 198.51.100.0/24 自建自刪。每支測完抽單＋直接回收還原。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, OTHER, mark, type Res } from './_lib';

const out = (id: string, what: string, r: Res | string, extra = '') => {
  const s = typeof r === 'string' ? r : `HTTP ${r.status} ${r.text.replace(/\s+/g, ' ').slice(0, 180)}`;
  test.info().annotations.push({ type: '結果', description: `${id}｜${what}｜${s}${extra ? '｜' + extra : ''}` });
  console.log(`RESULT|${id}|${what}|${s}|${extra}`);
};
const lockOf = async (api: Api, ip: string) => { const r = await api.ip(ip); return `locked=${r.locked} locked_by=${r.locked_by ?? ''} allotted=${r.allotted} 一級=${r.firstipuserlink__username__username ?? ''} hostname=${r.hostname ?? ''}`; };
const blocked = (r: Res, what: string, code?: string) => {
  expect.soft(r.status, `${what} 應該被擋，卻回 ${r.status}：${r.text.slice(0, 200)}`).toBeGreaterThanOrEqual(400);
  expect.soft(r.status, `${what} 回 500：${r.text.slice(0, 200)}`).toBeLessThan(500);
  if (code && r.status >= 400) expect.soft(r.text, `${what} 被擋的訊息要帶鎖住它的單號 ${code}`).toContain(code);
};

let api: Api;
const codes: [string, string][] = [];
const ips: string[] = [];

async function allocated(n = 1) {
  const got = await api.freeIps(n);
  const r = await api.allocate(got, ADMIN);
  expect(r.status, r.text).toBe(201);
  ips.push(...got);
  return got;
}
async function swap(ip: string, tag: string) {
  const c = await api.newSwap(ip, ADMIN, OTHER, mark(tag));
  expect(c.status, c.text).toBe(201);
  codes.push([c.json.SwapCode, PATH.變更申請]);
  return c.json.SwapCode as string;
}
async function revoke(ipList: string[], tag: string, pre = false) {
  const body: any = { RevokeReason: mark(tag), ApplyBy: ADMIN, ApproveBy: '', RevokeIPs: ipList, pre_revoke_mode: pre };
  if (pre) body.pre_revoke_time = new Date(Date.now() + 7 * 86400e3).toISOString();
  const c = await api.post(`${AM}ip-revoke/`, body, PATH.回收申請);
  if (c.status === 201) codes.push([c.json.RevokeCode, PATH.回收申請]);
  return c;
}

// 三種會上鎖的申請單
const LOCKS = {
  負責人變更: async (ip: string) => swap(ip, '鎖-變更'),
  立即回收: async (ip: string) => { const c = await revoke([ip], '鎖-立即回收'); expect(c.status, c.text).toBe(201); return c.json.RevokeCode as string; },
  預回收: async (ip: string) => { const c = await revoke([ip], '鎖-預回收', true); expect(c.status, c.text).toBe(201); return c.json.RevokeCode as string; },
} as const;
const docStatus = async (code: string) => (code.startsWith('S') ? (await api.swapDoc(code)).json?.SwapStatus : (await api.revokeDoc(code)).json?.RevokeStatus);

/** 指派一顆 IP、送一張會上鎖的單，確認真的鎖住了 */
async function lockedIp(kind: keyof typeof LOCKS) {
  const [ip] = await allocated();
  const code = await LOCKS[kind](ip);
  const row = await api.ip(ip);
  out('前置', `${kind} ${code} 後 ${ip}`, await lockOf(api, ip));
  expect(row.locked, `送出${kind}後 ${ip} 應該被鎖`).toBe(true);
  expect(row.locked_by, `${ip} 應該被 ${code} 鎖住`).toBe(code);
  return { ip, code, row };
}

test.beforeEach(async ({ page }) => { api = await Api.as(page); codes.length = 0; ips.length = 0; });
test.afterEach(async () => {
  for (const [c, p] of codes) await api.draw(c, p);
  if (ips.length) await api.easyRevoke(ips);
});

for (const kind of Object.keys(LOCKS) as (keyof typeof LOCKS)[]) {
  test.describe(`${kind}申請中（IP 被鎖）`, () => {
    test('再送變更、回收、預回收：都擋，訊息帶單號', async () => {
      test.setTimeout(180_000);
      const { ip, code } = await lockedIp(kind);
      const r1 = await api.newSwap(ip, ADMIN, OTHER, mark('鎖-再送一級'));
      if (r1.status === 201) codes.push([r1.json.SwapCode, PATH.變更申請]);
      blocked(r1, '再送一級負責人變更', code);
      const r2 = await api.newSwap(ip, '', OTHER, mark('鎖-再送二級'), 'second');
      if (r2.status === 201) codes.push([r2.json.SwapCode, PATH.變更申請]);
      blocked(r2, '再送二級負責人變更', code);
      blocked(await revoke([ip], '鎖-再送立即'), '再送立即回收', code);
      blocked(await revoke([ip], '鎖-再送預回收', true), '再送預回收', code);
      expect((await api.ip(ip)).locked_by, '被擋之後鎖還是原本那張').toBe(code);
    });

    // 使用者 11-03 晚：管理者直接變更、直接回收碰到被鎖的 IP 要擋（以現在系統行為為準）
    test('管理者直接變更負責人：擋，訊息帶單號，一級維運不變', async () => {
      const { ip, code } = await lockedIp(kind);
      const r = await api.post(`${AM}admin-swap/easy-admin-swap/`, { custom_reason: mark('鎖-直接變更'), SwapDetail: [{ SwapTarget: ip, SwapFrom: ADMIN, SwapTo: OTHER, SwapRole: 'first' }] }, PATH.指派回收);
      out('結果', '管理者直接變更', r, await lockOf(api, ip));
      blocked(r, '鎖住時管理者直接變更負責人', code);
      const row = await api.ip(ip);
      expect.soft(row.firstipuserlink__username__username, '被擋時一級維運不應該變').toBe(ADMIN);
      expect.soft(row.locked_by, '被擋時鎖還是原本那張').toBe(code);
      expect.soft(await docStatus(code), `原單 ${code} 應該還在申請中`).toBe('apply');
    });

    test('管理者直接回收：擋，訊息帶單號，IP 仍已配發', async () => {
      const { ip, code } = await lockedIp(kind);
      const r = await api.post(`${AM}revoke/easy-revoke/`, { ips: [ip], custom_reason: mark('鎖-直接回收') }, PATH.指派回收);
      out('結果', '管理者直接回收', r, await lockOf(api, ip));
      blocked(r, '鎖住時管理者直接回收', code);
      const row = await api.ip(ip);
      expect.soft(row.allotted, '被擋時 IP 應該仍已配發').toBe(true);
      expect.soft(row.locked_by, '被擋時鎖還是原本那張').toBe(code);
      expect.soft(await docStatus(code), `原單 ${code} 應該還在申請中`).toBe('apply');
    });

    test('改明細（PATCH apply-detail）：擋，Hostname 不變', async () => {
    test.fail(true, '使用者 11-03：鎖住時還能改明細可接受，列為優化（Notion「鎖定中仍可改明細繞過鎖」類型＝優化）。系統改成會擋時這支會變紅→拿掉這行');
      const { ip, row } = await lockedIp(kind);
      const h = 'QA-LOCK-' + Date.now().toString().slice(-5);
      const r = await api.call('PATCH', `${AM}apply-detail/${row.ip_apply_detail_id}/`, { Hostname: h, Location: '', FunctionName: '', FunctionDescript: '', OsType: '', DeviceType: false, is_antivirus: false, Antivirus: '' }, PATH.明細變更);
      out('結果', '改明細', r, await lockOf(api, ip));
      blocked(r, '鎖住時改明細');
      expect.soft((await api.ip(ip)).hostname, '鎖住時 Hostname 不應該被改掉').toBe(row.hostname);
    });

    test('批次變更（bulk-update）：擋，Hostname 不變', async () => {
    test.fail(true, '使用者 11-03：鎖住時還能改明細可接受，列為優化（Notion「鎖定中仍可改明細繞過鎖」類型＝優化）。系統改成會擋時這支會變紅→拿掉這行');
      const { ip, row } = await lockedIp(kind);
      const KEYS = ['IPDesc', 'SwitchPort', 'SwitchPortDesc', 'SwitchPortAdminDesc', 'Hostname', 'Location', 'FunctionName', 'FunctionDescript', 'OsType', 'DeviceType', 'Department', 'AdminName', 'SecondAdminName', 'ApplyNotes', 'IPAddress', 'Mask', 'Gateway', 'IPType', 'ServiceType', 'Antivirus', 'is_antivirus'];
      const item = { id: row.ip_apply_detail_id, ...Object.fromEntries(KEYS.map((k) => [k, row[`applydetail__${k}`] ?? ''])), Hostname: 'QA-LOCKBULK-' + Date.now().toString().slice(-5) };
      const r = await api.post(`${AM}apply-details/bulk-update/`, [item], PATH.批次變更);
      out('結果', '批次變更', r, await lockOf(api, ip));
      // 這支 API 不管成功與否都回 200 {"detail":"update already."}，只能看資料有沒有真的被改
      expect((await api.ip(ip)).hostname, '鎖住時 Hostname 不應該被改掉').toBe(row.hostname);
    });

    test('清除使用（clear-used）：擋', async () => {
    test.fail(true, '使用者 11-03：只有直接打 API 才會發生（畫面按鈕是灰的），列優化（Notion「IP被鎖住時API仍可清除使用」）。系統改成會擋時這支會變紅→拿掉這行');
      const { ip } = await lockedIp(kind);
      const r = await api.post(`${AM}network-ip-status-update/clear-used/`, { ips: [ip] }, PATH.指派回收);
      out('結果', '清除使用', r, await lockOf(api, ip));
      blocked(r, '鎖住時清除使用');
    });
  });
}

test('一張單多顆、其中一顆被鎖：整張擋，另一顆也不送', async () => {
  test.setTimeout(180_000);
  const [a, b] = await allocated(2);
  const code = await swap(a, '鎖-多顆先鎖A');
  const s = await api.post(`${AM}ip-admin-swap/`, { SwapReason: mark('鎖-多顆變更'), ApplyBy: ADMIN, ApproveBy: '', SwapDetail: [a, b].map((ip) => ({ SwapTarget: ip, SwapFrom: ADMIN, SwapTo: OTHER, SwapRole: 'first' })) }, PATH.變更申請);
  if (s.status === 201) codes.push([s.json.SwapCode, PATH.變更申請]);
  out('結果', `負責人變更 A(${a} 已鎖)+B(${b})`, s, `B: ${await lockOf(api, b)}`);
  blocked(s, '一次送 A(已鎖)+B 的負責人變更', code);
  expect.soft((await api.ip(b)).locked, '整張被擋時 B 不應該被鎖').toBe(false);
  const r = await revoke([a, b], '鎖-多顆回收');
  out('結果', '立即回收 A(已鎖)+B', r, `B: ${await lockOf(api, b)}`);
  blocked(r, '一次送 A(已鎖)+B 的立即回收', code);
  expect.soft((await api.ip(b)).locked, '整張被擋時 B 不應該被鎖').toBe(false);
});

test('鎖什麼時候解開：退回、抽單後解鎖；申請中的單不能刪', async () => {
  test.setTimeout(180_000);
  const [a, b, c] = await allocated(3);
  const c1 = await swap(a, '鎖-退回');
  await api.cancel(c1, 'QA-退回', PATH.變更核可);
  out('結果', '變更單退回後', await lockOf(api, a));
  expect.soft((await api.ip(a)).locked, '變更單退回後應該解鎖').toBe(false);
  const c2 = await swap(b, '鎖-抽單');
  await api.draw(c2, PATH.變更申請);
  out('結果', '變更單抽單後', await lockOf(api, b));
  expect.soft((await api.ip(b)).locked, '變更單抽單後應該解鎖').toBe(false);
  const c3 = await swap(c, '鎖-刪單');
  const del = await api.call('DELETE', `${AM}ip-admin-swap/${c3}/`, undefined, PATH.變更申請);
  blocked(del, '申請中的變更單 DELETE（N1）');
  const r = await revoke([a], '鎖-回收退回');
  expect(r.status, r.text).toBe(201);
  await api.cancel(r.json.RevokeCode, 'QA-退回', PATH.回收許可);
  out('結果', '回收單退回後', await lockOf(api, a));
  expect.soft((await api.ip(a)).locked, '回收單退回後應該解鎖').toBe(false);
});

test('申請中改單把 IP 換掉：記錄舊、新 IP 的鎖（規則還沒定）', async () => {
  const [c, d] = await allocated(2);
  const code = await swap(c, '鎖-改IP');
  const doc = (await api.swapDoc(code)).json;
  const det = (doc.SwapDetail ?? []).map((x: any) => ({ ...x, SwapTarget: d }));
  const p = await api.call('PATCH', `${AM}ip-admin-swap/${code}/`, { SwapDetail: det }, PATH.變更申請);
  out('記錄', `變更單申請中把 IP 從 ${c} 改成 ${d}（PATCH）`, p, `舊 ${c}: ${await lockOf(api, c)}；新 ${d}: ${await lockOf(api, d)}`);
});

test('未配發的 IP：負責人變更、回收申請都要擋', async () => {
  test.fail(true, '已知缺陷（Notion「資產管理_IP回收申請_可以回收未配發的IP且之後無法指派」）：未配發的 IP 送立即回收回 201。斷言寫正確行為，缺陷還在＝這支綠；修好會變紅→拿掉這行（架構 §9、D22）');
  const [ip] = await api.freeIps(1);
  ips.push(ip);
  const s = await api.newSwap(ip, '', OTHER, mark('鎖-未配發變更'));
  if (s.status === 201) codes.push([s.json.SwapCode, PATH.變更申請]);
  out('結果', '未配發 IP 送負責人變更', s, await lockOf(api, ip));
  blocked(s, '對未配發 IP 送負責人變更');
  const r = await revoke([ip], '鎖-未配發回收');
  out('結果', '未配發 IP 送立即回收', r, await lockOf(api, ip));
  // 已知 bug（Notion「可以回收未配發的IP且之後無法指派」）：後端收單、IP 被鎖住，之後指派不了
  blocked(r, '對未配發 IP 送立即回收');
});

test('N6 配發申請中的 IP，管理者又直接指派：要擋', async () => {
  test.fail(true, '使用者 11-03：畫面的配發申請不能指定 IP，只有直接打 API 才會發生，列優化（Notion「配發申請中的IP管理者仍可直接指派」）。系統改成會擋時這支會變紅→拿掉這行');
  const [ip] = await api.freeIps(1);
  ips.push(ip);
  const a = await api.post(`${AM}ip-apply/`, {
    details: [{ IP: true, IPAddress: ip, Hostname: 'QA-HOST-N6', ApplyNotes: mark('N6') }],
    ApplyName: ADMIN, ApplyReason: mark('N6'), ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '',
  }, PATH.配發申請);
  expect(a.status, a.text).toBe(201);
  const code = a.json.ApplyCode as string;
  codes.push([code, PATH.配發申請]);
  const doc = (await api.applyDoc(code)).json;
  out('前置', `配發申請 ${code} 指定 ${ip}`, `單子明細 IPAddress=${doc?.details?.map((d: any) => d.IPAddress).join(',')}`, await lockOf(api, ip));
  test.skip(!doc?.details?.some((d: any) => d.IPAddress === ip), '配發申請的明細存不了指定 IP（IP 要等核可時才配），N6 的前提不成立');
  const r = await api.allocate([ip], ADMIN);
  out('結果', '配發申請中直接指派', r, await lockOf(api, ip));
  blocked(r, '配發申請中又直接指派');
});

test('網段裡有被鎖的 IP：刪網段要擋，IP 和申請單都還在', async () => {
  test.setTimeout(300_000);
  const NET = '198.51.100.0';
  const segs = async () => ((await api.get(`${AM}network-segment/?page=1&size=200`, PATH.網段管理)).json?.results ?? []).filter((x: any) => String(x.Network).startsWith('198.51.100.'));
  for (const s of await segs()) await api.call('DELETE', `${AM}network-segment/${s.id}/`, undefined, PATH.網段管理);
  const b = await api.post(`${AM}network-segment-build/run/`, { Network: NET, Description: mark('鎖-網段'), Mask: '255.255.255.0', Gateway: '198.51.100.1', DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA', keep_ips: [] }, PATH.網段管理);
  expect(b.status, b.text).toBe(200);
  await expect.poll(async () => (await api.aggRows('network-ip-status', `ip = '%198.51.100.'`)).length, { timeout: 120_000, intervals: [2000] }).toBeGreaterThan(200);
  const ip = '198.51.100.50';
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  const code = await swap(ip, '鎖-網段');
  const [seg] = await segs();
  const d = await api.call('DELETE', `${AM}network-segment/${seg.id}/`, undefined, PATH.網段管理);
  await new Promise((r) => setTimeout(r, 5000));
  const left = (await api.aggRows('network-ip-status', `ip = '${ip}'`)).length;
  out('結果', '刪除含被鎖 IP 的網段', d, `刪後 ${ip} 還在? ${left ? '在' : '不在'}；變更單 ${code}=${await docStatus(code)}`);
  blocked(d, '刪除含被鎖 IP 的網段');
  expect.soft(left, '網段被擋時 IP 應該還在').toBe(1);
  expect.soft(await docStatus(code), '網段被擋時申請單應該還在申請中').toBe('apply');
  codes.length = 0;
  await api.draw(code, PATH.變更申請);
  if (left) await api.easyRevoke([ip]);
  for (const s of await segs()) await api.call('DELETE', `${AM}network-segment/${s.id}/`, undefined, PATH.網段管理);
});
