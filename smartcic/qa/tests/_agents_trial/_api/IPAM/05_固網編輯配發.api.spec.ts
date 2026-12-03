// 流程：編輯固網配發 → 變更歷程｜代號：P04｜頁面：IPAM固網變更歷程｜模組：IPAM固網管理
// IPAM固網管理 › 固定網路配發 → 變更歷程：P04 編輯固網配發（API 版）。畫面版 _flow/IPAM/P04_編輯配發.flow.spec.ts。
// 規格：系統知識/業務流程/IPAM.md P04（檢查：列表顯示新值；變更歷程多一筆修改紀錄）。
// 請求內容照前端（11-20 實測）：編輯＝PATCH public-ip-customer-allocations/<id>/，送整張表單欄位；
// 歷程 action_type＝update、畫面「操作類型」顯示「編輯配發」，詳細描述「變更欄位：Allocation Target Name」。
import { test, expect } from '@playwright/test';
import { Ipam, mark } from './_lib';

const ROOT = '203.0.113.0/24';

test('P04 編輯固網配發：改配發對象 → 讀回是新值，變更歷程多一筆 update（變更欄位：配發對象）', async ({ page }) => {
  test.setTimeout(300000);
  const api = await Ipam.as(page);
  await api.releaseMine('QA-API-P04');
  const pool = await api.pool('203.0.113.0', 24);
  expect(pool, `種子 Pool ${ROOT} 要存在（不在就跑 seed_ipam.mjs）`).toBeTruthy();
  const seg = (await api.available(ROOT, 28)).at(-1)!;
  const name = mark('P04');
  const { res, row } = await api.allocate(pool.id, seg, name);
  expect(res.status, res.text).toBe(201);
  try {
    const 前歷程 = await api.history('public_ip_allocation', row.id);
    const 新對象 = `${name}-改`;
    const r = await api.call('PATCH', `/ipamapi/ipam/public-ip-customer-allocations/${row.id}/`, {
      region: row.region, service_type: row.service_type, sub_type: row.sub_type, status: row.status,
      allocation_target_type: row.allocation_target_type, allocation_target_name: 新對象,
      allocation_target_contact: row.allocation_target_contact, description: row.description,
      network_address: row.network_address, created_at: row.created_at,
    });
    expect(r.status, r.text).toBe(200);
    const 讀回 = await api.allocation(seg);
    expect(讀回?.allocation_target_name, '列表應顯示新的配發對象').toBe(新對象);
    expect(讀回?.status, '編輯不改狀態').toBe('allocated');

    const 後歷程 = await api.history('public_ip_allocation', row.id);
    expect(後歷程.length, '變更歷程應多一筆').toBe(前歷程.length + 1);
    const 新 = 後歷程.find((x) => !前歷程.some((y) => y.id === x.id));
    expect(新?.action_type, '新那筆的操作類型應是 update（畫面「編輯配發」）').toBe('update');
    expect(新?.detail_description, '詳細描述應寫出變更的欄位').toContain('Allocation Target Name');
  } finally {
    await api.releaseSeg(seg);
  }
});
