// 流程：各項表單分析跟著變｜代號：F24｜頁面：各項表單分析
// 流程：統計頁跟著變｜代號：F32｜頁面：作業系統部門分析、部門資產統計、資產使用率
// 資產管理 › 統計類跟著業務動作變（F24 各項表單分析、F32 統計頁）：後端 API
// 規格：系統知識/業務流程/資產管理.md F24、F32。F27、F29 的 API 版在 06_盤點.api.spec.ts。
// 統計只看「做之前、之後」的差值，不斷言絕對數字（資料量隨環境變）。跑的時候拿著資產管理鎖，別的業務流程不會同時寫。
// 〔實測 11-05 probe〕各項表單分析 打 POST data-utils/agg-query/（search_source＝ipapply／ipadminswap／iprevoke，
//   aggregation_operate_columns＝狀態欄、value_count）；狀態值：配發 allotment＝申請中、approve＝已通過；變更、回收 apply＝申請中。
import { test, expect } from '@playwright/test';
import { Api, ADMIN, OTHER, PATH, AM, mark } from './_lib';

const 分析API = '/assetsmanagerapi/data-utils/agg-query/';
const 分析頁 = '/assetsManager/applyDashboard';
const 表單 = {
  IP配發表單: { src: 'ipapply', col: 'ApplyStatus', 申請中: 'allotment' },
  資產一級維運表單: { src: 'ipadminswap', col: 'SwapStatus', 申請中: 'apply' },
  IP回收表單: { src: 'iprevoke', col: 'RevokeStatus', 申請中: 'apply' },
} as const;
type 數字 = { 申請中: number; 已通過: number };

async function 讀分析(api: Api): Promise<Record<keyof typeof 表單, 數字>> {
  const out: any = {};
  for (const [名, f] of Object.entries(表單)) {
    const r = await api.post(分析API, { filter_syntax: '', search_source: f.src, group_by: '', aggregation_operate_columns: f.col, aggregation_syntax: 'value_count' }, 分析頁);
    expect(r.status, `各項表單分析 ${名}：${r.text}`).toBe(200);
    const n = (s: string) => (r.json as any[]).find((x) => x[f.col] === s)?.value_count ?? 0;
    out[名] = { 申請中: n(f.申請中), 已通過: n('approve') };
  }
  return out;
}

test('F24 各項表單分析：配發／變更／回收 送出後申請中 +1，核可後申請中回原值、已通過 +1', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const [ipA, ipB, ipC] = await api.freeIps(3);
  // 變更、回收要先有已配發的 IP；指派會自動產生一張已通過的配發單，所以要在讀「之前」的數字前做完
  expect((await api.allocate([ipB, ipC], ADMIN)).status).toBe(201);
  const m = mark('F24');
  const 未核可: [string, string][] = [];
  try {
    const 前 = await 讀分析(api);
    const a = await api.newApply(m);
    const s = await api.newSwap(ipB, ADMIN, OTHER, m);
    const r = await api.newRevoke([ipC], m);
    for (const x of [a, s, r]) expect(x.status, x.text).toBe(201);
    未核可.push([a.json.ApplyCode, PATH.配發申請], [s.json.SwapCode, PATH.變更申請], [r.json.RevokeCode, PATH.回收申請]);

    const 中 = await 讀分析(api);
    for (const 名 of Object.keys(表單) as (keyof typeof 表單)[]) {
      expect.soft(中[名].申請中 - 前[名].申請中, `${名} 送出後申請中要 +1`).toBe(1);
      expect.soft(中[名].已通過 - 前[名].已通過, `${名} 還沒核可，已通過不該變`).toBe(0);
    }

    expect((await api.approveApply(a.json.ApplyCode, ipA)).status).toBeLessThan(300);
    await api.waitAllotted(ipA);
    expect((await api.approveSwap(s.json.SwapCode)).status).toBeLessThan(300);
    expect((await api.approveRevoke(r.json.RevokeCode)).status).toBeLessThan(300);
    未核可.length = 0;

    await expect.poll(async () => JSON.stringify(await 讀分析(api)), { timeout: 30_000, message: '核可後各項表單分析沒跟著變' })
      .toBe(JSON.stringify(Object.fromEntries(Object.entries(前).map(([k, v]) => [k, { 申請中: v.申請中, 已通過: v.已通過 + 1 }]))));
  } finally {
    for (const [code, path] of 未核可) await api.draw(code, path).catch(() => {});
    await api.easyRevoke([ipA, ipB, ipC]).catch(() => {});
  }
});

// ───────── F32 統計頁跟著變 ─────────
// 〔實測 11-24 probe〕資料 API：主頁 Allotment＝agg-query ip-system group_by allotted,used（allotted=true 加總）；
//   部門資產統計＝GET dep-stats/assets/?dep=0（deps＋沒部門的 users 的 first_count）；資產使用率＝GET dep-stats/used/?dep=0
//   （used_count＋unused_count）；主頁作業系統圖＝agg-query ip-system group_by applydetail__OsType。
//   作業系統部門分析 只算「使用中」（ip-base used=True），流程做不出使用中的 IP（要掃描），所以作業系統只驗主頁那張圖。
// 規格限制：部門來源不清楚，只驗總數（資產管理.md F32）。
export async function 讀統計(api: Api, os: string) {
  const agg = async (body: object) => {
    const r = await api.post(`${AM}assets-inspect-data/agg-query/`, { search_source: 'ip-system', filter_syntax: '', aggregation_syntax: 'value_count', ...body }, '/AdminIndex');
    expect(r.status, `主頁 agg-query：${r.text.slice(0, 300)}`).toBe(200);
    return r.json as any[];
  };
  const dep = async (u: string, keys: string[]) => {
    const r = await api.get(`/assetsmanagerapi/dep-stats/${u}/?dep=0`, '/assetsdashboard/dep');
    expect(r.status, `dep-stats/${u}：${r.text.slice(0, 300)}`).toBe(200);
    return [...r.json.deps, ...r.json.users].reduce((s: number, x: any) => s + keys.reduce((t, k) => t + (x[k] ?? 0), 0), 0);
  };
  const allot = await agg({ group_by: 'allotted,used', aggregation_operate_columns: 'allotted' });
  const osRows = await agg({ group_by: 'applydetail__OsType', aggregation_operate_columns: 'applydetail__OsType' });
  return {
    主頁已配發: allot.filter((x) => x.allotted === true).reduce((s, x) => s + x.value_count, 0),
    部門資產統計: await dep('assets', ['first_count']),
    資產使用率: await dep('used', ['used_count', 'unused_count']),
    作業系統: osRows.find((x) => x.applydetail__OsType === os)?.value_count ?? 0,
  };
}

test('F32 統計頁：指派一顆 IP 後已配發總數 +1；改作業系統後該作業系統 +1；回收後回原值', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const os = mark('F32OS').replace(/[^A-Za-z0-9-]/g, '');
  try {
    const 前 = await 讀統計(api, os);
    expect((await api.allocate([ip], ADMIN)).status).toBe(201);
    await api.waitAllotted(ip);
    await expect.poll(async () => { const n = await 讀統計(api, os); return [n.主頁已配發 - 前.主頁已配發, n.部門資產統計 - 前.部門資產統計, n.資產使用率 - 前.資產使用率]; },
      { timeout: 30_000, message: '指派後 主頁已配發／部門資產統計／資產使用率 總數要各 +1' }).toEqual([1, 1, 1]);

    const row = await api.ip(ip);
    const body = { Hostname: row.hostname ?? '', Location: '', FunctionName: '', FunctionDescript: '', OsType: os, DeviceType: false, is_antivirus: false, Antivirus: '' };
    const r = await api.call('PATCH', `${AM}apply-detail/${row.ip_apply_detail_id}/`, body, PATH.明細變更);
    expect(r.status, r.text).toBe(200);
    await expect.poll(async () => (await 讀統計(api, os)).作業系統, { timeout: 30_000, message: `改作業系統後主頁作業系統「${os}」要 +1` }).toBe(前.作業系統 + 1);

    expect((await api.easyRevoke([ip])).status).toBeLessThan(300);
    await api.waitAllotted(ip, false);
    await expect.poll(async () => (await 讀統計(api, os)).主頁已配發, { timeout: 30_000, message: '回收後主頁已配發要回原值' }).toBe(前.主頁已配發);
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
  }
});
