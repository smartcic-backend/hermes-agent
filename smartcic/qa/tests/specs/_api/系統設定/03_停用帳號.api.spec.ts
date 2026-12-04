// 流程：停用帳號｜代號：S02｜頁面：帳號管理
// S02 系統設定 › 帳號管理 › 停用帳號（API 版）。畫面版在 _flow/系統設定/S02_停用帳號.flow.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S02。
// 前置：建帳號 qa_flow_off、登入一次確認可以。
// 步驟：帳號改停用 → 登入被擋 → 在使用者查詢中該帳號 is_active=false。
// 清理：刪除測試帳號。鐵律：不碰 admin 與既有資料。
import { test, expect } from '@playwright/test';
import { Api, BASE } from '../資產管理/_lib';
import { 建帳號, 讀帳號, 停用帳號, 清帳號 } from './_lib';

test('S02 API 停用帳號：啟用時可登入，停用後登入被拒且狀態為停用', async ({ page }) => {
  const api = await Api.as(page);
  const u = 'qa_flow_off' + Date.now().toString(36).slice(-4);
  const pw = 'QaOffPassword123!';
  const id = await 建帳號(api, u, pw, true);

  try {
    // 1. 啟用時登入確認成功
    const login1 = await fetch(`${BASE}/esmanageapi/auth/login/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: u, password: pw, auth_type: 'local', ldap_set: null }),
    });
    expect(login1.status, '啟用中帳號登入應回 200').toBe(200);

    // 2. 改為停用
    const offR = await 停用帳號(api, id);
    expect(offR.status, '停用帳號 API 應成功').toBeLessThan(300);

    // 3. 讀回確認 is_active 為 false
    const userDetail = await 讀帳號(api, id);
    expect(userDetail.is_active, '帳號狀態應為停用 (is_active=false)').toBe(false);

    // 4. 用它登入應被拒（400 或 401）
    const login2 = await fetch(`${BASE}/esmanageapi/auth/login/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: u, password: pw, auth_type: 'local', ldap_set: null }),
    });
    expect(login2.status, '停用帳號登入應被擋 (>=400)').toBeGreaterThanOrEqual(400);
  } finally {
    await 清帳號(api, [u]);
  }
});
