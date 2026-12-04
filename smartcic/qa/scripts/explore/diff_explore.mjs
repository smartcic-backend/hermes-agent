// 比較兩次自動探索：每一頁「第一層點得到的東西」（頁籤、工具列按鈕、列操作圖示）多了什麼、少了什麼。
// 用途：更版後找出「按鈕不見了／多了新功能」（2026-10-07 資產盤點建立的「通知設定」就是這樣找到的）。
// 用法：node scripts/explore/diff_explore.mjs <舊資料夾> [新資料夾，預設 state/deep-explore] > 報告.md
// 只比第一層（path 長度 1），更深的路徑受資料影響太大（彈窗內容、列數），比了全是雜訊。
// 結果是線索不是結論：探索有時點不到（逾時、被前一步擋住），少了一顆要人看截圖確認。
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../lib/paths.mjs';

const [oldDir, newDirArg] = process.argv.slice(2);
const newDir = newDirArg ?? paths.rel(paths.state('deep-explore')); // 報告裡顯示的字（預設照舊是 state/deep-explore）
if (!oldDir) {
  console.error('用法：node scripts/explore/diff_explore.mjs <舊資料夾> [新資料夾]');
  process.exit(1);
}

function load(dir) {
  const out = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (!j.page || !Array.isArray(j.screens)) continue;
      // 列操作的序號、勾選後才出現的按鈕都正規化掉，只留「名字」
      const firstLevel = new Set(
        j.screens
          .filter((s) => s.path?.length === 1)
          .map((s) => s.path[0].replace(/\s*#\d+$/, ''))
          .filter((n) => !/^(請輸入|請選擇)/.test(n)),
      );
      out[j.page] = { names: firstLevel, at: j.exploredAt, actions: j.actions ?? j.screens.length, file: f };
    } catch {}
  }
  return out;
}

const A = load(oldDir);
const B = load(newDirArg ?? paths.state('deep-explore'));
const lines = [`# 探索比較`, ``, `- 舊：\`${oldDir}\``, `- 新：\`${newDir}\``, ``];
const pages = [...new Set([...Object.keys(A), ...Object.keys(B)])].sort();
let changed = 0;
for (const p of pages) {
  const a = A[p];
  const b = B[p];
  if (!a) { lines.push(`## ${p}`, `- 只有新的有（新探索的頁）`, ``); continue; }
  if (!b) { lines.push(`## ${p}`, `- 只有舊的有（這次沒探索）`, ``); continue; }
  const gone = [...a.names].filter((n) => !b.names.has(n));
  const added = [...b.names].filter((n) => !a.names.has(n));
  if (!gone.length && !added.length) continue;
  changed++;
  lines.push(`## ${p}`, `舊 ${a.at?.slice(0, 16) ?? '?'}（${a.names.size} 個）→ 新 ${b.at?.slice(0, 16) ?? '?'}（${b.names.size} 個）`);
  if (gone.length) lines.push(`- **不見了**：${gone.map((n) => `「${n}」`).join('、')}`);
  if (added.length) lines.push(`- 多出來：${added.map((n) => `「${n}」`).join('、')}`);
  lines.push('');
}
lines.splice(5, 0, `有差異的頁：${changed}／${pages.length}`, '');
console.log(lines.join('\n'));
