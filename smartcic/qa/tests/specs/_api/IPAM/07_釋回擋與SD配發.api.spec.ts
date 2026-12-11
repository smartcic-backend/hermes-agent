// 流程：釋回被行網用到的固網配發要擋｜代號：P13｜頁面：IPAM固定網路配發｜模組：IPAM固網管理、IPAM行動網路管理
// 流程：SD 私有網路配發：新增 Pool → 部門列表出現｜代號：P22｜頁面：IPAM行網SD私有網路配發｜模組：IPAM行動網路管理
// IPAM › P13 釋回被行網用到的固網配發要擋、P22 SD 私有網路配發 新增 Pool → 部門列表出現（API 版）。
// 畫面版：_flow/IPAM/P13_釋回被行網用到.flow.spec.ts、_flow/IPAM/P22_SD私有網路配發.flow.spec.ts。
// 規格：系統知識/業務流程/IPAM.md P13、P22（使用者 11-24 畫面實測確認）。
// 〔實測 11-24〕P13：POST public-ip-customer-allocations/<id>/release/ 回 400、errors[0].code＝allocation_referenced_by_mapping（被擋，種子不會動）。
//   P22：POST ipam_internal/internal-service-pools/auto-split/ {department_code:[部門], start_subnet, cidr, segment_count, remark}；刪 batch-delete {ids}。
//   網段 100.94.0.0 起 2 段 /24（種子、P24 都沒用到）。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判（見 業務規則/IPAM.md）。
import { test, expect } from '@playwright/test';
import { Ipam, mark } from './_lib';
import { 依據 } from '../../../basis';

依據('使用者 2026-11-24 回答：P13、P22 畫面實測確認');

const rowsOf = (j: any) => (Array.isArray(j) ? j : j?.results ?? []);
const SD = '/ipamapi/ipam_internal/internal-service-pools/';
const sdList = (dept: string) => `${SD}?page=1&size=200&department_code=${encodeURIComponent(dept)}`;
const segOf = (x: any) => (String(x.subnet).includes('/') ? String(x.subnet) : `${x.subnet}/${x.cidr}`);

test('P13 固網配發被行網用到：釋回被擋（400 allocation_referenced_by_mapping），配發和行網那筆都還在', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await Ipam.as(page);
  const a = await api.allocation('203.0.113.16/28');
  expect(a, '種子固網配發 203.0.113.16/28 不在（先跑 seed_ipam.mjs）').toBeTruthy();
  expect((await api.mappings('203.0.113.16')).length, '種子行網直接配發 203.0.113.16/29 不在').toBeGreaterThan(0);
  const r = await api.release(a.id, mark('P13'));
  expect(r.status, r.text).toBe(400);
  expect(JSON.stringify(r.json?.errors ?? [])).toContain('allocation_referenced_by_mapping');
  expect((await api.allocation('203.0.113.16/28'))?.status, '被擋後固網配發還是有效').toBe(a.status);
  expect((await api.mappings('203.0.113.16')).length, '行網那筆還在').toBeGreaterThan(0);
});

test('P22 SD 私有網路配發：新增 Pool（IP網路部、100.94.0.0、/24、2 段）→ 該部門列表出現 2 段；別的部門沒有', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await Ipam.as(page);
  const mine = async (dept = 'IP網路部') => rowsOf((await api.get(sdList(dept))).json).filter((x: any) => String(x.subnet).startsWith('100.94.'));
  expect(await mine(), '100.94.* 有殘留（上次沒清乾淨），先清掉再跑').toEqual([]);
  const m = mark('P22');
  try {
    const r = await api.post(`${SD}auto-split/`, { department_code: ['IP網路部'], start_subnet: '100.94.0.0', cidr: 24, segment_count: 2, remark: m });
    expect(r.status, r.text).toBe(201);
    const made = await mine();
    expect(made.map(segOf).sort()).toEqual(['100.94.0.0/24', '100.94.1.0/24']);
    for (const x of made) expect(x.remark, '說明是送出的值').toBe(m);
    expect(await mine('RAN'), '別的部門（RAN）不該出現').toEqual([]);
  } finally {
    const left = (await mine()).map((x: any) => x.id);
    if (left.length) await api.post(`${SD}batch-delete/`, { ids: left });
  }
});
