/**
 * 前置資料配方：SNMP Scan 排程、Nmap Scan 排程
 *
 * 為什麼需要：探索會點第一列的「刪除」和「勾選第一列 → 刪除已選」。這兩頁的資料是重置時帶進來的真排程，
 * 種子不會建；11-04 連跑 4 次探索把 SNMP Scan 排程刪光（使用者同意改成探索只刪自己建的）。
 * 新建的排在列表第一列（id 由大到小），所以：
 *   setup   用 API 建一筆停用、一年只跑一次（1/1 03:00）的排程，網段用種子的 192.0.2.0/24，不會真的去掃
 *   enter   每次重新載入後檢查自己建的還在不在，被刪了就再建一筆、重新整理，第一列永遠是自己的
 *   cleanup 刪掉所有自己建的（best-effort）
 * 欄位照 API 文件 /esmanageapi/schema/ 的 SnmpResultStoredSchedulerTaskModel，Nmap 照 .89 現有排程的欄位。
 */
const NAMES = { snmp: 'SNMP', nmap: 'Nmap' };
const PATHS = { snmp: '/scan/snmpscan', nmap: '/scan/ScanTask' };
const COMMON = { description: 'QA 探索前置資料，探索完會刪', status: 'disabled', schedule_type: 'crontab', crontab_display: '0 3 1 1 *', task_email_enabled: false, task_email_to: [], task_success_send_email: false, overwrite: false };
const BODY = {
  snmp: { ...COMMON, version: 'v2', read_community: ['public'], port: 161, network: ['192.0.2.0/24'] },
  nmap: { ...COMMON, scan_mod: 'icmp-only', scan_host_range: '192.0.2.0/24', scan_host_port: '', scan_host_exclude: '', scan_speed: 'T3', scan_delay: '', scan_args: '-sn -PE' },
};

async function api(baseUrl, kind, method, url, body) {
  const tok = (await (await fetch(`${baseUrl}/esmanageapi/auth/login/`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }),
  })).json()).access_token;
  const r = await fetch(baseUrl + url, {
    method, headers: { Authorization: 'Basic ' + tok, 'content-type': 'application/json', App: 'assetsmanager', Path: PATHS[kind] },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}

async function create(ctx) {
  const title = `QA-探索-${NAMES[ctx.kind]}-${Date.now().toString().slice(-6)}`;
  const r = await api(ctx.baseUrl, ctx.kind, 'POST', `/esmanageapi/celery/${ctx.kind}-result-stored/`, { ...BODY[ctx.kind], title });
  if (r.status !== 201) throw new Error(`建${NAMES[ctx.kind]}排程失敗 HTTP ${r.status}：${JSON.stringify(r.json).slice(0, 200)}`);
  ctx.ids.push(r.json.id);
  ctx.name = title;
  return r.json.id;
}

const setupFor = (kind) => async (page, { baseUrl }) => {
  const ctx = { kind, baseUrl, ids: [] };
  await create(ctx);
  return ctx;
};

export const setupSnmp = setupFor('snmp');
export const setupNmap = setupFor('nmap');

export async function enter(page, ctx) {
  const id = ctx.ids.at(-1);
  const r = await api(ctx.baseUrl, ctx.kind, 'GET', `/esmanageapi/celery/${ctx.kind}-result-stored/${id}/`);
  if (r.status !== 404) return;
  await create(ctx);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.waitForTimeout(2000);
}

export async function cleanup(page, ctx) {
  const fails = [];
  for (const id of ctx.ids) {
    const r = await api(ctx.baseUrl, ctx.kind, 'DELETE', `/esmanageapi/celery/${ctx.kind}-result-stored/${id}/`);
    if (r.status >= 300 && r.status !== 404) fails.push(`${id}: HTTP ${r.status}`);
  }
  return fails.length ? `刪不掉：${fails.join('、')}` : null;
}
