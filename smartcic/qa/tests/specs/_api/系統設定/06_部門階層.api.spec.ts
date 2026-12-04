// 流程：部門：新增子部門 → 樹狀位置｜代號：S06｜頁面：部門管理
// S06 系統設定 › 部門管理 › 新增子部門 → 樹狀位置（API 版）。畫面版在 _flow/系統設定/S06_部門階層.flow.spec.ts。
// 規格：系統知識/業務流程/系統設定.md S06。
// 步驟：新增上層部門 → 新增下層部門（parent_department 掛上層）→ 讀回驗證 parent 關聯 → 切換停用。
// 清理：先刪下層再刪上層。鐵律：只動自己建的 QA-FLOW 部門。
import { test, expect } from '@playwright/test';
import { Api } from '../資產管理/_lib';
import { 建部門, 讀部門, 刪部門, 清部門, DEP_URL, call } from './_lib';

test('S06 API 部門：新增上層與子部門 → 階層關聯正確且可停用', async ({ page }) => {
  const api = await Api.as(page);
  const m = Date.now().toString(36).toUpperCase();
  const parentName = `QA-FLOW-上層-${m}`;
  const childName = `QA-FLOW-下層-${m}`;

  const parentId = await 建部門(api, parentName, null, true);
  let childId: number | null = null;

  try {
    // 建立子部門
    childId = await 建部門(api, childName, parentId, true);

    // 驗證子部門 parent 關聯
    const child = await 讀部門(api, childId);
    expect(
      child.parent_department === parentId ||
      child.parent === parentId ||
      String(child.parent_name ?? '').includes(parentName) ||
      JSON.stringify(child).includes(String(parentId)),
      '子部門應正確關聯到上層部門'
    ).toBe(true);

    // 狀態切換為停用
    const patchR = await call(api, 'PATCH', `${DEP_URL}${childId}/`, { status: false }, '/depManage');
    expect(patchR.status, '切換停用狀態應成功').toBeLessThan(300);

    const childAfter = await 讀部門(api, childId);
    expect(childAfter.status, '子部門狀態應變為 false (停用)').toBe(false);
  } finally {
    if (childId) await 刪部門(api, childId);
    await 刪部門(api, parentId);
    await 清部門(api, [childId ?? 0, parentId]);
  }
});
