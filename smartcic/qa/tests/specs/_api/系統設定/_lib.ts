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
// 〔實測 2026-12-22〕畫面「編輯使用者」的角色是必填：沒掛角色的帳號在畫面上改什麼都存不了（S01、S02 卡在這）。
// 掛一般員工角色 twmuser，跟種子 seed_basicsetting 的 qa_no_ipam 一樣。
const 一般員工角色 = 'twmuser';
async function 角色ID(api: Api, title: string): Promise<number> {
  const r = await call(api, 'GET', ROLE_URL);
  const list = (Array.isArray(r.json) ? r.json : r.json?.results ?? []) as { id: number; title: string }[];
  const id = list.find((x) => x.title === title)?.id;
  expect(id, `找不到角色 ${title}（跑 scripts/seed/seed_basicsetting.mjs 確認角色存在）`).toBeTruthy();
  return id!;
}

export async function 建帳號(api: Api, username: string, password = 'QaFlowPassword123!', active = true): Promise<number> {
  expect(username.startsWith('qa_flow_'), '只能建 qa_flow_ 開頭的帳號').toBe(true);
  const body = {
    username,
    password,
    roles: [await 角色ID(api, 一般員工角色)],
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

/**
 * 改密碼，照前端「編輯使用者」儲存的送法：整份帳號資料＋password 一起 PATCH。
 * 〔實測 2026-12-22〕只送 { password } 後端回 500 KeyError（不論有沒有角色）；畫面送的是下面這些欄位
 */
export async function 改密碼(api: Api, id: number, password: string) {
  const u = await 讀帳號(api, id);
  const keys = ['username', 'roles', 'first_name', 'last_name', 'telephone', 'cellphone', 'email', 'is_active', 'is_staff', 'is_admin',
    'auth_type', 'location', 'display_name', 'extension', 'is_head', 'head_department', 'domain'] as const;
  const body: Record<string, unknown> = Object.fromEntries(keys.map((k) => [k, u[k]]));
  body.roles = (u.roles ?? []).map((r: any) => (typeof r === 'object' ? r.id : r));
  body.password = password;
  return call(api, 'PATCH', `${USER_URL}${id}/`, body, '/membermanager');
}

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
// 欄位照 .89 列表 API 回的系統原有資料（12-22 實測）：identify（部門代碼，必填）、name、is_active、parent、boss_*。
// 以前寫的 description／parent_department／status／manager_* 都不是這支 API 的欄位，會回 400「identify 必填」。
export async function 建部門(api: Api, name: string, parentId: number | null = null, active = true): Promise<number> {
  expect(name.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的部門').toBe(true);
  const body = {
    identify: name,
    name,
    parent: parentId,
    is_active: active,
    boss_name: 'QA主管',
    boss_id: 'qa_manager',
    boss_emp_no: 'QA001',
    boss_email: 'qa_manager@example.com',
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
// 欄位照 .89 列表 API 回的系統原有資料（12-22 實測）：tag_name、tag_table（資產標籤是 'assets'）、descript、is_active、parent。
// 以前寫的 name／module／status／parent_tag 會回 400「tag_name、tag_table 必填」。
export async function 建標籤(api: Api, name: string, table = 'assets', active = true): Promise<number> {
  expect(name.startsWith('QA-FLOW'), '只能建 QA-FLOW 開頭的標籤').toBe(true);
  const body = {
    tag_name: name,
    tag_table: table,
    descript: name,
    is_active: active,
    parent: null,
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
    if (g.status === 200 && String(g.json?.tag_name ?? '').startsWith('QA-FLOW')) {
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

/**
 * 某帳號的登入(出)紀錄，照「登入(出)紀錄」頁的查法：access-logs/?view_all=true&page=1&size=N（新的在前）。
 * 〔實測 2026-12-22〕紀錄只有 user（帳號 id），沒有帳號名稱，畫面另外抓帳號列表換名字；search 參數沒作用。
 * 以前用帳號名稱比對，永遠找不到
 */
export async function 查登入紀錄(api: Api, userId: number, size = 100) {
  const r = await call(api, 'GET', `${ACCESS_LOGS_URL}?view_all=true&page=1&size=${size}`, undefined, '/logrecord');
  const list = Array.isArray(r.json) ? r.json : r.json?.results ?? [];
  return list.filter((l: any) => l.user === userId);
}
