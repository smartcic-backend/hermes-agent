// 流程：掃描排程真的會跑、暫停會停｜代號：F31b｜頁面：—
// F31b 資產管理 › Nmap Scan 排程、SNMP Scan 排程：排程真的會跑、暫停後不再跑（API 版）。畫面版在 _flow/資產管理/F31b_排程執行紀錄.flow.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F31b（使用者 11-20：排程設最短，看有沒有新增成功、紀錄有沒有執行紀錄、暫停有沒有停）。
// 「紀錄」來源：文件中心 Nmap Scan 排程「紀錄：查看該筆排程的掃描執行紀錄，確認排程是否正常執行」；
//   畫面「scan 歷史紀錄」視窗打 GET /authcoreapi/celery/task-exec-record/?task_id=<排程id>&periodic_task=<排程.task>（11-20 probe）。
// 只驗「有沒有跑」，不驗掃描結果：.89 掃不到東西，SNMP 紀錄會是「Scan failed」（11-20 現有排程實際如此），也算執行過。
// 範圍用文件網段 192.0.2.0/29，排程一律自己建、自己刪。
import { test, expect } from '../../../fixtures';
import { Api, AM, mark, 排程, 紀錄筆數, 觀察, 紀錄開始時間, 暫停後才開始 } from './_lib';

const P_PARAM = '/scan/parameter';
const r0 = (t: number) => new Date(t).toISOString();

test('F31b 排程每分鐘跑：Nmap、SNMP 都有執行紀錄 → 暫停後 2 分鐘內不再多', async ({ page }) => {
  test.setTimeout(480_000);
  const api = await Api.as(page);
  const m = mark('F31b');
  const nmapArgs = `-sn --host-timeout ${Date.now().toString().slice(-4)}s`;
  const p = await api.post(`${AM}scan-parameter/`, { ParameterName: m, ParameterDesc: m, ParameterNmap: nmapArgs }, P_PARAM);
  expect(p.status, p.text).toBe(201);
  const ids: Partial<Record<keyof typeof 排程, number>> = {};
  try {
    const common = { description: m, status: 'active', schedule_type: 'crontab', crontab_display: '* * * * *' };
    const n = await api.post(排程.nmap.api, { ...common, title: `${m}-NMAP`, scan_mod: 'custom', scan_args: nmapArgs, scan_host_range: '192.0.2.0/29', scan_speed: 'T4' }, 排程.nmap.path);
    expect(n.status, `新增 Nmap 排程：${n.text}`).toBe(201);
    ids.nmap = n.json.id;
    const s = await api.post(排程.snmp.api, { ...common, title: `${m}-SNMP`, version: 'v2', port: 161, read_community: ['public'], network: ['192.0.2.0/29'] }, 排程.snmp.path);
    expect(s.status, `新增 SNMP 排程：${s.text}`).toBe(201);
    ids.snmp = s.json.id;

    // 1. 每分鐘跑一次 → 3 分鐘內兩個都要有紀錄
    for (const k of ['nmap', 'snmp'] as const) {
      await expect.poll(() => 紀錄筆數(api, k, ids[k]!), { timeout: 200_000, intervals: [10_000], message: `${k} 排程啟動 3 分鐘還沒有執行紀錄` }).toBeGreaterThan(0);
    }
    // 2. 暫停 → 讀回 disabled
    const pausedAt: Record<string, number> = {}; // 用伺服器的 updated_at，不用本機時鐘（兩邊時間可能不一致）
    for (const k of ['nmap', 'snmp'] as const) {
      const r = await api.call('PATCH', `${排程[k].api}${ids[k]}/`, { status: 'disabled' }, 排程[k].path);
      expect(r.status, r.text).toBe(200);
      pausedAt[k] = Date.parse(r.json.updated_at);
      expect((await api.get(`${排程[k].api}${ids[k]}/`, 排程[k].path)).json.status).toBe('disabled');
    }
    // 3. 觀察 3 分鐘：暫停 60 秒後不能再有新開始的執行（見 _lib 暫停後才開始）
    await 觀察(180_000);
    for (const k of ['nmap', 'snmp'] as const) {
      const starts = await 紀錄開始時間(api, k, ids[k]!);
      test.info().annotations.push({ type: `${k} 執行開始時間（暫停於 ${r0(pausedAt[k])}）`, description: starts.join('、') });
      expect(暫停後才開始(starts, pausedAt[k]), `${k} 暫停 1 分鐘後還有新的執行`).toEqual([]);
    }
  } finally {
    for (const k of ['nmap', 'snmp'] as const) if (ids[k]) await api.call('DELETE', `${排程[k].api}${ids[k]}/`, undefined, 排程[k].path);
    await api.call('DELETE', `${AM}scan-parameter/${p.json.id}/`, undefined, P_PARAM);
  }
});
