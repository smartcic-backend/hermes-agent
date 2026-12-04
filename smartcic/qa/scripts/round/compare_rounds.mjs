// 一輪測試 vs 上一輪：哪些是新失敗、哪些連續失敗、哪些這輪好了。
// 用法：node scripts/round/compare_rounds.mjs <這一輪資料夾> [上一輪資料夾] > 跟上一輪比.md
//   沒給上一輪就自動找 reports\*\round*\ 裡最近一個、有 results.json 的（不含這一輪）。
// 起因（2026-10-28）：只有確認是系統缺陷的才記 Notion，判成「腳本問題」的沒地方記，下一輪就忘了；
// 10-20 冒煙就失敗過的「資產負責人核可 › 文字篩選」到 10-28 還在。這份報告每輪自動產生，
// 「連續失敗」那張表就是腳本待修清單：每一列都要有人分類（系統缺陷→查 Notion／腳本→修／環境→處理）。
// 比對單位是「檔案＋測試標題」，跟步驟資料夾名稱無關（整輪 run_round 和只跑單一模組的都能比）。
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../lib/paths.mjs';
import { findTest } from '../lib/test_path.mjs';

const cur = process.argv[2];
if (!cur || !fs.existsSync(cur)) { console.error('用法：node scripts/round/compare_rounds.mjs <這一輪資料夾> [上一輪資料夾]'); process.exit(1); }

// 資料夾底下（含一層子資料夾）所有 results.json 的測試結果：key → { status, error }
function load(dir) {
  const files = [path.join(dir, 'results.json'), ...fs.readdirSync(dir).map((d) => path.join(dir, d, 'results.json'))].filter((f) => fs.existsSync(f));
  const out = new Map();
  const walk = (s, titles) => {
    for (const sp of s.specs || []) for (const t of sp.tests) {
      if (t.projectName && t.projectName !== 'agents-trial') continue; // 登入 setup 不算
      const r = t.results.at(-1) || {};
      const error = (r.error?.message || '').replace(/\x1b\[[0-9;]*m/g, '').split('\n').find((l) => l.trim())?.trim().slice(0, 120) || '';
      // sp.file 相對 tests/；舊輪次的路徑（測試搬家、改名前）照檔名換成現在的（lib/test_path.mjs），新舊輪才對得上
      const file = (findTest(`tests/${sp.file}`) || `tests/${sp.file}`).replace(/^tests\//, '');
      out.set(`${file} › ${[...titles, sp.title].join(' › ')}`, { status: t.status, error });
    }
    for (const c of s.suites || []) walk(c, [...titles, c.title]);
  };
  for (const f of files) for (const s of JSON.parse(fs.readFileSync(f, 'utf8')).suites || []) walk(s, []);
  return out;
}

// 資料夾名稱 → 範圍：round＝全部模組、round-vms＝弱點管理、round-a+b＝兩個；11-27 起尾巴帶 _<時分秒>（同 round_report.mjs）
const scopeOf = (dir) => path.basename(dir).replace(/_\d{4,6}$/, '').replace(/^round[-_]?/, '');

// 上一輪先找同範圍的（11-27：只跑系統設定，卻跟 11-10 全站那輪比——別的模組上一輪的失敗全列成「這輪沒跑到」；
// 上一輪剛好是別的模組時，這輪的失敗全算新失敗、「連續失敗」表是空的）。同範圍找不到才退回最近一輪，報告上寫明
function findPrevious() {
  const curAbs = path.resolve(cur); // layout-ok: 使用者給的路徑照 cwd 解
  const rounds = [];
  for (const day of fs.readdirSync(paths.reports()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) {
    for (const d of fs.readdirSync(paths.reports(day)).filter((d) => d.startsWith('round'))) {
      const full = paths.reports(day, d);
      if (full === curAbs || !load(full).size) continue;
      rounds.push({ full, mtime: fs.statSync(full).mtimeMs });
    }
  }
  rounds.sort((a, b) => b.mtime - a.mtime);
  return rounds.find((r) => scopeOf(r.full) === scopeOf(cur))?.full ?? rounds[0]?.full;
}

const prev = process.argv[3] ?? findPrevious();
const scopeName = (d) => scopeOf(d) || '全部模組';
const scopeNote = prev && scopeOf(prev) !== scopeOf(cur) ? `\n> ⚠ 上一輪的範圍不一樣（這輪：${scopeName(cur)}；上一輪：${scopeName(prev)}），找不到同範圍的。「新失敗」可能只是上一輪沒跑到，「連續失敗」不完整。\n` : '';
const now = load(cur);
const before = prev ? load(prev) : new Map();
const failed = (x) => x && (x.status === 'unexpected' || x.status === 'flaky');

const 新失敗 = [], 連續 = [], 好了 = [];
for (const [k, v] of now) {
  if (!failed(v)) { if (failed(before.get(k))) 好了.push(k); continue; }
  (failed(before.get(k)) ? 連續 : 新失敗).push([k, v, before.get(k)]);
}
const 沒比到 = [...before.keys()].filter((k) => failed(before.get(k)) && !now.has(k));

const row = ([k, v]) => `| ${k.replace(/\|/g, '／')} | ${v.status === 'flaky' ? '不穩' : '失敗'} | ${v.error.replace(/\|/g, '／')} |`;
console.log(`# 跟上一輪比\n\n- 這一輪：${cur}\n- 上一輪：${prev ?? '（找不到，全部算新失敗）'}\n${scopeNote}`);
console.log(`## 連續失敗（${連續.length}）— 腳本待修清單，每一列都要分類\n`);
console.log('上一輪也失敗。系統缺陷就去 Notion Bug Tracker 確認有記；腳本問題就修；環境資料就處理。不要讓它再留到下一輪。\n');
if (連續.length) console.log('| 測試 | 狀態 | 這輪錯誤 |\n|---|---|---|\n' + 連續.map(row).join('\n'));
console.log(`\n## 新失敗（${新失敗.length}）\n\n上一輪通過或沒跑到。\n`);
if (新失敗.length) console.log('| 測試 | 狀態 | 錯誤 |\n|---|---|---|\n' + 新失敗.map(row).join('\n'));
console.log(`\n## 這輪好了（${好了.length}）\n`);
for (const k of 好了) console.log(`- ${k}`);
if (沒比到.length) {
  console.log(`\n## 上一輪失敗、這輪沒跑到（${沒比到.length}）\n\n範圍不同（例如只跑單一模組）就會出現在這裡，不代表好了。\n`);
  for (const k of 沒比到) console.log(`- ${k}`);
}
