// 流程：內部配發（只有 UE）｜代號：P19｜頁面：—｜模組：IPAM行動網路管理
// P19 內部配發（只有 UE）— IPAM行動網路管理 › 行動網路配發（畫面版）。
// API 版：_api/IPAM/02_行網.api.spec.ts（P19）。規格：系統知識/業務流程/IPAM.md P19。
// 預期結果來源：P19「列表出現；Private Pool 已用增加」。
// 前置：UE Pool 要用全新的 Private Pool（用過一塊就不會再出現在 UE 下拉，業務規則問題 #13）→ 每支自己建一段 /24、測完刪掉。
//   網段見 _lib.ts P1819（種子與其他測試沒用到）。
// 〔實測 11-20 probe〕表單操作見 pom/lib/行網配發.ts。清理：釋回走畫面（列上 .icon-recycle），finally 再用 API 刪殘留。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP，屬誤判（見 業務規則/IPAM.md）。
import { test, expect, type Page } from '@playwright/test';
import { Ipam, IP, PRIV_LIST, P1819, rows } from '../../_api/IPAM/_lib';
import { 開行網配發頁, 開新增配發, 選網段, 送出配發, 配發列 } from '../../../../pom/lib/行網配發';

const 備註 = (t: string) => `QA-FLOW-${t}-${Date.now().toString().slice(-6)}`;

test.beforeEach(() => { test.setTimeout(420_000); });

async function 建Private(api: Ipam, start: string) {
  for (const x of rows((await api.get(PRIV_LIST)).json).filter((x) => x.subnet === start)) await api.call('DELETE', `/ipamapi/ipam/private-ip-pools/${x.id}/`);
  const r = await api.post('/ipamapi/ipam/private-ip-pools/auto-split/', { ip_table_name: 'MQN_IP-table', ue_location: 'MQN', start_subnet: start, cidr: '24', description: 'QA-FLOW-P19', segment_count: '1', ip_version: 'ipv4', enabled: true });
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

test('P19 內部配發（只有 UE）：列表出現、Private Pool 已用增加 → 釋回後回原值', async ({ page }) => {
  const PRIV = P1819.priv(1), UE = P1819.ue(1);
  const api = await Ipam.as(page);
  await 刪配發(api, UE);
  await 建Private(api, PRIV);
  try {
    const ue前 = await api.privatePoolUsed(PRIV);
    expect(ue前, '剛建的 Private Pool 應查得到').toBe(0);

    await 開行網配發頁(page);
    await 開新增配發(page, '內部配發', { 網段群組: 'MQN_IP-table', NE區域: 'MQN', PGW: 'SRMGA01', APN: 'mms' });
    await 選網段(page, '內部', `${PRIV}/24`, 28, UE);
    const 回應 = await 送出配發(page, 備註('P19'));
    expect(回應, '按確認應送出配發').not.toBeNull();
    expect(回應!.status(), `配發 API 回應：${(await 回應!.text()).slice(0, 200)}`).toBeLessThan(300);

    await 開行網配發頁(page);
    await expect(配發列(page, UE), `配發後列表應出現 ${UE}`).toBeVisible();
    await expect.poll(() => api.privatePoolUsed(PRIV), { message: 'Private Pool 已用 IP 應增加', timeout: 30_000 }).toBeGreaterThan(ue前!);

    await 畫面釋回(page, UE, 備註('P19-釋回'));
    await expect.poll(async () => (await api.mappings(UE)).length, { message: '釋回後不應再有有效配發', timeout: 30_000 }).toBe(0);
    expect(await api.privatePoolUsed(PRIV), 'Private Pool 已用 IP 應回到配發前').toBe(ue前);
  } finally {
    await 刪配發(api, UE);
    await 刪Private(api, PRIV);
  }
});
