import { findTest } from '../lib/test_path.mjs';
import { parseLine } from '../lib/trace_digest.mjs';
import { 模組名稱of } from '../lib/modules.mjs';
import { headers } from './flows.mjs';

/** 這條失敗的測試檔、模組、頁面：讀測試檔頭「// 流程：…｜代號｜頁面｜模組」（flows.mjs），沒寫的用工單的模組代碼 */
export function whereOf(line, scope = '', heads = headers()) {
  const ex = String(line).match(/^探索即測試\s*(.+?)\s*›\s*(.+)$/); // AI 探索的發現：沒有測試檔，名字就是「模組 › 頁面」
  if (ex) return { file: '', module: ex[1], page: ex[2] };
  const p = parseLine(line);
  const file = p ? findTest(`tests/${p.file.replace(/^tests\//, '')}`) || '' : '';
  const mine = heads.filter((h) => file && h.ref.replace(/:\d+$/, '') === file);
  const h = mine.find((x) => x.ref === `${file}:${p.line}`) || mine.find((x) => x.code && p.title.startsWith(x.code)) || (mine.length === 1 ? mine[0] : null);
  return { file, module: h?.mods[0] || 模組名稱of(scope) || '', page: h?.pages[0] || '' };
}
