// 流程：IP配發：申請帶 SwitchPort → 核可回覆 → 查看｜代號：F37｜頁面：IP配發申請、IP配發許可
// F37 資產管理 › IP配發申請 → IP配發許可：申請帶 SwitchPort，核可時管理者回覆（API 版）。畫面版在 _flow/資產管理/F37_SwitchPort配發.flow.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F37。
// 規則來源：使用者 11-17——配發許可 › 配發申請 要能填「配發回覆」；配發完成、配發退回 要能查看 SwitchPort 內容。
// 請求格式照前端（11-17 .89 實測畫面送出的 details）：SwitchPort／SwitchPortDesc＝申請人填，SwitchPortAdminDesc＝核可時管理者回覆。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, mark } from './_lib';

function spDetail(host: string, 說明: string) {
  return { IP: true, IPDesc: '', SwitchPort: true, SwitchPortDesc: 說明, Hostname: host, Location: 'QA-SEED-機房A', FunctionName: 'QA-系統名稱',
    FunctionDescript: 'QA-系統用途', OsType: 'QA-SEED-Windows', DeviceType: false, AdminName: ADMIN, SecondAdminName: '', ApplyNotes: '', design_username: ADMIN };
}

test('申請帶 SwitchPort → 核可帶管理者回覆：單子、IP 都存著申請說明和回覆', async ({ page }) => {
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const m = mark('F37');
  const 說明 = m + '-SP說明', 回覆 = m + '-SP回覆';
  let code = '';
  try {
    const r = await api.post(`${AM}ip-apply/`, { details: [spDetail('QA-F37-' + ip.split('.')[3], 說明)], ApplyName: ADMIN, ApplyReason: m, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '' }, PATH.配發申請);
    expect(r.status, r.text).toBe(201);
    code = r.json.ApplyCode;
    const d0 = (await api.applyDoc(code)).json.details[0];
    expect(d0.SwitchPort, '申請後 SwitchPort').toBe(true);
    expect(d0.SwitchPortDesc, '申請後 SwitchPort 使用說明').toBe(說明);

    // 核可：前端送整張單＋明細（IP、遮罩、閘道、管理者回覆）
    const doc = (await api.applyDoc(code)).json;
    const now = new Date();
    const ok = await api.post(`${AM}network-ip-status-update/allocate-ips/`, {
      ...doc, ApplyStatus: 'approve', AllocateTime: new Date(now.getTime() - 6e4 * now.getTimezoneOffset()), AllocateName: ADMIN, ApplyCode: code, approve_reason: m,
      details: doc.details.map((x: any) => ({ ...x, IPAddress: ip, Mask: '255.255.255.0', Gateway: ip.split('.').slice(0, 3).join('.') + '.1', SwitchPortAdminDesc: 回覆 })),
    }, PATH.配發許可);
    expect(ok.status, ok.text).toBeLessThan(300);
    const row = await api.waitAllotted(ip, true, 90_000);

    const d1 = (await api.applyDoc(code)).json.details[0];
    expect.soft(d1.SwitchPortDesc, '核可後 申請說明不變').toBe(說明);
    expect.soft(d1.SwitchPortAdminDesc, '核可後 管理者回覆有存').toBe(回覆);
    expect.soft(row.applydetail__SwitchPort, 'IP 上 SwitchPort').toBe(true);
    expect.soft(row.applydetail__SwitchPortDesc, 'IP 上 申請說明').toBe(說明);
    expect.soft(row.applydetail__SwitchPortAdminDesc, 'IP 上 管理者回覆').toBe(回覆);
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
  }
});

test('申請帶 SwitchPort → 退回：申請說明還在', async ({ page }) => {
  const api = await Api.as(page);
  const m = mark('F37退回');
  const r = await api.post(`${AM}ip-apply/`, { details: [spDetail('QA-F37-CXL', m)], ApplyName: ADMIN, ApplyReason: m, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '' }, PATH.配發申請);
  expect(r.status, r.text).toBe(201);
  const code = r.json.ApplyCode;
  expect((await api.cancel(code, m)).status).toBeLessThan(300);
  const doc = (await api.applyDoc(code)).json;
  expect(doc.ApplyStatus).toBe('cancel');
  expect(doc.details[0].SwitchPort).toBe(true);
  expect(doc.details[0].SwitchPortDesc).toBe(m);
});
