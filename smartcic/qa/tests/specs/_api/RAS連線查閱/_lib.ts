// RAS連線查閱 測試共用：批量刪除三頁的建資料、讀回（欄位照 scripts/seed/seed_vpnaudit.mjs，種子 11-04 跑過）。
// 不碰種子（qa-seed-token-*、〔QA-SEED〕開頭的關鍵字與排程），只動自己建、帶 mark 的資料。
import { 缺的表 } from '../../../../scripts/lib/missing_table.cjs';
import { expect } from '@playwright/test';
import type { Api } from '../資產管理/_lib';

export const APP = 'vpnaudit';
export const FW = '/fwauditapi/';

export type RasCase = {
  頁: string;
  url: string;
  path: string;
  資源: string;
  /** 畫面上的篩選框 placeholder；null＝這頁沒有篩選框 */
  關鍵字欄: string | null;
  body: (name: string, ctx: { owner: number }) => unknown;
  /** 刪除時後端會連帶動到的資源：它的資料表不在，這頁就一筆都刪不掉 */
  連帶刪?: string;
  /** 列上看得到的文字 */
  text: (name: string) => string;
};

export const RAS_CASES: RasCase[] = [
  {
    頁: 'RAS Token 管理', url: '/vpnaudit/#/tokenmanager', path: '/tokenmanager', 資源: 'vpntoken/tokenowner', 關鍵字欄: '請輸入 token 名稱',
    // 列表預設只列 token_status=true（保管中），所以建保管中的
    body: (n, { owner }) => ({ token_name: n, token_status: true, token_expiration_date: null, userid: owner }),
    text: (n) => n,
  },
  {
    頁: 'Splunk 關鍵字設定', url: '/vpnaudit/#/splunkpersearch', path: '/splunkpersearch', 資源: 'vpntoken/splunk_presearch', 關鍵字欄: '請輸入標題',
    body: (n) => ({ title: n, descript: n, search_field: 'qa_flow_field', search_value: n, logic: 'AND', status: false, order: 990 }),
    text: (n) => n,
  },
  {
    頁: 'RASToken同步排程', url: '/vpnaudit/#/vpnTokenSchedule', path: '/vpnTokenSchedule', 資源: 'celery/syncidmvpntoken-scheduler', 關鍵字欄: null, 連帶刪: 'celery/idmsplunkaudit-scheduler',
    // 停用、不刪 Token、不寄信（同種子的 OFF）
    body: (n) => ({ task_email_enabled: false, task_email_to: [], task_success_send_email: false, status: 'disabled', crontab_display: '0 3 * * *', title: n, description: n, token_deletion_days: 0 }),
    text: (n) => n,
  },
];

/** Token 保管者：用種子帳號 qa_ipam_mobile（種子的 Token 也掛它） */
export async function ownerId(api: Api): Promise<number> {
  const r = await api.call('GET', '/authcoreapi/user/?page=1&size=50&search=qa_ipam_mobile', undefined, '/tokenmanager', APP);
  const u = (r.json?.results ?? r.json ?? []).find((x: any) => x.username === 'qa_ipam_mobile');
  expect(u, '找不到種子帳號 qa_ipam_mobile（先跑 node scripts/seed/seed_basicsetting.mjs）').toBeTruthy();
  return u.id;
}

export async function 建(api: Api, c: RasCase, name: string, owner: number): Promise<number> {
  const r = await api.call('POST', `${FW}${c.資源}/`, c.body(name, { owner }), c.path, APP);
  expect(r.status, `建 ${c.頁} ${name}：${r.text.slice(0, 200)}`).toBeLessThan(300);
  return r.json.id;
}
/** 建資料前先看刪不刪得掉：刪不掉還建，每跑一次就在受測系統多留 3 筆（12-24）。訊息會被分成「環境」（flow/fail_items.mjs ENV_FAIL） */
export async function 要刪得掉(api: Api, c: RasCase) {
  if (!c.連帶刪) return;
  const r = await api.call('GET', `${FW}${c.連帶刪}/`, undefined, c.path, APP);
  const 表 = 缺的表(r.status, r.text);
  if (表) throw new Error(`受測系統的資料表 ${表} 不存在，${c.頁} 刪除一定回 500（沒有建資料，沒測到批量刪除）`);
}
export const 狀態 = async (api: Api, c: RasCase, id: number) => (await api.call('GET', `${FW}${c.資源}/${id}/`, undefined, c.path, APP)).status;
export const 讀 = async (api: Api, c: RasCase, id: number) => (await api.call('GET', `${FW}${c.資源}/${id}/`, undefined, c.path, APP)).json;
export const 改 = (api: Api, c: RasCase, id: number, data: unknown) => api.call('PATCH', `${FW}${c.資源}/${id}/`, data, c.path, APP);
export const 刪 = (api: Api, c: RasCase, id: number) => api.call('DELETE', `${FW}${c.資源}/${id}/`, undefined, c.path, APP);
