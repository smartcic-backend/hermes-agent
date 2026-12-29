// 資產管理 › 查詢篩選的「精確答案」檢查：一筆不多、一筆不少。
// 資料自己建（_自備.ts）：Hostname、說明都帶這次專用的編號，條件帶上編號，答案就只會是剛建的那幾筆。
// 跟關係檢查（篩選.api）的差別：這裡能抓到「該出現卻沒出現」的資料。
import { expect } from '@playwright/test';
import { ADMIN, AM, Api, EMP, PATH } from './_lib';
import { test, 單種, 所有狀態, 狀態值, type 種類 } from './_自備';

const 末碼 = (ip: string) => Number(ip.split('.')[3]);
const 排 = (ips: string[]) => [...ips].sort((a, b) => 末碼(a) - 末碼(b));

test('IP資產指派/回收：配發狀態篩選', async ({ 自備 }) => {
  const 配了 = await 自備.配IP(2);
  const [沒配] = await 自備.api.freeIps(1);
  const q = async (f: string) => 排((await 自備.api.aggRows('network-ip-status', f)).map((r) => r.ip));
  expect(await q(`allotted = 'True' and hostname = '%${自備.編號}'`)).toEqual(排(配了));
  expect(await q(`allotted = 'False' and hostname = '%${自備.編號}'`)).toEqual([]);
  expect(await q(`allotted = 'False' and ip = '${沒配}'`)).toEqual([沒配]);
  expect(await q(`allotted = 'True' and ip = '${沒配}'`)).toEqual([]);
});

test('IP資產指派/回收：一級維運、二級維運、Hostname 篩選', async ({ 自備 }) => {
  const 管理者 = await 自備.配IP(2);
  const 有二級 = await 自備.配IP(1, { 二級: EMP });
  const 員工 = await 自備.配IP(1, { 一級: EMP });
  const q = async (f: string) => 排((await 自備.api.aggRows('network-ip-status', `allotted = 'True' and ${f}`)).map((r) => r.ip));
  const 我的 = `hostname = '%${自備.編號}'`;
  expect(await q(`${我的} and firstipuserlink__username__username = '%${ADMIN}'`)).toEqual(排([...管理者, ...有二級]));
  expect(await q(`${我的} and firstipuserlink__username__username = '%${EMP}'`)).toEqual(員工);
  expect(await q(`${我的} and secondipuserlink__username__username = '%${EMP}'`)).toEqual(有二級);
  expect(await q(我的)).toEqual(排([...管理者, ...有二級, ...員工])); // 「包含」
  expect(await q(`hostname = '${自備.編號}-${末碼(管理者[0])}'`)).toEqual([管理者[0]]); // 「完全相同」
  expect(await q(`hostname = '${自備.編號}'`)).toEqual([]); // 只打一半，「完全相同」不能算
});

test('列表總數 ＝ 統計數字（同一條件兩支 API 交叉比對）', async ({ 自備 }) => {
  await 自備.配IP(3);
  const filter_syntax = `allotted = 'True' and hostname = '%${自備.編號}'`;
  const r = await 自備.api.post(`${AM}assets-inspect-data/agg-query/`, { search_source: 'network-ip-status', filter_syntax, sort: '', sort_by: 'asc', group_by: '', aggregation_syntax: 'count', aggregation_operate_columns: '' }, PATH.指派回收);
  expect(r.status, r.text).toBe(200);
  expect(r.json?.[0]?.count).toBe(3);
  expect(await 自備.api.aggRows('network-ip-status', filter_syntax)).toHaveLength(3);
});

test('個人IP資產查詢：qa_no_ipam 登入查得到自己是一級維運的，查不到別人的', async ({ page, 自備 }) => {
  await 自備.配IP(1);
  const 員工的 = await 自備.配IP(2, { 一級: EMP });
  const emp = await Api.as(page, EMP);
  const mine = (await emp.aggRows('network-ip-status', `allotted = 'True' and hostname = '%${自備.編號}' and firstipuserlink__username__username = '%${EMP}'`, '/dcnquery/ipstatusquery')).map((r) => r.ip);
  expect(排(mine)).toEqual(排(員工的));
});

for (const [kind, K] of Object.entries(單種) as [種類, (typeof 單種)[種類]][]) {
  test(`${K.名稱}單 頁籤（狀態）篩選：每個頁籤剛好只有自己那張`, async ({ 自備 }) => {
    const 單: Record<string, string> = {};
    for (const st of 所有狀態) 單[st] = (await 自備.申請單(kind, st)).單號;
    for (const st of 所有狀態) {
      const 值 = 狀態值(kind, st);
      const list = async (more: Record<string, string>) => {
        const r = await 自備.api.get(`${AM}${kind}/?${new URLSearchParams({ [K.狀態欄]: 值, page: '1', size: '500', ...more })}`, K.頁);
        expect(r.status, r.text).toBe(200);
        return r.json.results as any[];
      };
      expect((await list({ [`${K.說明欄}__icontains`]: 自備.編號 })).map((d) => d[K.單號欄]), `${值} 頁籤`).toEqual([單[st]]);
      for (const d of await list({})) expect(d[K.狀態欄], `${值} 頁籤混進 ${d[K.單號欄]}`).toBe(值);
    }
  });
}
