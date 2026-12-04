// 資產管理 › 查詢篩選：空環境＋種子資料的「精確答案」檢查（一筆不多、一筆不少）
// 前提：先跑 node scripts/seed/seed_asset.mjs。種子網段 10.99.1.0/28 只有種子腳本會動，答案是確定的：
//   .5 .7 .8 .9 .10 .11 .12 已配發；.6 回收已核可 → 未配發
//   一級維運：admin＝.5 .7 .8 .10；qa_no_ipam＝.9（變更已核可）.11 .12
//   二級維運 qa_no_ipam：.8 .9 .10
//   申請單：配發／回收／變更 每個狀態各一張，說明以「QA-SEED」開頭
// 跟關係檢查（篩選.api）的差別：這裡能抓到「該出現卻沒出現」的資料。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, EMP } from './_lib';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// 種子單號記錄（scripts/seed/seed_asset.mjs 寫）。工作目錄會被切到這個資料夾，用絕對路徑
let rec: any = null;
try { rec = JSON.parse(readFileSync(resolve(__dirname, '../../../../state/seed_asset.json'), 'utf8')); } catch {}

const NET = '10.99.1.';
const ips = (rows: any[]) => rows.map((r) => r.ip).filter((ip: string) => ip.startsWith(NET)).sort((a: string, b: string) => Number(a.split('.')[3]) - Number(b.split('.')[3]));
const at = (...n: number[]) => n.map((x) => NET + x);

test.beforeEach(async ({ page }) => {
  const api = await Api.as(page);
  const seg = ((await api.get(`${AM}network-segment/?page=1&size=200`, PATH.網段管理)).json?.results ?? []).find((s: any) => s.Network === NET + '0');
  test.skip(!seg, `沒有種子網段 ${NET}0/28：先跑 node scripts/seed/seed_asset.mjs`);
});

test('IP資產指派/回收：配發狀態篩選', async ({ page }) => {
  const api = await Api.as(page);
  expect(ips(await api.aggRows('network-ip-status', `allotted = 'True' and ip = '%${NET}'`))).toEqual(at(5, 7, 8, 9, 10, 11, 12));
  const un = ips(await api.aggRows('network-ip-status', `allotted = 'False' and ip = '%${NET}'`));
  expect(un).toContain(NET + '6');
  for (const ip of at(5, 7, 8, 9, 10, 11, 12)) expect(un).not.toContain(ip);
});

test('IP資產指派/回收：一級維運、二級維運、Hostname 篩選', async ({ page }) => {
  const api = await Api.as(page);
  const q = async (f: string) => ips(await api.aggRows('network-ip-status', `allotted = 'True' and ip = '%${NET}' and ${f}`));
  expect(await q(`firstipuserlink__username__username = '%${ADMIN}'`)).toEqual(at(5, 7, 8, 10));
  expect(await q(`firstipuserlink__username__username = '%${EMP}'`)).toEqual(at(9, 11, 12));
  expect(await q(`secondipuserlink__username__username = '%${EMP}'`)).toEqual(at(8, 9, 10));
  expect(await q(`hostname = '%QA-SEED-HOST-1'`)).toEqual(at(10, 11, 12)); // 「包含」：-10 -11 -12
  expect(await q(`hostname = 'QA-SEED-HOST-7'`)).toEqual(at(7)); // 「完全相同」
  expect(await q(`hostname = '%不存在的主機'`)).toEqual([]);
});

test('列表總數 ＝ 統計數字（同一條件兩支 API 交叉比對）', async ({ page }) => {
  const api = await Api.as(page);
  const r = await api.post(`${AM}assets-inspect-data/agg-query/`, { search_source: 'network-ip-status', filter_syntax: `allotted = 'True' and ip = '%${NET}'`, sort: '', sort_by: 'asc', group_by: '', aggregation_syntax: 'count', aggregation_operate_columns: '' }, PATH.指派回收);
  expect(r.status, r.text).toBe(200);
  expect(r.json?.[0]?.count).toBe(7);
});

test('個人IP資產查詢：qa_no_ipam 登入只看得到自己是一級維運的', async ({ page }) => {
  const emp = await Api.as(page, EMP);
  const mine = ips(await emp.aggRows('network-ip-status', `allotted = 'True' and firstipuserlink__username__username = '%${EMP}'`, '/dcnquery/ipstatusquery'));
  expect(mine).toEqual(at(9, 11, 12));
});

for (const [kind, key, path, label, statuses] of [
  ['ip-apply', 'ApplyStatus', PATH.配發申請, '配發', ['allotment', 'draw', 'cancel']],
  ['ip-revoke', 'RevokeStatus', PATH.回收申請, '回收', ['apply', 'approve', 'draw', 'cancel']],
  ['ip-admin-swap', 'SwapStatus', PATH.變更申請, '變更', ['apply', 'approve', 'draw', 'cancel']],
] as const) {
  test(`${label}單 頁籤（狀態）篩選：每個頁籤剛好有自己那張種子單、沒有別張`, async ({ page }) => {
    const api = await Api.as(page);
    const reasonKey = kind === 'ip-apply' ? 'ApplyReason' : kind === 'ip-revoke' ? 'RevokeReason' : 'SwapReason';
    const codeKey = kind === 'ip-apply' ? 'ApplyCode' : kind === 'ip-revoke' ? 'RevokeCode' : 'SwapCode';
    for (const st of statuses) {
      const r = await api.get(`${AM}${kind}/?${key}=${st}&page=1&size=500`, path);
      expect(r.status).toBe(200);
      const rows: any[] = r.json?.results ?? [];
      // 關係：每一張都是這個狀態
      for (const d of rows) expect(d[key], `${kind} ${st} 頁籤混進 ${d[key]} 的單`).toBe(st);
      // 精確：種子單在這個頁籤剛好一張，而且是這個狀態的那張
      // 有種子記錄（seed_asset.mjs 寫的單號）就只看記錄的單：探索「重新申請」出來的副本說明文字一樣，不算種子（11-11）
      const own = Object.fromEntries(statuses.map((s) => [rec?.單?.[kind]?.[s]?.單號, s]).filter(([c]) => c));
      const seeds = Object.keys(own).length === statuses.length
        ? rows.filter((d) => own[d[codeKey]]).map((d) => `QA-SEED ${label}-${own[d[codeKey]]}`)
        : rows.filter((d) => String(d[reasonKey]).startsWith(`QA-SEED ${label}-`)).map((d) => d[reasonKey]);
      expect(seeds, `${kind} ${st} 頁籤的種子單`).toEqual([`QA-SEED ${label}-${st}`]);
    }
  });
}
