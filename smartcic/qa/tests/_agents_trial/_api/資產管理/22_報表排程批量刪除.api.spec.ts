// 流程：查詢與報表 → 報表排程管理：新增 3 筆 → 勾 2 筆刪除已選 → 刪剩下那筆｜代號：F40｜頁面：查詢與報表、報表排程管理
// F40 資產管理 › 查詢與報表 → 報表排程管理：新增 3 筆報表 → 勾前 2 筆刪除已選（API 版）。畫面版在 _flow/資產管理/F40_報表排程批量刪除.flow.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F40（使用者工單描述）＋ F36（〔實測 11-13〕前端對每筆各送 DELETE <資源>/<id>/，沒有批次 API）。
// 預期結果：勾的 2 筆讀回 404、列表篩不到；沒勾的第 3 筆還在；清理後 3 筆都不留。
// 請求格式同 19_查詢與報表排程（條件放 query_body.filter）。
import { test, expect } from '../../../fixtures';
import { Api, ADMIN, mark } from './_lib';

const API = '/esmanageapi/celery/send-mail/';
const P_TASK = '/assetsManager/IpStatusFilterTask';
const P_QUERY = '/assetsManager/IpStatusFilter';

test('F40 報表排程管理：新增 3 筆 → 連刪勾的 2 筆 → 讀回 404，沒勾的還在 → 清理不留', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await Api.as(page);
  const m = mark('F40');
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN, m, `${m}-H`)).status).toBe(201);
  const ids: number[] = [];
  const status = async (id: number) => (await api.get(`${API}${id}/`, P_TASK)).status;
  const mine = async () => ((await api.get(`${API}?ordering=`, P_TASK)).json as any[]).filter((x) => x.title.startsWith(m));
  try {
    // 1. 查詢與報表：Hostname 條件
    const filter = `apply_Hostname.str.contains("${m}-H", case=False, na=False)`;
    const q = await api.post('/assetsmanagerapi/assetsmanager/stats/ip-stats/', { filter, columns: [] }, P_QUERY);
    expect(q.status, q.text).toBe(200);
    expect((q.json?.data ?? []).map((r: any) => r.ip)).toEqual([ip]);

    // 2. 新增 3 筆（名稱帶同一個 mark）
    for (const x of 'ABC') {
      const t = `${m}${x}`;
      const c = await api.post(API, {
        title: t, description: t, status: 'active', schedule_type: 'crontab', crontab_display: '0 * * * *',
        subject: t, to_mail: 'qa_ipam_mobile@example.com', cc_mail: '', bcc_mail: '',
        query_body: JSON.stringify({ filter }),
        columns_rename: { ip: 'IPAddress', apply_Hostname: 'Hostname', order: ['IPAddress', 'Hostname'] },
      }, P_QUERY);
      expect(c.status, `新增報表 ${t}：${c.text}`).toBe(201);
      ids.push(c.json.id);
    }
    expect(await mine(), '報表排程管理用 mark 應篩到 3 筆').toHaveLength(3);

    // 3. 勾前 2 筆 → 刪除已選（前端對每筆各送一個 DELETE）
    for (const id of ids.slice(0, 2)) expect((await api.call('DELETE', `${API}${id}/`, undefined, P_TASK)).status, `刪 ${id}`).toBeLessThan(300);
    expect(await Promise.all(ids.map(status)), '勾的 2 筆 404、沒勾的 200').toEqual([404, 404, 200]);
    expect((await mine()).map((x) => x.id), '列表篩 mark 只剩沒勾的那筆').toEqual([ids[2]]);

    // 4. 刪掉剩下那筆
    expect((await api.call('DELETE', `${API}${ids[2]}/`, undefined, P_TASK)).status).toBeLessThan(300);
    expect(await mine(), '清理後 3 筆都不留').toHaveLength(0);
  } finally {
    for (const id of ids) if ((await status(id)) === 200) await api.call('DELETE', `${API}${id}/`, undefined, P_TASK);
    await api.easyRevoke([ip]);
  }
});
