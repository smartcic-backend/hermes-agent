// 哪些頁不碰、只能看（config/explore_exclude.txt），哪些資料列不能動（config/explore_protect.txt）：讀設定只有這一份。
// 辦公室選單（flow/catalog.mjs）、模組清單（explore/module_switcher.mjs）、AI 探索（explore/ai_explore.mjs）都用它。
import fs from 'node:fs';
import path from 'node:path';
import { protectWords } from '../explore/protect_rows.mjs';
import { ROOT } from './paths.mjs';

const read = (root, f) => { try { return fs.readFileSync(path.join(root, 'config', f), 'utf8'); } catch { return ''; } };

/** explore_exclude.txt → [{ kind: 'exclude'｜'deep-skip', at: 模組代碼或網址前綴, why }] */
export const readRules = (root = ROOT) => read(root, 'explore_exclude.txt').split(/\r?\n/).map((l) => l.trim().split(/\s+/))
  .filter(([kind, at]) => /^(exclude|deep-skip)$/.test(kind) && at).map(([kind, at, ...why]) => ({ kind, at, why: why.join(' ') }));

/** 這一頁 → { skip: 整頁不碰的原因, readonly: 只能看的原因, protect: [列上有這個字就不能動] }；沒有就是空的 */
export function pageRules(page, root = ROOT) {
  for (const f of ['explore_exclude.txt', 'explore_protect.txt']) if (!fs.existsSync(path.join(root, 'config', f))) throw new Error(`讀不到 config/${f}，不知道什麼不能碰`); // 選單可以寬鬆，要動手的不行：讀不到不等於沒限制
  const rule = readRules(root).find(({ at }) => (at.startsWith('/') ? page.startsWith(at) : page.split('/')[1] === at));
  const why = (kind) => (rule?.kind === kind ? rule.why || '設定檔沒寫原因' : '');
  return { skip: why('exclude'), readonly: why('deep-skip'), protect: protectWords(read(root, 'explore_protect.txt'), page) };
}
