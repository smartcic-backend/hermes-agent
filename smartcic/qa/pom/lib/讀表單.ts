import type { Locator } from '@playwright/test';

/**
 * 讀一個視窗（或任何容器）裡每一格 el-form-item 目前「畫面上顯示的值」：{ 標籤: 值 }。這裡不放 expect。
 * 用途：填過的欄位走到下一個畫面（編輯、審核、查看）還看不看得到——使用者 11-13 抓到「配發申請填的 Switch Port 使用說明，
 * 編輯和配發許可都看不到」，原本的測試只驗結果、沒逐欄讀回，所以沒抓到。
 * 值的取法：開關＝'開'／'關'；單選＝選中的那個字；下拉＝輸入框顯示的字（多選＝標籤文字用、連接）；
 * 文字／多行＝value；都沒有（唯讀顯示）＝那格的文字。標籤去掉必填星號與冒號。
 */
export async function 讀表單(容器: Locator): Promise<Record<string, string>> {
  return 容器.evaluate((root) => {
    const vis = (e: Element) => !!((e as HTMLElement).offsetWidth || (e as HTMLElement).offsetHeight || e.getClientRects().length);
    const out: Record<string, string> = {};
    for (const item of root.querySelectorAll('.el-form-item')) {
      if (!vis(item)) continue;
      const label = (item.querySelector('.el-form-item__label')?.textContent ?? '').replace(/[*＊:：]/g, '').trim();
      if (!label) continue;
      const content = item.querySelector('.el-form-item__content') ?? item;
      let v = '';
      const sw = content.querySelector('.el-switch');
      const radio = content.querySelector('.el-radio.is-checked, .el-radio-button.is-active');
      const tags = [...content.querySelectorAll('.el-select__tags .el-tag')].map((t) => t.textContent?.trim()).filter(Boolean);
      const input = content.querySelector('textarea, input:not([type=checkbox]):not([type=radio]):not([type=file])') as HTMLInputElement | null;
      if (sw) v = sw.classList.contains('is-checked') ? '開' : '關';
      else if (radio) v = radio.textContent?.trim() ?? '';
      else if (tags.length) v = tags.join('、');
      else if (input) v = input.value ?? '';
      else v = (content.textContent ?? '').trim();
      // 同名的第二格（例：兩個「說明」）加編號，不要蓋掉第一格
      let k = label;
      for (let i = 2; k in out; i++) k = `${label}#${i}`;
      out[k] = v.trim();
    }
    return out;
  });
}
