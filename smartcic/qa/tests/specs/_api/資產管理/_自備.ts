// 自備資料：測試要用的 IP、申請單自己現場建，用完自動還。不寫死 IP、不靠共用種子——共用的會被別的測試、探索、別台電腦用掉。
//
//   import { test } from './_自備';
//   test('…', async ({ 自備 }) => {
//     const [ip] = await 自備.配IP(1);                    // 已配發的 IP，Hostname 是 自備.編號 開頭
//     const 單 = await 自備.申請單('ip-revoke', 'apply');   // 申請中的回收單，說明帶 自備.編號
//   });
//
// 要「一筆不多、一筆不少」：查詢條件帶上 自備.編號，答案就只會是這支測試建的，不管環境裡還有什麼。
import { expect, test as base } from '@playwright/test';
import { 種子單 } from '../../../../scripts/lib/asset_seeds.cjs';
import { ADMIN, AM, Api, EMP, type Res } from './_lib';

/** 三種申請單的欄位名、頁面跟種子同一份（scripts/lib/asset_seeds.cjs）；這裡只補「等核准」在 API 上叫什麼 */
export const 單種 = {
  'ip-apply': { ...種子單['ip-apply'], 待審: 'allotment' },
  'ip-revoke': { ...種子單['ip-revoke'], 待審: 'apply' },
  'ip-admin-swap': { ...種子單['ip-admin-swap'], 待審: 'apply' },
};
export type 種類 = keyof typeof 單種;
export type 狀態 = '待審' | 'approve' | 'draw' | 'cancel';
export const 所有狀態: 狀態[] = ['待審', 'approve', 'draw', 'cancel'];
export const 狀態值 = (kind: 種類, st: 狀態): string => (st === '待審' ? 單種[kind].待審 : st);

const ok = (r: Res, what: string) => { expect(r.status, `準備資料：${what}\n${r.text}`).toBeLessThan(300); return r; };

export class 自備資料 {
  readonly 編號 = `QA-OWN-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  private 借的IP = new Set<string>();
  private 待審單: { kind: 種類; code: string }[] = [];
  constructor(readonly api: Api) {}

  /** 跟系統要 n 顆沒人用的 IP 並配發出去，回 IP（照末碼排） */
  async 配IP(n: number, { 一級 = ADMIN, 二級 = '' } = {}): Promise<string[]> {
    const ips = await this.api.freeIps(n);
    ips.forEach((ip) => this.借的IP.add(ip));
    ok(await this.api.allocate(ips, 一級, this.編號, `${this.編號}-`, 二級), `配發 ${ips.join('、')}`);
    for (const ip of ips) await this.api.waitAllotted(ip);
    return ips;
  }

  /** 建一張申請單並推到指定狀態 */
  async 申請單(kind: 種類, st: 狀態): Promise<{ 單號: string; 說明: string }> {
    const K = 單種[kind], 說明 = `${this.編號} ${K.名稱}-${st}`;
    const ip = kind === 'ip-apply' ? '' : (await this.配IP(1))[0];
    const r = ok(kind === 'ip-apply' ? await this.api.newApply(說明) : kind === 'ip-revoke' ? await this.api.newRevoke([ip], 說明) : await this.api.newSwap(ip, ADMIN, EMP, 說明), `送出${K.名稱}單`);
    const 單號: string = r.json[K.單號欄];
    this.待審單.push({ kind, code: 單號 });
    if (st === 'draw') ok(await this.api.draw(單號, K.頁), `抽單 ${單號}`);
    if (st === 'cancel') ok(await this.api.cancel(單號), `退回 ${單號}`);
    if (st === 'approve') ok(await this.核可(kind, 單號), `核可 ${單號}`);
    await expect.poll(() => this.單子狀態(kind, 單號), { message: `準備資料：${單號} 要變成 ${st}`, timeout: 60_000 }).toBe(狀態值(kind, st));
    if (st !== '待審') this.待審單 = this.待審單.filter((x) => x.code !== 單號);
    return { 單號, 說明 };
  }

  private async 核可(kind: 種類, code: string): Promise<Res> {
    if (kind === 'ip-revoke') return this.api.approveRevoke(code);
    if (kind === 'ip-admin-swap') return this.api.approveSwap(code);
    const [ip] = await this.api.freeIps(1);
    this.借的IP.add(ip);
    const r = await this.api.approveApply(code, ip);
    if (r.status < 300) await this.api.waitAllotted(ip);
    return r;
  }

  private async 單子狀態(kind: 種類, code: string): Promise<string> {
    return (await this.api.get(`${AM}${kind}/${code}/`, 單種[kind].頁)).json?.[單種[kind].狀態欄];
  }

  /** 還資料：先抽掉還在等核准的單（IP 被單子鎖著還不了），再把 IP 還回未配發。一項失敗也繼續還其他的，最後一起報 */
  async 收拾(): Promise<void> {
    const 沒還: string[] = [];
    for (const { kind, code } of this.待審單) {
      const r = await this.api.draw(code, 單種[kind].頁);
      if (r.status >= 300) 沒還.push(`${code} 抽單 ${r.status} ${r.text.slice(0, 120)}`);
    }
    for (const ip of this.借的IP) {
      if (!(await this.api.ip(ip)).allotted) continue;
      const r = await this.api.easyRevoke([ip], this.編號);
      if (r.status >= 300) 沒還.push(`${ip} 回收 ${r.status} ${r.text.slice(0, 120)}`);
    }
    expect(沒還, `自備資料 ${this.編號} 沒還乾淨`).toEqual([]);
  }
}

export const test = base.extend<{ 自備: 自備資料 }>({
  自備: async ({ page }, use) => {
    const d = new 自備資料(await Api.as(page));
    try { await use(d); } finally { await d.收拾(); }
  },
});
