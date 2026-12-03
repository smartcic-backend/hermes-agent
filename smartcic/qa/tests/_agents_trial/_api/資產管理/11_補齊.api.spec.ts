// 流程：IP配發：整批配發｜代號：F05｜頁面：IP配發許可
// 流程：資產負責人變更：批次修改｜代號：F13｜頁面：資產負責人變更
// 流程：機房、作業系統 → 申請明細下拉｜代號：F22｜頁面：IP配發申請
// 流程：無法確認原因 → 盤點確認下拉｜代號：F28｜頁面：資產盤點建立、資產盤點確認
// 流程：Scan 參數 → 掃描排程｜代號：F31｜頁面：Nmap Scan 排程、Scan 參數
// 流程：部門資產統計：郵件通知設定、寄送郵件｜代號：F33｜頁面：部門資產統計
// 流程：申請逾期通知設定：儲存｜代號：F34｜頁面：申請逾期通知設定
// 流程：外部資料清除設定：開關、儲存｜代號：F35｜頁面：外部資料清除設定
// 資產管理：業務流程 API 版補齊（系統知識/業務流程/資產管理.md F05、F13、F22、F28、F31、F33～F35）
// 請求格式：種子資料_資產管理.md「API 請求格式」、API 文件（state/materials/2026-10-29/_api-schema/assetsmanagerapi.yaml）
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, OTHER, mark } from './_lib';

const first = (row: any) => row.firstipuserlink__username__username;

test('F05 整批配發：一張單 3 筆明細一次核可，3 顆都已配發、一級維運＝申請人', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await Api.as(page);
  const ips = await api.freeIps(3);
  const m = mark('整批配發');
  const c = await api.post(`${AM}ip-apply/`, {
    details: ips.map((_, i) => ({ IP: true, Hostname: `QA-HOST-BATCH-${i}`, ApplyNotes: m, OsType: 'QA-SEED-Windows' })),
    ApplyName: api.user, ApplyReason: m, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '',
  }, PATH.配發申請);
  expect(c.status, c.text).toBe(201);
  const code = c.json.ApplyCode;
  try {
    const doc = (await api.applyDoc(code)).json;
    expect(doc.details.length).toBe(3);
    const now = new Date();
    const ok = await api.post(`${AM}network-ip-status-update/allocate-ips/`, {
      ...doc, ApplyStatus: 'approve', AllocateName: api.user, AllocateTime: new Date(now.getTime() - 6e4 * now.getTimezoneOffset()),
      details: doc.details.map((d: any, i: number) => ({ ...d, IPAddress: ips[i], AdminName: doc.ApplyName, Mask: '255.255.255.0', Gateway: `${ips[i].split('.').slice(0, 3).join('.')}.1` })),
      ApplyCode: code, approve_reason: m,
    }, PATH.配發許可);
    expect(ok.status, ok.text).toBeLessThan(300);
    for (const ip of ips) expect(first(await api.waitAllotted(ip)), `${ip} 一級維運`).toBe(api.user);
    expect((await api.applyDoc(code)).json.ApplyStatus).toBe('approve');
  } finally {
    await api.easyRevoke(ips);
  }
});

test('F13 資產負責人變更 批次修改：一張單 3 顆一起換人，核可後 3 顆都換', async ({ page }) => {
  const api = await Api.as(page);
  const ips = await api.freeIps(3);
  expect((await api.allocate(ips, ADMIN)).status).toBe(201);
  try {
    const c = await api.post(`${AM}ip-admin-swap/`, {
      SwapReason: mark('批次變更'), ApplyBy: api.user, ApproveBy: '',
      SwapDetail: ips.map((ip) => ({ SwapTarget: ip, SwapFrom: ADMIN, SwapTo: OTHER, SwapRole: 'first' })),
    }, PATH.變更申請);
    expect(c.status, c.text).toBe(201);
    for (const ip of ips) expect(first(await api.ip(ip)), '核可前就換人了').toBe(ADMIN);
    expect((await api.approveSwap(c.json.SwapCode)).status).toBeLessThan(300);
    for (const ip of ips) expect(first(await api.ip(ip)), `${ip} 沒換人`).toBe(OTHER);
  } finally {
    await api.easyRevoke(ips);
  }
});

test('F22 機房、作業系統新增後，申請明細的下拉選得到；刪掉後選不到', async ({ page }) => {
  const api = await Api.as(page);
  const m = mark('下拉');
  const dc = await api.post(`${AM}data-center/`, { code: m, name: m, location: m, descript: m, DataCenter_model: '' }, '/assetsManager/DataCenter');
  expect(dc.status, dc.text).toBe(201);
  const os = await api.post(`${AM}device-os/`, { name: m, vendor: 'QA', category: 'Windows', eolstatus: false, eoldate: null, eoldesc: '', descript: m }, '/assetsManager/DeviceOs');
  expect(os.status, os.text).toBe(201);
  // 申請明細的下拉：IP配發申請頁打的機房／作業系統清單
  const has = async (api_: string) => JSON.stringify((await api.get(`${AM}${api_}/?page=1&size=1000`, PATH.配發申請)).json).includes(m);
  try {
    expect(await has('data-center'), '機房下拉沒有新機房').toBe(true);
    expect(await has('device-os'), '作業系統下拉沒有新作業系統').toBe(true);
  } finally {
    expect((await api.call('DELETE', `${AM}data-center/${dc.json.id}/`, undefined, '/assetsManager/DataCenter')).status).toBeLessThan(300);
    expect((await api.call('DELETE', `${AM}device-os/${os.json.id}/`, undefined, '/assetsManager/DeviceOs')).status).toBeLessThan(300);
  }
  expect(await has('data-center'), '刪掉的機房還在下拉').toBe(false);
  expect(await has('device-os'), '刪掉的作業系統還在下拉').toBe(false);
});

test('F28 無法確認原因新增後，盤點確認的原因下拉選得到；刪掉後選不到', async ({ page }) => {
  const api = await Api.as(page);
  const m = mark('原因');
  const r = await api.post(`${AM}cant-check-reason-enum/`, { reason_name: m }, PATH.盤點建立);
  expect(r.status, r.text).toBe(201);
  const has = async () => JSON.stringify((await api.get(`${AM}cant-check-reason-enum/`, PATH.盤點確認)).json).includes(m);
  try {
    expect(await has(), '盤點確認的原因下拉沒有新原因').toBe(true);
  } finally {
    expect((await api.call('DELETE', `${AM}cant-check-reason-enum/${r.json.id}/`, undefined, PATH.盤點建立)).status).toBeLessThan(300);
  }
  expect(await has(), '刪掉的原因還在下拉').toBe(false);
});

test('F31 Scan 參數 → 掃描排程：新增參數 → Nmap排程選參數 → 暫停／啟動 → SNMP排程 → 暫停／啟動 → 清理', async ({ page }) => {
  const api = await Api.as(page);
  const m = mark('F31參數');
  const P_PARAM = '/scan/parameter';
  const P_NMAP = '/scan/ScanTask';
  const P_SNMP = '/scan/snmpscan';

  // 1. 新增 Scan 參數。ParameterNmap 帶流水號讓它獨一無二：排程「掃描參數」下拉的值就是 ParameterNmap
  //    （前端 EditScanTask：option value=ParameterNmap、label=ParameterName；後端沒有參數 id 欄位），
  //    值不唯一就分不出排程到底是不是選了這一筆。
  const nmapArgs = `-sn --host-timeout ${Date.now().toString().slice(-6)}s`;
  const cParam = await api.post(`${AM}scan-parameter/`, { ParameterName: m, ParameterDesc: m, ParameterNmap: nmapArgs }, P_PARAM);
  expect(cParam.status, cParam.text).toBe(201);
  const paramId = cParam.json.id;

  let nmapId: number | null = null;
  let snmpId: number | null = null;

  try {
    // 驗證 Scan 參數已查得到（排程的下拉就是這支清單）
    const paramsList = await api.get(`${AM}scan-parameter/?page=1&size=1000`, P_PARAM);
    expect(JSON.stringify(paramsList.json)).toContain(m);

    // 改參數 → 讀回是新值（原版 F31 的步驟，不能拿掉）
    const u = await api.call('PATCH', `${AM}scan-parameter/${paramId}/`, { ParameterDesc: m + '-改' }, P_PARAM);
    expect(u.status, u.text).toBe(200);
    const paramGet = await api.get(`${AM}scan-parameter/${paramId}/`, P_PARAM);
    expect(paramGet.json.ParameterDesc).toBe(m + '-改');
    expect(paramGet.json.ParameterNmap).toBe(nmapArgs);

    // 2. Nmap Scan 排程：新增，參數選剛才建立的 Scan 參數（scan_mod＝custom，scan_args＝讀回的 ParameterNmap，跟畫面送的一樣）
    const nmapRes = await api.post('/esmanageapi/celery/nmap-result-stored/', {
      title: `F31-NMAP-${Date.now().toString().slice(-6)}`,
      description: m,
      scan_mod: 'custom',
      scan_args: paramGet.json.ParameterNmap,
      scan_host_range: '192.0.2.0/24',
      scan_speed: 'T3',
      status: 'disabled',
      schedule_type: 'crontab',
      crontab_display: '0 * * * *',
    }, P_NMAP);
    expect(nmapRes.status, `新增 Nmap 排程失敗: ${nmapRes.text}`).toBe(201);
    nmapId = nmapRes.json.id;

    // 檢查 Nmap 排程選得到該參數
    const nmapGet = await api.get(`/esmanageapi/celery/nmap-result-stored/${nmapId}/`, P_NMAP);
    expect(nmapGet.status).toBe(200);
    expect(nmapGet.json.scan_mod).toBe('custom');
    expect(nmapGet.json.scan_args, '排程存的掃描參數不是剛建的那筆').toBe(nmapArgs);
    expect(nmapGet.json.status).toBe('disabled');

    // Nmap 排程：啟動
    const nmapActive = await api.call('PATCH', `/esmanageapi/celery/nmap-result-stored/${nmapId}/`, { status: 'active' }, P_NMAP);
    expect(nmapActive.status, `Nmap 排程啟動失敗: ${nmapActive.text}`).toBe(200);
    expect((await api.get(`/esmanageapi/celery/nmap-result-stored/${nmapId}/`, P_NMAP)).json.status).toBe('active');

    // Nmap 排程：暫停
    const nmapPause = await api.call('PATCH', `/esmanageapi/celery/nmap-result-stored/${nmapId}/`, { status: 'disabled' }, P_NMAP);
    expect(nmapPause.status, `Nmap 排程暫停失敗: ${nmapPause.text}`).toBe(200);
    expect((await api.get(`/esmanageapi/celery/nmap-result-stored/${nmapId}/`, P_NMAP)).json.status).toBe('disabled');

    // 3. SNMP Scan 排程：新增 → 啟動 → 暫停
    const snmpRes = await api.post('/esmanageapi/celery/snmp-result-stored/', {
      title: `F31-SNMP-${Date.now().toString().slice(-6)}`,
      description: m,
      version: 'v2',
      port: 161,
      read_community: ['public'],
      network: ['192.0.2.0/24'],
      status: 'disabled',
      schedule_type: 'crontab',
      crontab_display: '0 * * * *',
    }, P_SNMP);
    expect(snmpRes.status, `新增 SNMP 排程失敗: ${snmpRes.text}`).toBe(201);
    snmpId = snmpRes.json.id;

    const snmpGet = await api.get(`/esmanageapi/celery/snmp-result-stored/${snmpId}/`, P_SNMP);
    expect(snmpGet.status).toBe(200);
    expect(snmpGet.json.status).toBe('disabled');

    // SNMP 排程：啟動
    const snmpActive = await api.call('PATCH', `/esmanageapi/celery/snmp-result-stored/${snmpId}/`, { status: 'active' }, P_SNMP);
    expect(snmpActive.status, `SNMP 排程啟動失敗: ${snmpActive.text}`).toBe(200);
    expect((await api.get(`/esmanageapi/celery/snmp-result-stored/${snmpId}/`, P_SNMP)).json.status).toBe('active');

    // SNMP 排程：暫停
    const snmpPause = await api.call('PATCH', `/esmanageapi/celery/snmp-result-stored/${snmpId}/`, { status: 'disabled' }, P_SNMP);
    expect(snmpPause.status, `SNMP 排程暫停失敗: ${snmpPause.text}`).toBe(200);
    expect((await api.get(`/esmanageapi/celery/snmp-result-stored/${snmpId}/`, P_SNMP)).json.status).toBe('disabled');
  } finally {
    // 4. 清理：刪排程、刪參數。三個都先刪完再一起斷言，免得前一個失敗留下後面的垃圾
    const del: Record<string, number> = {};
    if (snmpId) del['SNMP 排程'] = (await api.call('DELETE', `/esmanageapi/celery/snmp-result-stored/${snmpId}/`, undefined, P_SNMP)).status;
    if (nmapId) del['Nmap 排程'] = (await api.call('DELETE', `/esmanageapi/celery/nmap-result-stored/${nmapId}/`, undefined, P_NMAP)).status;
    del['Scan 參數'] = (await api.call('DELETE', `${AM}scan-parameter/${paramId}/`, undefined, P_PARAM)).status;
    for (const [k, s] of Object.entries(del)) expect(s, `刪除${k}失敗`).toBeLessThan(300);
  }

  // 驗證清理後皆已不存在
  expect(JSON.stringify((await api.get(`${AM}scan-parameter/?page=1&size=1000`, P_PARAM)).json)).not.toContain(m);
  if (nmapId) {
    const checkNmap = await api.get(`/esmanageapi/celery/nmap-result-stored/${nmapId}/`, P_NMAP);
    expect(checkNmap.status).toBe(404);
  }
  if (snmpId) {
    const checkSnmp = await api.get(`/esmanageapi/celery/snmp-result-stored/${snmpId}/`, P_SNMP);
    expect(checkSnmp.status).toBe(404);
  }
});

// F33～F35：全系統共用一份的設定。讀 → 改一個欄位 → 存 → 再讀要是新值 → 改回原值
for (const [name, base, field, path] of [
  ['F33 部門資產統計 郵件通知設定', 'notification-asset-agents', 'subject', '/assetsdashboard/dep'],
  ['F34 申請逾期通知設定', 'expired-notify', 'apply_subject', '/appynotify'],
  ['F35 外部資料清除設定', 'expired-source-destroy-task', 'nmap_expired_day', '/assets/expireSetting'],
] as const) {
  test(`${name}：存了再讀是新值，最後改回原值`, async ({ page }) => {
    const api = await Api.as(page);
    const g = await api.get(`${AM}${base}/get_setting/`, path);
    expect(g.status, g.text).toBe(200);
    const orig = g.json;
    const v = typeof orig[field] === 'number' ? orig[field] + 1 : mark('設定');
    try {
      const s = await api.post(`${AM}${base}/set_setting/`, { ...orig, [field]: v }, path);
      expect(s.status, s.text).toBeLessThan(300);
      expect((await api.get(`${AM}${base}/get_setting/`, path)).json[field]).toBe(v);
    } finally {
      await api.post(`${AM}${base}/set_setting/`, orig, path);
    }
    expect(JSON.stringify((await api.get(`${AM}${base}/get_setting/`, path)).json)).toBe(JSON.stringify(orig));
  });
}

test('F33 部門資產統計 寄送郵件：觸發成功（信件內容 .89 驗不了）', async ({ page }) => {
  const api = await Api.as(page);
  const r = await api.post(`${AM}notification-asset-agents/send-mail/`, undefined, '/assetsdashboard/dep');
  expect(r.status, r.text).toBeLessThan(300);
});
