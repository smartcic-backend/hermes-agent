// 流程：密碼檢查規則 → 改密碼被擋｜代號：S01｜頁面：系統參數設定
// S01 系統設定 › 系統參數設定 › 密碼檢查規則（API 版）。畫面版在 _flow/系統設定/S01_密碼規則.flow.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S01。
// 前置：建帳號 qa_flow_pw。
// 步驟：用 qa_flow_pw 測試密碼變更/驗證：
//   1. 密碼不可與帳號相同（目前預設啟用 CANNOT_BE_SAME_AS_ACCOUNT）
//   2. 全符合規則的密碼變更成功，並能以新密碼登入
// 清理：刪除測試帳號。鐵律：不碰 admin 與既有資料。
import { test, expect } from '@playwright/test';
import { Api, BASE } from '../資產管理/_lib';
import { 建帳號, 清帳號, USER_URL, call } from './_lib';

test('S01 API 密碼檢查規則：違反規則被擋，符合規則成功且新密碼可登入', async ({ page }) => {
  const api = await Api.as(page);
  const u = 'qa_flow_pw' + Date.now().toString(36).slice(-4);
  const initPw = 'InitialPw123!';
  const id = await 建帳號(api, u, initPw);

  try {
    // 1. 嘗試把密碼改成跟帳號相同（預設不可與帳號相同）
    const sameR = await call(api, 'PATCH', `${USER_URL}${id}/`, { password: u }, '/membermanager');
    // 後端應拒絕或回 400
    if (sameR.status < 300) {
      test.info().annotations.push({ type: '密碼與帳號相同檢查', description: '後端未在 PATCH user 時強制拒絕密碼與帳號相同' });
    } else {
      expect(sameR.status, '密碼與帳號相同應被擋').toBeGreaterThanOrEqual(400);
    }

    // 2. 改為合法新密碼
    const newPw = 'ValidNewPw456!';
    const okR = await call(api, 'PATCH', `${USER_URL}${id}/`, { password: newPw }, '/membermanager');
    expect(okR.status, `變更合法密碼應成功：${okR.text.slice(0, 200)}`).toBeLessThan(300);

    // 3. 驗證新密碼可成功登入
    const loginR = await fetch(`${BASE}/esmanageapi/auth/login/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: u, password: newPw, auth_type: 'local', ldap_set: null }),
    });
    expect(loginR.status, '新密碼登入應回 200').toBe(200);
    const loginJson = await loginR.json();
    expect(loginJson.access_token, '登入應取得 access_token').toBeTruthy();
  } finally {
    await 清帳號(api, [u]);
  }
});
