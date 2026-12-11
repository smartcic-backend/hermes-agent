// 流程：一般配發（Public＋UE）｜代號：P18｜頁面：IPAM行動網路配發｜模組：IPAM行動網路管理
// P18 一般配發（Public＋UE）— IPAM行動網路管理 › 行動網路配發（畫面版）。
// API 版：_api/IPAM/02_行網.api.spec.ts（P18）。規格：系統知識/業務流程/IPAM.md P18。
// 預期結果來源：P18「列表出現；Public Pool、Private Pool 已用都增加」（使用者 10-22 確認）。
// 前置：UE Pool 要用全新的 Private Pool（用過一塊就不會再出現在 UE 下拉，業務規則問題 #13）→ 每支自己建一段 /24、測完刪掉。
//   網段見 _lib.ts P1819（種子與其他測試沒用到）；Public 用 TWNIC 種子 198.51.100.0/24 的 .236/30（API 版用 .244/30）。
// 〔實測 11-20 probe〕表單操作見 pom/lib/行網配發.ts。清理：釋回走畫面（列上 .icon-recycle），finally 再用 API 刪殘留。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP，屬誤判（見 業務規則/IPAM.md）。
import { test, expect, type Page } from '@playwright/test';
import { Ipam, IP, PRIV_LIST, P1819, rows } from '../../_api/IPAM/_lib';
import { 開行網配發頁, 開新增配發, 選網段, 送出配發, 配發列 } from '../../../../pom/lib/行網配發';
import { 依據 } from '../../../basis';

依據('使用者 2026-10-22 回答：列表出現；Public Pool、Private Pool 已用都增加');

const PUB_NET = '198.51.100.0';
const 備註 = (t: string) => `QA-FLOW-${t}-${Date.now().toString().slice(-6)}`;

test.beforeEach(() => { test.setTimeout(420_000); });

async function 建Private(api: Ipam, start: string) {
  for (const x of rows((await api.get(PRIV_LIST)).json).filter((x) => x.subnet === start)) await api.call('DELETE', `/ipamapi/ipam/private-ip-pools/${x.id}/`);
  const r = await api.post('/ipamapi/ipam/private-ip-pools/auto-split/', { ip_table_name: 'MQN_IP-table', ue_location: 'MQN', start_subnet: start, cidr: '24', description: 'QA-FLOW-P18', segment_count: '1', ip_version: 'ipv4', enabled: true });
  expect(r.status, `建全新 Private Pool ${start}/24：${r.text}`).toBe(201);
}
async function 刪Private(api: Ipam, start: string) {
  for (const x of rows((await api.get(PRIV_LIST)).json).filter((x) => x.subnet === start)) await api.call('DELETE', `/ipamapi/ipam/private-ip-pools/${x.id}/`);
}
async function 刪配發(api: Ipam, seg: string) {
  for (const x of await api.mappings(seg)) await api.call('DELETE', `${IP}mappings/${x.id}/`);
}
/** 畫面釋回：列上 .icon-recycle → 釋回確認 → 確認（同 IPAM行網流程.spec.ts M1） */
async function 畫面釋回(page: Page, seg: string, 原因: string) {
  await 開行網配發頁(page);
  const 列 = 配發列(page, seg);
  await 列.hover();
  await 列.locator('.icon-recycle').first().click({ force: true });
  const 確認框 = page.locator('.el-message-box:visible, .el-dialog:visible').last();
  await expect(確認框.getByText('釋回確認'), '應跳出釋回確認框').toBeVisible();
  await 確認框.locator('input, textarea').first().fill(原因).catch(() => {});
  await 確認框.getByRole('button', { name: /^(確認|確定)$/ }).last().click();
  await expect(確認框, '按確認後釋回確認框應關閉').toBeHidden();
}

test('P18 一般配發（Public＋UE）：列表出現、Public Pool 與 Private Pool 已用都增加 → 釋回後回原值', async ({ page }) => {
  const PRIV = P1819.priv(0), PUB = '198.51.100.236/30', UE = P1819.ue(0);
  const api = await Ipam.as(page);
  await 刪配發(api, PUB); await 刪配發(api, UE);
  await 建Private(api, PRIV);
  try {
    const pub前 = await api.mobilePoolUsed(PUB_NET);
    const ue前 = await api.privatePoolUsed(PRIV);
    expect(pub前, `種子行網 Public Pool ${PUB_NET}/24 要存在（不在就跑 seed_ipam.mjs）`).not.toBeUndefined();
    expect(ue前, '剛建的 Private Pool 應查得到').toBe(0);

    await 開行網配發頁(page);
    await 開新增配發(page, '一般配發', { 網段群組: 'MQN_IP-table', NE區域: 'MQN', PGW: 'SRMGA01', APN: 'Internet' });
    await 選網段(page, '外部', `${PUB_NET}/24`, 30, PUB);
    await 選網段(page, '內部', `${PRIV}/24`, 28, UE);
    const 回應 = await 送出配發(page, 備註('P18'));
    expect(回應, '按確認應送出配發').not.toBeNull();
    expect(回應!.status(), `配發 API 回應：${(await 回應!.text()).slice(0, 200)}`).toBeLessThan(300);

    // 列表出現（同一列帶 Public 與 UE 段）
    await 開行網配發頁(page);
    await expect(配發列(page, PUB), `配發後列表應出現 ${PUB}`).toBeVisible();
    await expect(配發列(page, PUB), '同一筆要帶 UE 段').toContainText(UE.split('/')[0]);
    // Public Pool、Private Pool 已用都增加
    await expect.poll(() => api.mobilePoolUsed(PUB_NET), { message: 'Public Pool 已用 IP 應增加', timeout: 30_000 }).toBeGreaterThan(pub前!);
    await expect.poll(() => api.privatePoolUsed(PRIV), { message: 'Private Pool 已用 IP 應增加', timeout: 30_000 }).toBeGreaterThan(0);

    // 清理（畫面釋回）→ 回原值
    await 畫面釋回(page, PUB, 備註('P18-釋回'));
    await expect.poll(async () => (await api.mappings(PUB)).length, { message: '釋回後不應再有有效配發', timeout: 30_000 }).toBe(0);
    expect(await api.mobilePoolUsed(PUB_NET), 'Public Pool 已用 IP 應回到配發前').toBe(pub前);
    expect(await api.privatePoolUsed(PRIV), 'Private Pool 已用 IP 應回到配發前').toBe(ue前);
  } finally {
    await 刪配發(api, PUB); await 刪配發(api, UE);
    await 刪Private(api, PRIV);
  }
});
