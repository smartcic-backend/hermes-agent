/**
 * 前置資料配方：IP配發許可 › 審核
 *
 * 為什麼需要：審核要有「配發申請」分頁的單才點得到；探索每次重播都可能把第一張核可掉，種子只有一張不夠用。
 * 11-03 業務流程 session 要的是審核「下一步」之後的單筆配發／整批配發選 IP、確認配發後的「提醒」，
 * 所以單子帶 2 筆明細（兩種配發方式都會出現）。
 * 送單的欄位照 API 測試 tests/_agents_trial/_api/資產管理/_lib.ts 的 newApply＋種子的作業系統（空白後端回 400）。
 *
 *   setup   用 API 以 admin 送一張配發申請（申請中），排在列表第一張
 *   enter   不用做事：新單預設排第一
 *   cleanup 單子還在申請中就退回（探索核可掉的就不管，IP 是測試環境的）
 */
const AM = '/assetsmanagerapi/assetsmanager/';
const APPLY_PATH = '/assetsManager/userIpAllotment/apply';
const APPROVE_PATH = '/assetsManager/userIpAllotment/approve';

async function api(baseUrl, method, url, body, path) {
  const tok = (await (await fetch(`${baseUrl}/esmanageapi/auth/login/`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }),
  })).json()).access_token;
  const r = await fetch(baseUrl + url, {
    method, headers: { Authorization: 'Basic ' + tok, 'content-type': 'application/json', App: 'assetsmanager', Path: path },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}

export async function setup(page, { baseUrl }) {
  const name = `QA-探索-配發-${Date.now().toString().slice(-6)}`;
  // AdminName（一級維運）要帶：沒帶的單在畫面核可會顯示成功、背景卻沒配出 IP，單子停在申請中（11-03 實測）
  // 第 1 筆帶 SwitchPort（實體設備）：審核第二步才會出現「配發回覆」，探索才點得到（11-17：SwitchPort 按鈕點了沒反應，探索一直沒碰到）
  const detail = (n) => ({ IP: true, Hostname: `QA-EXPLORE-${n}`, AdminName: process.env.TEST_USERNAME, ApplyNotes: name, OsType: 'QA-SEED-Windows',
    ...(n === 1 ? { DeviceType: false, SwitchPort: true, SwitchPortDesc: `${name}-SP說明` } : {}) });
  const r = await api(baseUrl, 'POST', `${AM}ip-apply/`, {
    details: [detail(1), detail(2)], ApplyName: process.env.TEST_USERNAME, ApplyReason: name, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '',
  }, APPLY_PATH);
  if (r.status !== 201) throw new Error(`送配發申請失敗 HTTP ${r.status}：${JSON.stringify(r.json).slice(0, 200)}`);
  return { baseUrl, name, code: r.json?.ApplyCode };
}

export async function enter() {}

export async function cleanup(page, ctx) {
  if (!ctx.code) return '建單時沒拿到單號';
  const doc = await api(ctx.baseUrl, 'GET', `${AM}ip-apply/${ctx.code}/`, undefined, APPLY_PATH);
  if (doc.json?.ApplyStatus !== 'allotment') return null;
  const r = await api(ctx.baseUrl, 'POST', `${AM}apply-update/cancel-apply/`, { code: ctx.code, reason: 'QA-探索收尾' }, APPROVE_PATH);
  return r.status < 300 ? null : `退回失敗 HTTP ${r.status}`;
}
