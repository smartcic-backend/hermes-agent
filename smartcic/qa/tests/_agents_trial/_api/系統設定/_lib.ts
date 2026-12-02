// 系統設定 測試共用：帳號、角色、部門、標籤、紀錄 建、讀、清。
// 鐵律（系統設定.md）：只動自己建的 qa_flow_ 帳號、QA-FLOW 角色／部門／標籤，不碰 admin 和既有資料。
import { expect } from '@playwright/test';
import type { Api } from '../資產管理/_lib';

export const USER_URL = '/authcoreapi/user/';
export const ROLE_URL = '/authcoreapi/role-menu/role-perms/';
export const DEP_URL = '/authcoreapi/dep-manager/';
export const TAG_URL = '/authcoreapi/tags/tag-management/';
export const ACTION_AUDIT_URL = '/authcoreapi/action-audit/';
export const ACCESS_LOGS_URL = '/authcoreapi/access-logs/';

export const call = (api: Api, m: string, u: string, b?: unknown, path = '/system/roleManage') =>
  api.call(m, u, b, path, 'basicsetting');

// ── 角色管理 ──
export async function 建角色(api: Api, title: string, enabled: boolean): Promise<number> {
  expect(title.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的角色').toBe(true);
  const r = await call(api, 'POST', ROLE_URL, {
    title,
    description: title,
    is_enabled: enabled,
    back_permissions: [],
    front_permissions: [],
    module_permissions: [],
  });
  expect(r.status, `建角色 ${title}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}
export const 角色狀態 = async (api: Api, id: number) => (await call(api, 'GET', `${ROLE_URL}${id}/`)).status;
export const 刪角色 = (api: Api, id: number) => call(api, 'DELETE', `${ROLE_URL}${id}/`);

export async function 清角色(api: Api, ids: number[]) {
  for (const id of ids) {
    const g = await call(api, 'GET', `${ROLE_URL}${id}/`);
    if (g.status !== 200) continue;
    if (!String(g.json?.title ?? '').startsWith('QA-FLOW')) continue;
    if (g.json?.is_enabled) await call(api, 'PATCH', `${ROLE_URL}${id}/`, { is_enabled: false });
    await call(api, 'DELETE', `${ROLE_URL}${id}/`);
  }
}

// ── 帳號管理 ──
export async function 建帳號(api: Api, username: string, password = 'QaFlowPassword123!', active = true): Promise<number> {
  expect(username.startsWith('qa_flow_'), '只能建 qa_flow_ 開頭的帳號').toBe(true);
  const body = {
    username,
    password,
    roles: [],
    first_name: username,
    last_name: 'QA',
    telephone: '',
    cellphone: '',
    email: `${username}@example.com`,
    is_active: active,
    is_staff: true,
    is_admin: false,
    auth_type: 'local',
    location: '',
    display_name: username,
    extension: '',
    ldap_set: '',
    is_head: false,
    head_department: '',
    department: '',
    domain: 1,
  };
  const r = await call(api, 'POST', USER_URL, body, '/membermanager');
  expect(r.status, `建帳號 ${username}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}

export const 讀帳號 = async (api: Api, id: number) =>
  (await call(api, 'GET', `${USER_URL}${id}/`, undefined, '/membermanager')).json;

export const 停用帳號 = async (api: Api, id: number) =>
  call(api, 'PATCH', `${USER_URL}${id}/`, { is_active: false }, '/membermanager');

export const 啟用帳號 = async (api: Api, id: number) =>
  call(api, 'PATCH', `${USER_URL}${id}/`, { is_active: true }, '/membermanager');

export const 刪帳號 = (api: Api, id: number) =>
  call(api, 'DELETE', `${USER_URL}${id}/`, undefined, '/membermanager');

export async function 清帳號(api: Api, usernames: string[]) {
  for (const u of usernames) {
    const r = await call(api, 'GET', `${USER_URL}?search=${encodeURIComponent(u)}`, undefined, '/membermanager');
    const list = Array.isArray(r.json) ? r.json : r.json?.results ?? [];
    for (const item of list) {
      if (item.username === u && item.username.startsWith('qa_flow_')) {
        await 刪帳號(api, item.id);
      }
    }
  }
}

// ── 部門管理 ──
export async function 建部門(api: Api, name: string, parentId: number | null = null, active = true): Promise<number> {
  expect(name.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的部門').toBe(true);
  const body = {
    name,
    description: name,
    parent_department: parentId,
    status: active,
    manager_name: 'QA主管',
    manager_id: 'qa_manager',
    manager_code: 'QA001',
    manager_email: 'qa_manager@example.com',
  };
  const r = await call(api, 'POST', DEP_URL, body, '/depManage');
  expect(r.status, `建部門 ${name}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}

export const 讀部門 = async (api: Api, id: number) =>
  (await call(api, 'GET', `${DEP_URL}${id}/`, undefined, '/depManage')).json;

export const 刪部門 = (api: Api, id: number) =>
  call(api, 'DELETE', `${DEP_URL}${id}/`, undefined, '/depManage');

export async function 清部門(api: Api, ids: number[]) {
  // 先刪子再刪父（逆序）
  for (const id of [...ids].reverse()) {
    const g = await call(api, 'GET', `${DEP_URL}${id}/`, undefined, '/depManage');
    if (g.status === 200 && String(g.json?.name ?? '').startsWith('QA-FLOW')) {
      await 刪部門(api, id);
    }
  }
}

// ── 標籤管理 ──
export async function 建標籤(api: Api, name: string, module = 'assetsmanager', active = true): Promise<number> {
  expect(name.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的標籤').toBe(true);
  const body = {
    name,
    description: name,
    module,
    status: active,
    parent_tag: null,
  };
  const r = await call(api, 'POST', TAG_URL, body, '/tagmanager');
  expect(r.status, `建標籤 ${name}：${r.text.slice(0, 200)}`).toBe(201);
  return r.json.id;
}

export const 讀標籤 = async (api: Api, id: number) =>
  (await call(api, 'GET', `${TAG_URL}${id}/`, undefined, '/tagmanager')).json;

export const 刪標籤 = (api: Api, id: number) =>
  call(api, 'DELETE', `${TAG_URL}${id}/`, undefined, '/tagmanager');

export async function 清標籤(api: Api, ids: number[]) {
  for (const id of ids) {
    const g = await call(api, 'GET', `${TAG_URL}${id}/`, undefined, '/tagmanager');
    if (g.status === 200 && String(g.json?.name ?? '').startsWith('QA-FLOW')) {
      await 刪標籤(api, id);
    }
  }
}

// ── 稽核與紀錄 ──
export async function 查操作紀錄(api: Api, params: { username?: string; action?: string; size?: number } = {}) {
  const query = new URLSearchParams();
  if (params.username) query.append('user', params.username);
  if (params.action) query.append('action', params.action);
  query.append('size', String(params.size ?? 20));
  const r = await call(api, 'GET', `${ACTION_AUDIT_URL}?${query.toString()}`, undefined, '/actionAudit');
  return Array.isArray(r.json) ? r.json : r.json?.results ?? [];
}

export async function 查登入紀錄(api: Api, username: string, size = 10) {
  const r = await call(api, 'GET', `${ACCESS_LOGS_URL}?search=${encodeURIComponent(username)}&size=${size}`, undefined, '/logrecord');
  return Array.isArray(r.json) ? r.json : r.json?.results ?? [];
}
