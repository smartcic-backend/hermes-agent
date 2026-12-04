// 流程：IP配發：退回｜代號：F02｜頁面：IP配發許可
// 流程：IP配發：抽單｜代號：F03｜頁面：IP配發申請
// 流程：IP配發：重新申請｜代號：F04｜頁面：IP配發申請
// 流程：IP回收：退回、抽單｜代號：F07｜頁面：IP回收申請、IP回收許可
// 流程：IP回收：重新申請｜代號：F08｜頁面：IP回收申請
// 流程：資產負責人變更：退回、抽單｜代號：F11｜頁面：資產負責人變更
// 流程：資產負責人變更：重新申請｜代號：F12｜頁面：資產負責人變更
// F02／F03／F04（IP配發）、F07／F08（IP回收）、F11／F12（資產負責人變更）：退回、抽單、重新申請（畫面版）。
// API 版在 _api/資產管理/01_配發、02_回收、03_變更。規格：系統知識/業務流程/資產管理.md。
// 前置（建原單）、清理用 API；退回、抽單、重新申請用畫面點。三種單流程一樣，差在頁面、單號欄位、視窗名稱，所以用一張表跑。
// 畫面操作取自產頁面物件 session 11-04 說明：抽單＝申請中 列操作「抽單」→ 確認視窗（model 叫「提醒｜回收」，名字跟著圖示）按「確認」；
//   退回＝許可／核可頁「審核」→（配發要先「下一步」）→「退回」→「提醒｜退回」填原因 → 退回；
//   重新申請＝已抽單／已退回 列操作「重新申請」，配發開複製表單（下一步 → 送出申請）、回收重選 IP、負責人變更重選人。
// 〔待實測〕重新申請開出來的視窗標題：配發先用「新增IP配發申請表」、回收「新增IP回收表單」、負責人變更「（無標題）｜複製」，.89 恢復後確認。
import { test, expect, type Page } from '@playwright/test';
import { Api, AM, PATH, ADMIN, EMP, mark, inTab } from '../../_api/資產管理/_lib';
import type { ListPage } from '../../../../pom/lib/ListPage';
import { IP配發申請頁 } from '../../../../pom/pages/IP配發申請頁';
import { IP配發許可頁 } from '../../../../pom/pages/IP配發許可頁';
import { IP回收申請頁 } from '../../../../pom/pages/IP回收申請頁';
import { IP回收許可頁 } from '../../../../pom/pages/IP回收許可頁';
import { 資產負責人變更頁 } from '../../../../pom/pages/資產負責人變更頁';
import { 資產負責人核可頁 } from '../../../../pom/pages/資產負責人核可頁';
import { 選回收IP } from '../../../../pom/lib/回收IP';
import { 搜負責人變更IP, 選新負責人 } from '../../../../pom/lib/選負責人';
import { 關收據 } from './_畫面共用';

type Kind = {
  名稱: string;
  F: { 退回: string; 抽單: string; 重新申請: string };
  api: 'ip-apply' | 'ip-revoke' | 'ip-admin-swap';
  codeKey: string;
  statusKey: string;
  狀態: { 申請中: string; 已抽單: string; 已退回: string };
  path: { 申請: string; 許可: string };
  申請頁: (p: Page) => ListPage;
  許可頁: (p: Page) => ListPage;
  分頁: { 已抽單: string; 已退回: string };
  審核視窗: string;
  審核要先下一步: boolean;
  收據: string;
  /** 建原單，回傳單號；ip 是這張單用到的 IP（配發沒有） */
  建單: (api: Api, m: string) => Promise<{ code: string; ip?: string }>;
  /** 原單沒動到 IP（退回／抽單後 IP 狀態跟申請前一樣） */
  ip沒動: (api: Api, ip?: string) => Promise<void>;
  /** 重新申請視窗開著：補必要的東西 → 送出，回傳送出那個請求 */
  重送: (頁: ListPage, page: Page, ip?: string) => Promise<void>;
};

const 一級 = (row: any) => row.firstipuserlink__username__username;

const KINDS: Kind[] = [
  {
    名稱: 'IP配發', F: { 退回: 'F02', 抽單: 'F03', 重新申請: 'F04' },
    api: 'ip-apply', codeKey: 'ApplyCode', statusKey: 'ApplyStatus',
    狀態: { 申請中: 'allotment', 已抽單: 'draw', 已退回: 'cancel' },
    path: { 申請: PATH.配發申請, 許可: PATH.配發許可 },
    申請頁: (p) => new IP配發申請頁(p), 許可頁: (p) => new IP配發許可頁(p),
    分頁: { 已抽單: '已抽單', 已退回: '已退回' },
    審核視窗: 'IP配發申請', 審核要先下一步: true, 收據: 'IP配發申請表單-<單號>',
    // 作業系統要帶：重新申請送出時作業系統不能空白（400 OsType blank，11-03 實測）；一級維運要帶（業務規則：沒帶核可會配不出 IP）
    建單: async (api, m) => {
      const r = await api.post(`${AM}ip-apply/`, {
        details: [{ IP: true, Hostname: 'QA-HOST-RE', ApplyNotes: m, OsType: 'QA-SEED-Windows', AdminName: ADMIN }],
        ApplyName: api.user, ApplyReason: m, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '',
      }, PATH.配發申請);
      expect(r.status, r.text).toBe(201);
      return { code: r.json.ApplyCode };
    },
    ip沒動: async () => {},
    重送: async (頁) => {
      await 頁.按視窗按鈕('新增IP配發申請表', '下一步');
      await 頁.按視窗按鈕('新增IP配發申請表', '送出申請');
    },
  },
  {
    名稱: 'IP回收', F: { 退回: 'F07', 抽單: 'F07', 重新申請: 'F08' },
    api: 'ip-revoke', codeKey: 'RevokeCode', statusKey: 'RevokeStatus',
    狀態: { 申請中: 'apply', 已抽單: 'draw', 已退回: 'cancel' },
    path: { 申請: PATH.回收申請, 許可: PATH.回收許可 },
    申請頁: (p) => new IP回收申請頁(p), 許可頁: (p) => new IP回收許可頁(p),
    分頁: { 已抽單: '已抽單', 已退回: '已退回' },
    審核視窗: '回收IP申請', 審核要先下一步: false, 收據: 'IP回收申請-<單號>',
    建單: async (api, m) => {
      const [ip] = await api.freeIps(1);
      expect((await api.allocate([ip], ADMIN)).status).toBe(201);
      const r = await api.newRevoke([ip], m);
      expect(r.status, r.text).toBe(201);
      return { code: r.json.RevokeCode, ip };
    },
    ip沒動: async (api, ip) => {
      const row = await api.ip(ip!);
      expect.soft(row.allotted, `${ip} 應該仍已配發`).toBe(true);
      expect.soft(row.locked, `${ip} 應該已解鎖`).toBe(false);
    },
    // 選回收IP 已選的不會再點（不會取消掉）
    重送: async (頁, page, ip) => {
      await 選回收IP(page, [ip!]);
      await 頁.按視窗按鈕('新增IP回收表單', '確認送出');
    },
  },
  {
    名稱: '資產負責人變更', F: { 退回: 'F11', 抽單: 'F11', 重新申請: 'F12' },
    api: 'ip-admin-swap', codeKey: 'SwapCode', statusKey: 'SwapStatus',
    狀態: { 申請中: 'apply', 已抽單: 'draw', 已退回: 'cancel' },
    path: { 申請: PATH.變更申請, 許可: PATH.變更核可 },
    申請頁: (p) => new 資產負責人變更頁(p), 許可頁: (p) => new 資產負責人核可頁(p),
    分頁: { 已抽單: '已抽單', 已退回: '已退回' },
    審核視窗: '資產一級維運變更申請', 審核要先下一步: false, 收據: '資產一級維運變更表單-<單號>',
    建單: async (api, m) => {
      const [ip] = await api.freeIps(1);
      expect((await api.allocate([ip], ADMIN)).status).toBe(201);
      const r = await api.newSwap(ip, ADMIN, EMP, m);
      expect(r.status, r.text).toBe(201);
      return { code: r.json.SwapCode, ip };
    },
    ip沒動: async (api, ip) => {
      const row = await api.ip(ip!);
      expect.soft(一級(row), `${ip} 一級維運應該還是 ${ADMIN}`).toBe(ADMIN);
      expect.soft(row.locked, `${ip} 應該已解鎖`).toBe(false);
    },
    重送: async (頁, page, ip) => {
      await 搜負責人變更IP(page, ip!);
      await 選新負責人(page, ip!, '新一級維運', EMP);
      await 頁.按視窗按鈕('（無標題）｜複製', '送出申請');
    },
  },
];

const 等請求 = (page: Page, re: RegExp) =>
  page.waitForResponse((r) => re.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 60_000 });

for (const k of KINDS) {
  test.describe(k.名稱, () => {
    /** 在 已抽單／已退回 那張原單上按「重新申請」→ 送出；檢查新單在申請中、原單留在原分頁 */
    async function 重新申請(page: Page, api: Api, from: '已抽單' | '已退回', code: string, ip: string | undefined, 清單: string[]) {
      const 申請 = k.申請頁(page);
      await 申請.開啟();
      await 申請.切換分頁(k.分頁[from]);
      await 申請.篩選文字('申請序號', code);
      await 申請.列操作(code, '重新申請');
      const sent = 等請求(page, new RegExp(`/${k.api}/$`));
      await k.重送(申請, page, ip);
      const res = await sent;
      const body = await res.json().catch(() => ({}));
      expect(res.status(), JSON.stringify(body)).toBe(201);
      const again = body[k.codeKey];
      清單.push(again);
      test.info().annotations.push({ type: '新單號', description: again });
      await 關收據(申請, k.收據);
      expect(again, '重新申請要產生新單號').not.toBe(code);
      expect.soft(await inTab(api, k.api, k.statusKey, k.狀態.申請中, again, k.path.申請), `新單 ${again} 應該在申請中`).toBe(true);
      expect.soft(await inTab(api, k.api, k.statusKey, k.狀態[from], code, k.path.申請), `原單 ${code} 應該留在${from}（使用者 11-03：屬正常）`).toBe(true);
    }

    test(`${k.F.抽單}／${k.F.重新申請} ${k.名稱}：畫面抽單 → 已抽單、IP 不動；已抽單 › 重新申請 → 新單在申請中、原單留在已抽單`, async ({ page }) => {
      test.setTimeout(300_000);
      const api = await Api.as(page);
      const m = mark(`${k.名稱}抽單畫面`);
      const { code, ip } = await k.建單(api, m);
      const 清單 = [code];
      test.info().annotations.push({ type: '單號', description: code });
      try {
        const 申請 = k.申請頁(page);
        await 申請.開啟();
        await 申請.切換分頁('申請中');
        await 申請.篩選文字('申請序號', code);
        await 申請.列操作(code, '抽單');
        const drawn = 等請求(page, /\/apply-update\/draw-apply\/$/);
        await 申請.按視窗按鈕('提醒｜回收', '確認');
        expect((await drawn).status(), '抽單送出失敗').toBeLessThan(300);

        expect(await inTab(api, k.api, k.statusKey, k.狀態.已抽單, code, k.path.申請), `${code} 應該在已抽單`).toBe(true);
        expect.soft(await inTab(api, k.api, k.statusKey, k.狀態.申請中, code, k.path.申請), `${code} 不該還在申請中`).toBe(false);
        await k.ip沒動(api, ip);
        // 畫面：已抽單 看得到
        await 申請.開啟();
        await 申請.切換分頁(k.分頁.已抽單);
        await 申請.篩選文字('申請序號', code);
        expect.soft((await 申請.讀取資料列()).some((r) => r.join(' ').includes(code)), `${k.名稱}申請 › 已抽單 找不到 ${code}`).toBe(true);

        await 重新申請(page, api, '已抽單', code, ip, 清單);
      } finally {
        for (const c of 清單.slice(1)) await api.draw(c, k.path.申請).catch(() => {});
        if (ip) await api.easyRevoke([ip]).catch(() => {});
      }
    });

    test(`${k.F.退回}／${k.F.重新申請} ${k.名稱}：畫面退回 → 已退回、退回原因＝填的、IP 不動；已退回 › 重新申請 → 新單在申請中、原單留在已退回`, async ({ page }) => {
      test.setTimeout(300_000);
      const api = await Api.as(page);
      const m = mark(`${k.名稱}退回畫面`);
      const { code, ip } = await k.建單(api, m);
      const 清單 = [code];
      test.info().annotations.push({ type: '單號', description: code });
      const 原因 = `${m}-退回原因`;
      try {
        const 許可 = k.許可頁(page);
        await 許可.開啟();
        await 許可.篩選文字('申請序號', code);
        await 許可.列操作(code, '審核');
        if (k.審核要先下一步) await 許可.按視窗按鈕(k.審核視窗, '下一步');
        await 許可.按視窗按鈕(k.審核視窗, '退回');
        await 許可.填視窗('提醒｜退回', { '請說明退回原因(此項必填)': 原因 });
        const cancelled = 等請求(page, /\/apply-update\/cancel-apply\/$/);
        await 許可.按視窗按鈕('提醒｜退回', '退回');
        expect((await cancelled).status(), '退回送出失敗').toBeLessThan(300);

        expect(await inTab(api, k.api, k.statusKey, k.狀態.已退回, code, k.path.申請), `${code} 應該在已退回`).toBe(true);
        const doc = (await api.get(`${AM}${k.api}/${code}/`, k.path.申請)).json;
        expect.soft(doc.CancelReason, '退回原因應該是畫面上填的').toBe(原因);
        await k.ip沒動(api, ip);
        // 畫面：申請頁 已退回 看得到
        const 申請 = k.申請頁(page);
        await 申請.開啟();
        await 申請.切換分頁(k.分頁.已退回);
        await 申請.篩選文字('申請序號', code);
        expect.soft((await 申請.讀取資料列()).some((r) => r.join(' ').includes(code)), `${k.名稱}申請 › 已退回 找不到 ${code}`).toBe(true);

        await 重新申請(page, api, '已退回', code, ip, 清單);
      } finally {
        for (const c of 清單.slice(1)) await api.draw(c, k.path.申請).catch(() => {});
        if (ip) await api.easyRevoke([ip]).catch(() => {});
      }
    });
  });
}
