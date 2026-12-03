// 流程：行網 TWNIC Pool → Public Pool（行網配發）｜代號：P14｜頁面：IPAM行網IP Pool管理｜模組：IPAM固網管理、IPAM行動網路管理
// 流程：PGW／APN → 新增配發下拉｜代號：P15｜頁面：IPAM行動網路配發、IPAM行網PGW管理｜模組：IPAM行動網路管理
// 流程：行網配發 編輯 → 變更歷程｜代號：P20｜頁面：IPAM行網變更歷程｜模組：IPAM行動網路管理
// 流程：行網系統設定 → Private Pool｜代號：P21｜頁面：IPAM行網系統設定、IPAM行網IP Pool管理｜模組：IPAM行動網路管理
// IPAM行動網路管理 › 業務流程 API 版（P14、P15、P20、P21）。規格：系統知識/業務流程/IPAM.md 第 2 節。P23 在固網那邊另外寫。
// 畫面版：_flow/IPAM/P14_TWNIC轉Public、P15_APN下拉、P20_行網編輯、P21_行網系統設定.flow.spec.ts。請求格式照前端實際送的（11-20、11-24 probe）。
// 網段：P20 用 TWNIC 種子 198.51.100.0/24 的 .228/30（其他測試沒用到）；P14 自己建 Mobile Pool 198.18.4.0/24；P21 只建網段群組、不建網段。
// 註：check_generated_tests.mjs 會把測試網段當寫死 IP 報錯，屬誤判（見 業務規則/IPAM.md）。
import { test, expect } from '@playwright/test';
import { Ipam, IP, mark, rows } from './_lib';

test.beforeEach(() => { test.setTimeout(300000); });

const SYS = '/assetsmanagerapi/syscodes/';

test('P15 PGW管理 新增 APN（直接配發）→ 新增配發 PGW SRMGA02 的 APN 下拉有它 → 刪掉後沒有', async ({ page }) => {
  const api = await Ipam.as(page);
  const 已有 = rows((await api.get(`${IP}common-configs/?pgw_name=SRMGA02`)).json).map((x) => x.apn_name);
  // APN 名稱從 系統設定 › APN (ip-pool) 代碼表挑一個 SRMGA02 底下還沒用過的（同一台 PGW 下 APN 不可重複，業務規則）
  const 代碼 = rows((await api.get(`${SYS}?sys_table=ipam_mapping&sys_column=APN&size=200`)).json).map((x) => x.value as string);
  const apn = 代碼.find((v) => !已有.includes(v));
  expect(apn, `APN 代碼表要有 SRMGA02 還沒用過的值（代碼表：${代碼.join(',')}）`).toBeTruthy();
  const 下拉 = async () => rows((await api.get(`${IP}common-configs/?pgw_name=SRMGA02&mapping_type=direct&is_active=true`)).json).map((x) => x.apn_name);
  expect(await 下拉(), `建之前 ${apn} 不該在下拉`).not.toContain(apn);
  const r = await api.post(`${IP}common-configs/`, { pgw_name: 'SRMGA02', apn_name: apn, mapping_type: 'direct', is_active: true, radius_1st: '', radius_2nd: '', vas_aaa_name: '', vas_up_name: '', aaa_loopback: '', description: mark('P15') });
  expect(r.status, r.text).toBeLessThan(300);
  try {
    expect(await 下拉(), `新增配發（直接配發、PGW SRMGA02）的 APN 下拉應有 ${apn}`).toContain(apn);
  } finally {
    for (const x of rows((await api.get(`${IP}common-configs/?pgw_name=SRMGA02`)).json).filter((x) => x.apn_name === apn)) await api.call('DELETE', `${IP}common-configs/${x.id}/`);
  }
  expect(await 下拉(), '刪掉後 APN 下拉不該再有').not.toContain(apn);
});

test('P20 行網配發 編輯備註 → 讀回是新備註、行網變更歷程多一筆', async ({ page }) => {
  const SEG = '198.51.100.228/30';
  const api = await Ipam.as(page);
  for (const x of await api.mappings(SEG)) await api.call('DELETE', `${IP}mappings/${x.id}/`);
  const r = await api.newMapping('direct', 'SRMGA02', 'Internet', [SEG], [], mark('P20'));
  expect(r.status, r.text).toBeLessThan(300);
  try {
    const [m] = await api.mappings(SEG);
    expect(m, `列表應出現 ${SEG}`).toBeTruthy();
    const 前 = (await api.history('mapping', m.id)).length;
    const 新備註 = mark('P20-改');
    const p = await api.call('PATCH', `${IP}mappings/${m.id}/`, { description: 新備註 });
    expect(p.status, p.text).toBeLessThan(300);
    expect((await api.get(`${IP}mappings/${m.id}/`)).json?.description, '讀回應是新備註').toBe(新備註);
    await expect.poll(async () => (await api.history('mapping', m.id)).length, { message: '行網變更歷程應多一筆', timeout: 20000 }).toBeGreaterThan(前);
  } finally {
    for (const x of await api.mappings(SEG)) await api.call('DELETE', `${IP}mappings/${x.id}/`);
  }
});

test('P14 行網 TWNIC Pool 新增 Mobile Pool → 行網 Public Pool 出現、來源是行網配發（pool_type Mobile）', async ({ page }) => {
  const NET = '198.18.4.0', CIDR = 24;
  const api = await Ipam.as(page);
  const 清 = async () => { for (const p of (await api.pools('Mobile')).filter((x) => x.subnet === NET && x.cidr === CIDR)) await api.call('DELETE', `${IP}public-ip-pools/${p.id}/`); };
  const 行網Pool = async () => rows((await api.get('/ipamapi/ipam_mobile/public-ip-pool/ipv4/?page=1&size=200')).json).find((x) => x.network_address === NET && x.cidr === CIDR);
  await 清();
  expect(await 行網Pool(), `建之前 Public Pool 不該有 ${NET}/${CIDR}`).toBeFalsy();
  // 請求內容照前端「新增Pool」對話框送的（11-24 probe）
  const r = await api.post(`${IP}public-ip-pools/`, {
    pool_type: 'Mobile', department: 'TWM', ip_version: 'ipv4', subnet: NET, cidr: CIDR, twnic_request_no: '', enabled: true,
    description: mark('P14'), registered_at: new Date().toLocaleDateString('sv-SE'),
  });
  expect(r.status, r.text).toBe(201);
  try {
    const p = await 行網Pool();
    expect(p, `行網 Public Pool 應出現 ${NET}/${CIDR}`).toBeTruthy();
    expect(p.pool_type, '來源應是行網配發（Mobile）').toBe('Mobile');
  } finally {
    await 清();
  }
  expect(await 行網Pool(), '刪掉後 Public Pool 不該再有').toBeFalsy();
});

test('P21 行網系統設定 新增網段群組 → Private Pool 左側清單（IP_TABLE_NAME）出現 → 刪掉後消失', async ({ page }) => {
  const api = await Ipam.as(page);
  const 群組清單 = async () => rows((await api.get('/ipamapi/syscode/ipam_mapping/IP_TABLE_NAME/')).json).map((x) => x.value as string);
  const 上層 = rows((await api.get(`${SYS}?sys_table=ipam_mapping&parent__isnull=true&size=200`)).json).find((x) => x.sys_column === 'IP_TABLE_NAME');
  expect(上層, '系統設定要有「網段群組」(IP_TABLE_NAME) 這一類').toBeTruthy();
  const 清 = async () => { for (const x of rows((await api.get(`${SYS}?parent=${上層.id}&size=200`)).json).filter((x) => String(x.value).startsWith('QA-API-P21'))) await api.call('DELETE', `${SYS}${x.id}/`); };
  await 清();
  const 名 = mark('P21');
  // 請求內容照前端「新增資料」對話框送的（11-24 probe；serial_number 前端帶目前筆數+1 的排序值，這裡省略讓後端給）
  const r = await api.post(SYS, { value: 名, description: 名, parent: 上層.id, is_admin: false, code: '', is_enabled: true });
  expect(r.status, r.text).toBe(201);
  try {
    expect(await 群組清單(), `Private Pool 左側清單應出現 ${名}`).toContain(名);
  } finally {
    await 清();
  }
  expect(await 群組清單(), '刪掉後左側清單不該再有').not.toContain(名);
});
