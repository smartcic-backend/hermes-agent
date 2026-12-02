// 探索員／文件員：「已更版」工單的看板卡，一個指令做完（契約_員工skill腳本化.md 同一套做法）。
// 讀卡 → 找出頁面網址（/<模組>/#/<頁>）、工單 id、更版前快照資料夾 → 依卡的負責人跑：
//   qaexplorer 探索員 → scripts/update_page_check.mjs（重拍畫面、重產頁面物件、跟更版前比）
//   qadocs     文件員 → scripts/doc_update_check.mjs（文件 vs 畫面，只留更版造成的；畫面變了自動開工單交總管）
// 2026-11-11 自測 A4：員工沒掛 skill 時光讀規則就 8 分鐘（qwen），腳本本身 10 秒～1 分鐘。
//
//   node.exe .claude/skills/update-card/run.mjs --card=t_xxxxxxxx
//   node.exe .claude/skills/update-card/run.mjs --role=探索員 --page=/ipamFixed/#/fixedHistory [--job=…] [--before=…]   （沒有卡時）
// 結束碼：0 做完；1 腳本有頁失敗（summary 照實寫）；2 卡片格式不對
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesBin } from '../hermes_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HERMES = hermesBin();
const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const fail = (msg) => {
  console.error(`[update-card] ${msg}`);
  console.log(`\n===== 卡片 summary（照抄，然後結卡；不要自己挑頁、不要自己下指令）=====\n沒做：${msg}。請總管把頁面網址（/<模組>/#/<頁>）寫進卡片或工單背景後重開一張卡。`);
  process.exit(2);
};

let text = '';
let role = arg('role');
const card = arg('card');
if (card) {
  const r = spawnSync(HERMES, ['kanban', 'show', card, '--json'], { encoding: 'utf8', windowsHide: true });
  if (r.status) fail(`讀不到卡 ${card}：${(r.stderr || r.stdout).trim()}`);
  let j;
  try { j = JSON.parse(r.stdout); } catch { fail(`卡 ${card} 的內容讀不懂`); }
  const t = j.task || j;
  text = `${t.title || ''}\n${t.body || ''}`;
  role ??= { qaexplorer: '探索員', qadocs: '文件員' }[t.assignee];
} else {
  text = [arg('page'), arg('job') && `工單：${arg('job')}`, arg('before')].filter(Boolean).join('\n');
}
if (!['探索員', '文件員'].includes(role)) fail(`這個 skill 只給探索員、文件員（這張卡是 ${role || '不認得的負責人'}）`);

const found = [...new Set(text.match(/\/[A-Za-z]+\/#\/[A-Za-z0-9_\-/]+/g) || [])];
let pages = found.filter((p) => !found.some((q) => q !== p && q.startsWith(p))); // 卡片標題會截斷（11-12 自測S7：/ipamFixed/#/fixedHis），前綴不算一頁
// 只寫模組（「比對 資產管理」）→ 這個模組所有有頁面物件的頁（11-12 自測S22）
if (!pages.length) {
  const { modulePagesIn } = await import('../module_pages.mjs');
  const mods = modulePagesIn(text);
  pages = mods.flatMap((m) => m.pages);
  if (pages.length) console.log(`[update-card] 卡片沒寫頁面網址，照模組展開：${mods.map((m) => `${m.module} ${m.pages.length} 頁`).join('、')}`);
}
if (!pages.length) fail('卡片內文、工單背景都沒寫頁面網址，也沒寫模組名稱');
const job = text.match(/工單[：:]\s*([0-9a-f]{32})/)?.[1];
// 路徑只收英數與 _-./：11-11 自測 C4C5 工單背景寫「…_selftest_before（自測假資料…）」，中文括號被吃進路徑、找不到檔
const before = text.match(/state\/page-snapshots\/[A-Za-z0-9_\-./]+/)?.[0]?.replace(/[./]+$/, '');

const script = role === '探索員' ? 'scripts/update_page_check.mjs' : 'scripts/doc_update_check.mjs';
const args = [script, `--page=${pages.join(',')}`, ...(job ? [`--job=${job}`] : []), ...(before ? [`--before=${before}`] : [])];
console.log(`[update-card] ${role}｜${pages.join('、')}${before ? `｜更版前快照 ${before}` : ''}`);
const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const out = `${r.stdout || ''}${r.stderr || ''}`;
console.log(out.trim());
const summary = out.match(/^SUMMARY: (.*)$/m)?.[1] || `腳本沒有產出結果（結束碼 ${r.status}）：${out.trim().split('\n').slice(-2).join(' ')}`;
console.log(`\n===== 卡片 summary（照抄）=====\n${summary}`);
process.exit(r.status === 0 ? 0 : r.status === 2 ? 2 : 1);
