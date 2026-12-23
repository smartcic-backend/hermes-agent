// 流程：登入 → 登入(出)紀錄｜代號：S05｜頁面：登入(出)紀錄
// S05 系統設定 › 登入(出)紀錄（API 版）。畫面版在 _flow/系統設定/S05_登入紀錄.flow.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S05。
// 步驟：建 qa_flow_ 測試帳號 → 登入成功一次、登入失敗一次 → 查 access-logs。
// 檢查：查得到該使用者在最近時間的登入紀錄。
// 清理：刪除測試帳號。鐵律：不碰 admin 與既有資料。
import { test, expect } from '@playwright/test';
import { Api, BASE } from '../資產管理/_lib';
import { 建帳號, 清帳號, 查登入紀錄 } from './_lib';

test('S05 API 登入 → 登入(出)紀錄：登入動作後 access-logs 有對應紀錄', async ({ page }) => {
  const api = await Api.as(page);
  const u = 'qa_flow_log' + Date.now().toString(36).slice(-4);
  const pw = 'QaLogPassword123!';
  const id = await 建帳號(api, u, pw, true);

  try {
    // 1. 成功登入一次
    const r1 = await fetch(`${BASE}/esmanageapi/auth/login/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: u, password: pw, auth_type: 'local', ldap_set: null }),
    });
    expect(r1.status).toBe(200);

    // 2. 失敗登入一次（錯密碼）
    await fetch(`${BASE}/esmanageapi/auth/login/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: u, password: 'WrongPassword!', auth_type: 'local', ldap_set: null }),
    });

    // 3. 查登入紀錄
    // 紀錄以帳號 id 對應。成功那次一定要有一筆 success；錯密碼那次也要記到，所以至少兩筆
    await expect.poll(async () => {
      const 紀錄 = (await 查登入紀錄(api, id)).map((l: any) => `${l.action}:${l.status}`);
      return 紀錄.includes('login:success') && 紀錄.length >= 2 ? 'ok' : `目前紀錄 ${JSON.stringify(紀錄)}`;
    }, {
      timeout: 30_000,
      message: `帳號 ${u}（id ${id}）應有成功登入與錯密碼各一筆紀錄`,
    }).toBe('ok');
  } finally {
    await 清帳號(api, [u]);
  }
});
