// 兩個版本的叫法（一級維運／負責人）有沒有混在同一個範圍（12-22 使用者要的檢查，判斷規則在 ./同名.ts 叫法混用）。
// 頁面物件在開視窗、打開篩選時順手查，混用只記「叫法混用」標註、不讓測試失敗；
// 統一列出哪裡混用的是掃描測試 tests/specs/_data/叫法一致.ui.spec.ts。
import { test, type Locator, type TestInfo } from '@playwright/test';
import { 叫法混用, type 混用 } from './同名';

/** 範圍裡看得到的字：標題、欄位名、表頭、頁籤、按鈕、勾選框、篩選標籤、提示字（下拉的提示字是另外一段字，不是 input 的 placeholder：12-22 個人IP資產查詢「請選擇二級維運」） */
export async function 讀範圍文字(範圍: Locator): Promise<string[]> {
  const texts = await 範圍.evaluateAll((els) => {
    const sel = '.panel-title, .el-dialog__title, .el-drawer__title, .el-message-box__title, .el-form-item__label, th, .el-tabs__item, button, .el-checkbox__label, .el-radio__label, .el-tag, .el-select__placeholder';
    const out: string[] = [];
    for (const root of els) {
      for (const e of [root, ...root.querySelectorAll(sel)] as HTMLElement[]) {
        if (e === root && !e.matches(sel)) continue;
        if (e.offsetParent !== null) out.push(e.innerText);
      }
      for (const i of root.querySelectorAll('input[placeholder], textarea[placeholder]') as NodeListOf<HTMLInputElement>) if (i.offsetParent !== null) out.push(i.placeholder);
    }
    return out;
  });
  return [...new Set(texts.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean))];
}

const 記過 = new WeakMap<TestInfo, Set<string>>();

/** 混用就記一筆標註（同一支測試同一個地方只記一次）；回混用的字，沒混用回 null */
export function 記叫法混用(哪裡: string, 文字們: string[]): 混用 | null {
  const m = 叫法混用(文字們);
  if (!m) return null;
  const info = test.info();
  const seen = 記過.get(info) ?? new Set<string>();
  記過.set(info, seen);
  if (!seen.has(哪裡)) {
    seen.add(哪裡);
    info.annotations.push({ type: '叫法混用', description: `${哪裡}：舊叫法 ${m.舊叫法.join('、')}｜新叫法 ${m.新叫法.join('、')}` });
  }
  return m;
}
