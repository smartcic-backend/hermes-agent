// 流程：帳號管理 › 關鍵字查無資料｜代號：S08｜頁面：帳號管理
// S08 系統設定 › 帳號管理 › 關鍵字查無資料（API 版）。畫面版在 _flow/系統設定/S08_帳號查無資料.flow.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S08（預期結果來自工單需求：查無資料時為 0 筆，不是全部筆數）。
// 唯讀：不建、不改、不刪任何資料。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { call, USER_URL } from './_lib';

const KEYWORD = '5678';

test('S08 API 帳號查無資料：關鍵字 5678 查詢回 0 筆，不帶關鍵字則有資料', async ({ page }) => {
  const api = await Api.as(page);
  const list = (r: any): any[] => (Array.isArray(r.json) ? r.json : r.json?.results ?? []);

  const all = await call(api, 'GET', USER_URL, undefined, '/membermanager');
  expect(all.status, '帳號列表').toBe(200);
  expect(list(all).length, '不帶關鍵字應有帳號（至少 admin）').toBeGreaterThan(0);

  const r = await call(api, 'GET', `${USER_URL}?search=${KEYWORD}`, undefined, '/membermanager');
  expect(r.status, '關鍵字查詢').toBe(200);
  expect(list(r).length, `關鍵字 ${KEYWORD} 查無資料應為 0 筆，不是全部 ${list(all).length} 筆`).toBe(0);
});
