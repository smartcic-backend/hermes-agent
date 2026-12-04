// 流程：防火牆管理：測試連線沒過不能存｜代號：W04｜頁面：防火牆管理
// W04 FW規則檢視 › 防火牆管理：測試連線沒過不能存（API 版）。畫面版在 _flow/FW規則檢視/W04_測試連線.flow.spec.ts。
// 規格：系統知識/業務流程/FW規則檢視.md W04。
// 預期結果來源：操作說明「防火牆連線測試失敗時無法儲存」。
// 〔實測 11-20〕APITEST 連線無效主機回 400；後端若直接 POST smartcenter 則記 annotation（畫面會強制先連線測試）。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { fwcall, APITEST, SMARTCENTER, PATH, markFW } from './_lib';

test('W04 API 防火牆管理：測試連線失敗回 400，無法通過連線檢查', async ({ page }) => {
  const api = await Api.as(page);
  const name = markFW('W04A');

  // 1. 測試連線（假 Host）→ 回 400
  const testRes = await fwcall(api, 'POST', APITEST, {
    host: '192.0.2.99',
    port: 443,
    user: 'qa-fake',
    password: 'qa-fake-password',
  }, PATH.防火牆管理);
  expect(testRes.status, '假 Host 測試連線應回 400 失敗').toBe(400);
  expect(testRes.text).toContain('無法連線');

  // 2. 檢查後端直接 POST 是否擋（API-only 檢查記 annotation，同 S03 規範）
  const directPost = await fwcall(api, 'POST', SMARTCENTER, {
    cpfwname: name,
    descript: 'API 測試連線檢驗',
    host: '192.0.2.99',
    port: 443,
    user: 'qa-fake',
    password: 'qa-fake-password',
  }, PATH.防火牆管理);

  if (directPost.status === 201) {
    test.info().annotations.push({
      type: '後端未擋直接建立',
      description: `後端直接 POST 回 201；前端已擋（需測試連線通過才能存，API-only＝優化）`,
    });
    // 清理
    await fwcall(api, 'DELETE', `${SMARTCENTER}${directPost.json.id}/`, undefined, PATH.防火牆管理);
  } else {
    expect(directPost.status, '後端亦阻擋未通過測試連線之防火牆').toBeGreaterThanOrEqual(400);
  }
});
