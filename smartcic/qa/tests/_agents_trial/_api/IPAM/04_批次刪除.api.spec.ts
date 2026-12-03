// 流程：批次刪除：Private Pool、SD 私有網路配發｜代號：P24｜頁面：IPAM行網IP Pool管理｜模組：IPAM行動網路管理
// P24 IPAM行動網路管理 › 批次刪除：Private Pool、SD 私有網路配發（API 版）。畫面版在 _flow/IPAM/P24_批次刪除.flow.spec.ts。
// 規格：系統知識/業務流程/IPAM.md P24。預期結果來源：操作說明「勾選的網段會一起刪除」。
// 〔實測 11-13〕Private：DELETE ipam/private-ip-pools/<id>/ 回 204（API 文件沒列）；SD：POST internal-service-pools/batch-delete/ {ids}。
// 〔問〕QC-22 Pool 已有配發時要不要擋：回覆前只用沒配發過的網段。網段：100.91.0.0、100.92.0.0 起各 3 段 /24（種子沒用到）。
import { test, expect } from '@playwright/test';
import { Ipam, PRIV_LIST, SD_LIST, P24 } from './_lib';

const rowsOf = (j: any) => (Array.isArray(j) ? j : j?.results ?? []);
test.describe.configure({ mode: 'serial' });

test('P24 API Private Pool：建 3 段 → 刪 2 段 → 只剩沒勾的那段', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Ipam.as(page);
  const mine = async () => rowsOf((await api.get(PRIV_LIST)).json).filter((x: any) => String(x.subnet).startsWith(P24.privPrefix));
  expect(await mine(), '100.91.* 有殘留（上次沒清乾淨），先清掉再跑').toEqual([]);
  try {
    const r = await api.post('/ipamapi/ipam/private-ip-pools/auto-split/', P24.privBody);
    expect(r.status, r.text).toBe(201);
    const made = (await mine()).sort((a: any, b: any) => a.subnet.localeCompare(b.subnet, 'en', { numeric: true }));
    expect(made.map((x: any) => x.subnet)).toEqual([0, 1, 2].map(P24.priv));
    for (const x of made.slice(0, 2)) expect((await api.call('DELETE', `/ipamapi/ipam/private-ip-pools/${x.id}/`)).status, `刪 ${x.subnet}`).toBeLessThan(300);
    expect((await mine()).map((x: any) => x.subnet), '只剩沒勾的第 3 段').toEqual([P24.priv(2)]);
  } finally {
    for (const x of await mine()) await api.call('DELETE', `/ipamapi/ipam/private-ip-pools/${x.id}/`);
  }
});

test('P24 API SD 私有網路配發：建 3 段 → batch-delete 2 段 → 只剩沒勾的那段', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Ipam.as(page);
  const mine = async () => rowsOf((await api.get(SD_LIST)).json).filter((x: any) => String(x.subnet).startsWith(P24.sdPrefix));
  expect(await mine(), '100.92.* 有殘留（上次沒清乾淨），先清掉再跑').toEqual([]);
  try {
    const r = await api.post('/ipamapi/ipam_internal/internal-service-pools/auto-split/', P24.sdBody);
    expect(r.status, r.text).toBe(201);
    const made = (await mine()).sort((a: any, b: any) => a.subnet.localeCompare(b.subnet, 'en', { numeric: true }));
    expect(made.map((x: any) => x.subnet)).toEqual([0, 1, 2].map(P24.sd));
    const d = await api.post('/ipamapi/ipam_internal/internal-service-pools/batch-delete/', { ids: made.slice(0, 2).map((x: any) => x.id) });
    expect(d.status, d.text).toBeLessThan(300);
    expect((await mine()).map((x: any) => x.subnet), '只剩沒勾的第 3 段').toEqual([P24.sd(2)]);
  } finally {
    const left = (await mine()).map((x: any) => x.id);
    if (left.length) await api.post('/ipamapi/ipam_internal/internal-service-pools/batch-delete/', { ids: left });
  }
});
