// 流程：查詢與報表 → 報表排程管理｜代號：F25｜頁面：查詢與報表
// F25 資產管理 › 查詢與報表 → 報表排程管理（API 版）。畫面版在 _flow/資產管理/F25_查詢與報表排程.flow.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F25：設條件（Hostname＝自己那顆）→ 新增報表 → 報表排程管理 找得到 → 暫停 → 啟動 → 複製（新的一筆、原本的不變）→ 刪除。
// 文件中心「報表排程管理」：複製＝開新增視窗、帶入原排程設定；暫停／啟動＝系統依啟用狀態判斷要不要自動執行。
// 請求格式照 11-20 F25 畫面版 trace 前端實際送的（也同 .89 上已存在的報表排程）（GET /esmanageapi/celery/send-mail/）：條件放 query_body.filter（pandas 運算式，同 查詢與報表 的 stats/ip-stats）。
import { test, expect } from '../../../fixtures';
import { Api, ADMIN, mark } from './_lib';

const API = '/esmanageapi/celery/send-mail/';
const P_TASK = '/assetsManager/IpStatusFilterTask';
const P_QUERY = '/assetsManager/IpStatusFilter';

test('F25 查詢與報表：Hostname 條件 → 新增報表 → 排程管理找得到 → 暫停／啟動 → 複製 → 刪除', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await Api.as(page);
  const m = mark('F25');
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN, m, `${m}-H`)).status).toBe(201);
  const ids: number[] = [];
  try {
    // 1. 查詢與報表：條件 Hostname 包含 mark → 只查到自己那顆
    const filter = `apply_Hostname.str.contains("${m}-H", case=False, na=False)`;
    const q = await api.post('/assetsmanagerapi/assetsmanager/stats/ip-stats/', { filter, columns: [] }, P_QUERY); // 前端送的格式（11-20 F25 畫面版 trace），少 columns 會 500
    expect(q.status, q.text).toBe(200);
    expect((q.json?.data ?? []).map((r: any) => r.ip), '條件查不到自己那顆').toEqual([ip]);

    // 2. 新增報表（條件帶進 query_body）
    const body = {
      title: m, description: m, status: 'active', schedule_type: 'crontab', crontab_display: '0 * * * *',
      subject: m, to_mail: 'qa_ipam_mobile@example.com', cc_mail: '', bcc_mail: '',
      query_body: JSON.stringify({ filter }),
      columns_rename: { ip: 'IPAddress', apply_Hostname: 'Hostname', order: ['IPAddress', 'Hostname'] },
    };
    const c = await api.post(API, body, P_QUERY);
    expect(c.status, `新增報表：${c.text}`).toBe(201);
    ids.push(c.json.id);

    // 3. 報表排程管理：清單找得到，條件是剛設的
    const list = async () => (await api.get(`${API}?ordering=`, P_TASK)).json as any[];
    const mine = (await list()).filter((x) => x.title === m);
    expect(mine, '報表排程管理找不到剛新增的報表').toHaveLength(1);
    expect(JSON.parse(mine[0].query_body).filter).toBe(filter);
    expect(mine[0].status).toBe('active');

    // 4. 暫停 → 啟動，讀回狀態跟著變
    for (const st of ['disabled', 'active']) {
      const r = await api.call('PATCH', `${API}${ids[0]}/`, { status: st }, P_TASK);
      expect(r.status, r.text).toBe(200);
      expect((await api.get(`${API}${ids[0]}/`, P_TASK)).json.status).toBe(st);
    }

    // 5. 複製：帶原本的設定新增一筆（畫面上是開新增視窗帶入原值，名稱改掉再存）
    const orig = (await api.get(`${API}${ids[0]}/`, P_TASK)).json;
    const { id: _i, task: _t, created_at: _c, updated_at: _u, last_run_at: _l, next_run_at: _n, total_run_count: _r, created_by: _b, domain: _d, ...copyBody } = orig;
    const cp = await api.post(API, { ...copyBody, title: `${m}-複製` }, P_TASK);
    expect(cp.status, `複製：${cp.text}`).toBe(201);
    ids.push(cp.json.id);
    const after = await list();
    const copied = after.find((x) => x.id === cp.json.id);
    expect(copied.query_body, '複製出來的條件不一樣').toBe(orig.query_body);
    expect(copied.crontab_display).toBe(orig.crontab_display);
    const still = after.find((x) => x.id === ids[0]);
    expect(still.title, '複製後原本那筆被改到').toBe(m);
    expect(still.updated_at).toBe(orig.updated_at);
  } finally {
    for (const id of ids) await api.call('DELETE', `${API}${id}/`, undefined, P_TASK);
    await api.easyRevoke([ip]);
  }
  expect(((await api.get(`${API}?ordering=`, P_TASK)).json as any[]).filter((x) => x.title.startsWith(m)), '刪除後還在').toHaveLength(0);
});
