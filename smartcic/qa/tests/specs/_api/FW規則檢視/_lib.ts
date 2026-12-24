// FW規則檢視 測試共用：API 前綴 /fwauditapi/、App 標頭 fwaudit；Path 標頭＝頁面路徑。
// 規格：系統知識/業務流程/FW規則檢視.md。
import { expect } from '@playwright/test';
import type { Api, Res } from '../資產管理/_lib';

export const APP = 'fwaudit';
export const FW = '/fwauditapi/';

export const PATH = {
  防火牆管理: '/cpfwManager',
  防火牆稽核啟動: '/cpfwSchedule',
  防火牆Rule盤點: '/cpfwconfirm',
  防火牆盤點統計: '/cpfwDashboard',
  協辨單管理: '/applicationManager',
  防火牆Rule同步: '/auditevent',
} as const;

export const fwcall = (api: Api, m: string, u: string, b?: unknown, path = '/'): Promise<Res> =>
  api.call(m, u, b, path, APP);

export const markFW = (tag: string) => `QA-FLOW-FW-${tag}-${Date.now().toString(36).toUpperCase()}`;

// ── SmartCenter (防火牆管理) ──
export const SMARTCENTER = `${FW}cpfw/smartcenter/`;
export const APITEST = `${FW}cpfw/apitest/`;

export async function 建SmartCenter(api: Api, cpfwname: string, host = '192.0.2.20'): Promise<number> {
  expect(cpfwname.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的防火牆').toBe(true);
  const r = await fwcall(api, 'POST', SMARTCENTER, {
    cpfwname,
    descript: 'QA-FLOW 測試防火牆',
    host,
    port: 443,
    user: 'qa-user',
    password: 'qa-password',
  }, PATH.防火牆管理);
  expect(r.status, `建 SmartCenter ${cpfwname}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}
export const 讀SmartCenter = async (api: Api, id: number) => (await fwcall(api, 'GET', `${SMARTCENTER}${id}/`, undefined, PATH.防火牆管理)).json;
export const 刪SmartCenter = (api: Api, id: number) => fwcall(api, 'DELETE', `${SMARTCENTER}${id}/`, undefined, PATH.防火牆管理);

// ── 確認原因 ──
export const REASON = `${FW}cpfw/check-reason-enum/`;

export async function 建確認原因(api: Api, name: string, type: 'REMOVE' | 'RETAIN' = 'REMOVE'): Promise<number> {
  expect(name.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的確認原因').toBe(true);
  const r = await fwcall(api, 'POST', REASON, { reason_name: name, reason_type: type }, PATH.防火牆稽核啟動);
  expect(r.status, `建確認原因 ${name}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}
export const 讀確認原因 = async (api: Api, id: number) => (await fwcall(api, 'GET', `${REASON}${id}/`, undefined, PATH.防火牆稽核啟動)).json;
export const 刪確認原因 = (api: Api, id: number) => fwcall(api, 'DELETE', `${REASON}${id}/`, undefined, PATH.防火牆稽核啟動);

// ── 協辨單管理 ──
export const FORMDATA = `${FW}application-form/formdata/`;

export async function 建協辨單(api: Api, formid: string, subject: string, extra?: Record<string, unknown>): Promise<number> {
  expect(formid.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的協辨單').toBe(true);
  const body = {
    formid,
    formname: formid,
    company: 'QA-FLOW 公司',
    department: 'QA-FLOW 部門',
    apply_user: 'QA申請人',
    apply_date: '2026-01-01T09:00:00+08:00',
    subject,
    notes: 'QA-FLOW 備註',
    rule_match: false,
    ...extra,
  };
  const r = await fwcall(api, 'POST', FORMDATA, body, PATH.協辨單管理);
  expect(r.status, `建協辨單 ${formid}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}
export const 讀協辨單 = async (api: Api, id: number) => (await fwcall(api, 'GET', `${FORMDATA}${id}/`, undefined, PATH.協辨單管理)).json;
export const 刪協辨單 = (api: Api, id: number) => fwcall(api, 'DELETE', `${FORMDATA}${id}/`, undefined, PATH.協辨單管理);

// ── 稽核排程 ──
export const SCHED = `${FW}celery/fwauditstart-scheduler/`;
export const EVENT = `${FW}cpfw/fwauditevent/`;

export async function 建稽核排程(api: Api, title: string, auditEventId: number): Promise<number> {
  expect(title.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的稽核排程').toBe(true);
  const r = await fwcall(api, 'POST', SCHED, {
    title,
    description: title,
    fw_audit_eventid: auditEventId,
    crontab_display: '0 5 * * *',
    // 遠期日期：就算沒清掉也不會真的開始通知
    remind_start_date: '2099-01-01',
    expiration_date: '2099-01-31',
    remind_after: 7,
    remind_count: 1,
    status: 'active',
    task_email_enabled: false,
    task_email_to: [],
  }, PATH.防火牆稽核啟動);
  expect(r.status, `建稽核排程 ${title}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}
export const 讀稽核排程 = async (api: Api, id: number) => (await fwcall(api, 'GET', `${SCHED}${id}/`, undefined, PATH.防火牆稽核啟動)).json;
export const 刪稽核排程 = (api: Api, id: number) => fwcall(api, 'DELETE', `${SCHED}${id}/`, undefined, PATH.防火牆稽核啟動);
