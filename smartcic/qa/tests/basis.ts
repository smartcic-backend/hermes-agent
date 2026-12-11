// 斷言的依據（12-11）：每支業務測試（tests/specs/_api、_flow）都要寫「這些 expect 憑什麼算對」。
// 寫成 Playwright annotation（type＝依據），會跟著結果進報告：測試失敗時，程式和 AI 讀它判斷要開缺陷還是修測試。
//
//   import { 依據 } from '../../../basis';
//   依據('操作說明 弱點管理：匯出資料匯出的是目前搜尋條件下的資料');   // 整支檔的測試都掛這個依據
//   test('…', { annotation: { type: '依據', description: '使用者 2026-11-24 回答：…' } }, async () => { … });  // 單條不同時
//
// 只能是三種開頭（可信度由高到低）：
//   操作說明 <模組>：<手冊原文>        手冊明寫 → 失敗多半是系統缺陷
//   使用者 YYYY-MM-DD 回答：<內容>     人確認過 → 失敗要問人（規則可能改了）
//   推測：<怎麼推的>                   AI／人推的 → 失敗多半是測試寫錯
// 檢查：scripts/check_basis.mjs（test:unit 會跑）。
import { test as base } from '@playwright/test';

export const BASIS_RE = /^(操作說明 \S+：|使用者 \d{4}-\d{2}-\d{2} 回答：|推測：)\S/;

export function 依據(description: string, t: { beforeEach: typeof base.beforeEach; info: typeof base.info } = base): void {
  if (!BASIS_RE.test(description)) throw new Error(`依據要用「操作說明 <模組>：」「使用者 YYYY-MM-DD 回答：」「推測：」開頭：${description}`);
  t.beforeEach(() => { t.info().annotations.push({ type: '依據', description }); });
}
