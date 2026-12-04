// 資產組態與風險（gcb）測試共用：排程（celery/cpe-cve-scheduler）、範本（gcb/twgcb_query_template）建、讀、清。
// 只動自己建的 QA-FLOW 資料；種子（QA-SEED）只讀不改。規格：系統知識/業務流程/資產組態與風險.md。
import { expect } from '@playwright/test';
import type { Api } from '../資產管理/_lib';

export const SCHED = '/assetsmanagerapi/celery/cpe-cve-scheduler/';
export const TPL = '/assetsmanagerapi/gcb/twgcb_query_template/';
export const PAGE = { 排程: '/gcbSchedule', 範本: '/templateManage', 比對: '/compareCheck' };
export const gcb = (api: Api, m: string, u: string, b?: unknown, path = '/') => api.call(m, u, b, path, 'gcb');
export const markG = (tag: string) => `QA-FLOW-${tag}-${Date.now().toString(36).toUpperCase()}`;

/** 建一筆「資產組態範本比對」排程（每日 03:00；預設停用 disabled，啟動＝active） */
export async function 建排程(api: Api, title: string, status: 'disabled' | 'active' = 'disabled'): Promise<number> {
  expect(title.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的排程').toBe(true);
  const r = await gcb(api, 'POST', SCHED, { task_type: 'gcb_compare', title, description: title, status, schedule_type: 'crontab', crontab_display: '0 3 * * *', task_email_enabled: false, task_email_to: [] }, PAGE.排程);
  expect(r.status, `建排程 ${title}：${r.text.slice(0, 300)}`).toBe(201);
  return r.json.id;
}
export const 讀排程 = async (api: Api, id: number) => (await gcb(api, 'GET', `${SCHED}${id}/`, undefined, PAGE.排程)).json;
export async function 找排程(api: Api, title: string): Promise<any[]> {
  const r = await gcb(api, 'GET', `${SCHED}?page=1&size=500`, undefined, PAGE.排程);
  expect(r.status).toBe(200);
  return (r.json?.results ?? []).filter((x: any) => x.title === title);
}
/** 清掉標題以 prefix 開頭的排程（只限 QA-FLOW） */
export async function 清排程(api: Api, prefix: string) {
  expect(prefix.startsWith('QA-FLOW')).toBe(true);
  const r = await gcb(api, 'GET', `${SCHED}?page=1&size=500`, undefined, PAGE.排程);
  for (const s of (r.json?.results ?? []).filter((x: any) => String(x.title).startsWith(prefix))) await gcb(api, 'DELETE', `${SCHED}${s.id}/`, undefined, PAGE.排程);
}

/** 用種子的 GCB 項目建一個範本（種子 seed_gcb.mjs 要先跑過） */
export async function 建範本(api: Api, name: string, active = true): Promise<number> {
  expect(name.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的範本').toBe(true);
  const seed = (await gcb(api, 'GET', `${TPL}?page=1&size=500`, undefined, PAGE.範本)).json?.results?.find((x: any) => x.name === 'QA-SEED 組態範本');
  expect(seed, '找不到種子範本「QA-SEED 組態範本」：先跑 node scripts/seed/seed_gcb.mjs').toBeTruthy();
  const r = await gcb(api, 'POST', TPL, { name, gcb_type_code: seed.gcb_type_code, product_name: seed.product_name, gcb_ids: seed.gcb_ids, gcb_names: seed.gcb_names, description: name, is_active: active }, PAGE.範本);
  expect(r.status, `建範本 ${name}：${r.text.slice(0, 300)}`).toBe(201);
  return r.json.id;
}
export const 讀範本 = async (api: Api, id: number) => (await gcb(api, 'GET', `${TPL}${id}/`, undefined, PAGE.範本)).json;
export async function 清範本(api: Api, ids: number[]) {
  for (const id of ids) {
    const t = await 讀範本(api, id);
    if (String(t?.name ?? '').startsWith('QA-FLOW')) await gcb(api, 'DELETE', `${TPL}${id}/`, undefined, PAGE.範本);
  }
}
