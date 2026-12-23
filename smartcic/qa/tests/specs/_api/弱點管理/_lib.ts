// 弱點管理（vms）測試共用：API 前綴 /vmsapi/、App 標頭 vms；Path 標頭＝頁面路徑（規格 弱點管理.md 第 1 節）。
// 只動自己建的 QA-FLOW 資料；改到全域設定（風險等級分類）的一律在 finally 回復。
import { expect } from '@playwright/test';
import type { Api, Res } from '../資產管理/_lib';

export const VP = {
  弱點查詢: '/weaknessQuery',
  風險等級分類: '/levelSplit',
  Rapid7同步排程: '/grpcrapid7',
  滲透測試報告管理: '/reportManage',
  弱點描述管理: '/weaknessDesc',
  資產弱點查詢: '/assetWeakness',
} as const;

export const vcall = (api: Api, m: string, u: string, b?: unknown, path = '/'): Promise<Res> => api.call(m, u, b, path, 'vms');

// ── 風險等級分類 ──
export const CVSSV3_URL = '/vmsapi/rapid7/cvssv3-info-manager/';
export const CVSSV3_UPDATE = '/vmsapi/rapid7/cvssv3-info-manager/update/';

export async function 讀取CVSSv3設定(api: Api) {
  const r = await vcall(api, 'GET', CVSSV3_URL, undefined, VP.風險等級分類);
  expect(r.status, `讀取 CVSSv3 設定：${r.text}`).toBe(200);
  return r.json as any[];
}

/**
 * data 用讀取CVSSv3設定 回的格式（每列 min_score／max_score）。
 * 〔實測 2026-12-22〕前端按 CVSSv3 的「儲存」是每個等級各 POST 一次 { score: { min, max }, cvssv3_level_en, … }；
 * 整個陣列一次送會回 400「Expected a dictionary, but got list」。回最後一個回應（每一個都要 < 300）。
 */
export async function 更新CVSSv3設定(api: Api, data: any[]) {
  let r!: Res;
  for (const x of data) {
    const body = { score: { min: x.min_score, max: x.max_score }, cvssv3_level_en: x.cvssv3_level_en, cvssv3_level_tw: x.cvssv3_level_tw, cvssv3_level_descript: x.cvssv3_level_descript ?? '' };
    r = await vcall(api, 'POST', CVSSV3_UPDATE, body, VP.風險等級分類);
    expect(r.status, `更新 CVSSv3 設定（${x.cvssv3_level_en}）：${r.text}`).toBeLessThan(300);
  }
  return r;
}

// ── 弱點描述管理 ──
export const VULN_DESC_URL = '/vmsapi/rapid7/vulnerability-desc/';

export async function 查詢弱點描述(api: Api, vulnId?: string) {
  const url = vulnId ? `${VULN_DESC_URL}?vulnerability_id=${vulnId}&page=1&size=10` : `${VULN_DESC_URL}?page=1&size=10`;
  const r = await vcall(api, 'GET', url, undefined, VP.弱點描述管理);
  expect(r.status, `查詢弱點描述：${r.text}`).toBe(200);
  return (r.json?.results ?? r.json ?? []) as any[];
}

export async function 更新弱點描述(api: Api, id: number, patchData: Record<string, unknown>) {
  const r = await vcall(api, 'PATCH', `${VULN_DESC_URL}${id}/`, patchData, VP.弱點描述管理);
  expect(r.status, `更新弱點描述 ${id}：${r.text}`).toBe(200);
  return r.json;
}

// ── 滲透測試報告 ──
export const PENTEST_URL = '/fwauditapi/pentest/report/';
export async function 查詢滲透測試報告(api: Api, hostname?: string) {
  const url = hostname ? `${PENTEST_URL}?hostname__icontains=${encodeURIComponent(hostname)}&page=1&size=20` : `${PENTEST_URL}?page=1&size=20`;
  const r = await api.call('GET', url, undefined, VP.滲透測試報告管理, 'vms');
  expect(r.status, `查詢滲透測試報告：${r.text}`).toBe(200);
  return (r.json?.results ?? r.json ?? []) as any[];
}

// ── 弱點查詢 ──
export const IP_SCORES = '/vmsapi/rapid7/ip-risk-scores/';
/** 弱點查詢列表（篩選放 body；前端格式見 F 測試檔頭） */
export async function 弱點查詢(api: Api, body: Record<string, unknown>, size = 10, page = 1) {
  const r = await vcall(api, 'POST', `${IP_SCORES}?page=${page}&size=${size}`, body, VP.弱點查詢);
  expect(r.status, `弱點查詢 ${JSON.stringify(body)}：${r.text.slice(0, 200)}`).toBe(200);
  return r.json as { page: { totalResources: number }; results: any[] };
}

// ── Rapid7 同步排程 ──
export const R7 = '/vmsapi/celery/rapid7-base/';
/** 無害排程：主機用文件專用 IP、不寄信、只在每年 1/1 跑（同 seed_vms.mjs） */
export async function 建排程(api: Api, title: string, status: 'active' | 'disabled' = 'active'): Promise<number> {
  expect(title.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的排程').toBe(true);
  const r = await vcall(api, 'POST', R7, {
    title, description: 'QA-FLOW 主機連不到，不寄信', host: '192.0.2.1', port: 3780, api_url: 'api/3', api_user: 'qa-flow', api_password: 'qa-flow-not-real',
    site_regex: ['QA-FLOW_'], raw_data_keep_months: 0, task_email_enabled: false, task_email_to: [], task_success_send_email: false, force_scan: false, overwrite: false,
    status, schedule_type: 'crontab', crontab_display: '0 3 * 1 1',
  }, VP.Rapid7同步排程);
  expect(r.status, `建排程 ${title}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}
export const 排程 = async (api: Api, id: number) => (await vcall(api, 'GET', `${R7}${id}/`, undefined, VP.Rapid7同步排程)).json;
export async function 清排程(api: Api, ids: number[]) {
  for (const id of ids) {
    const g = await vcall(api, 'GET', `${R7}${id}/`, undefined, VP.Rapid7同步排程);
    if (g.status === 200 && String(g.json?.title ?? '').startsWith('QA-FLOW')) await vcall(api, 'DELETE', `${R7}${id}/`, undefined, VP.Rapid7同步排程);
  }
}

// ── 弱點描述：建／讀／刪（V07 批量刪除用；弱點描述 ID 與中文名稱都帶 QA-FLOW 標記）──
export async function 建弱點描述(api: Api, vulnId: string, titleTw: string): Promise<number> {
  expect(vulnId.startsWith('qa-flow'), '只能建 qa-flow 開頭的弱點描述').toBe(true);
  const r = await vcall(api, 'POST', VULN_DESC_URL, {
    vulnerability_id: vulnId, vulnerability_title: `${titleTw} Vulnerability`, vulnerability_description: `${titleTw} description`, vulnerability_solution: `${titleTw} solution`,
    vulnerability_cvss_score: 5, vulnerability_cvssv3_score: 5, vulnerability_risk_score: 300, vulnerability_cve_ids: '',
    vulnerability_title_tw: titleTw, vulnerability_desc_tw: `${titleTw} 說明`, vulnerability_solution_tw: `${titleTw} 修補`,
  }, VP.弱點描述管理);
  expect(r.status, `建弱點描述 ${vulnId}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}
export const 弱點描述狀態 = async (api: Api, id: number) => (await vcall(api, 'GET', `${VULN_DESC_URL}${id}/`, undefined, VP.弱點描述管理)).status;
export async function 刪弱點描述(api: Api, id: number) {
  const g = await vcall(api, 'GET', `${VULN_DESC_URL}${id}/`, undefined, VP.弱點描述管理);
  if (g.status === 200 && String(g.json?.vulnerability_id ?? '').startsWith('qa-flow')) return vcall(api, 'DELETE', `${VULN_DESC_URL}${id}/`, undefined, VP.弱點描述管理);
}
