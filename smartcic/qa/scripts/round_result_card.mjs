// 完整一輪／重置後某模組重測的腳本卡（round）：直接跑 Claude Code 測過的 run_round.ps1，跑完讀它的結果開後續（D33）。
// 指令照使用者在用的 測試資產管理.cmd：-ExploreTest -Modules <代碼> -Fresh（11-12 使用者：拿掉 -NoDocs，加回快照、文件比對、跟上一輪比、Notion 回寫；-Fresh：重置後不沿用舊探索結果，11-03 實測 44 頁全跳過）。
// 不另定格式、不重寫 run_round 的任何一步。
//
//   node scripts/round_result_card.mjs --card=t_xxx [--dry-run]
// 卡片內文：「模組代碼：assetsmanager[,ipamFixed]」（沒寫＝全部）；工單背景要寫「已重置」才跑（人的確認，探索員.md 第 1 步）。
// 跑完：3b_業務流程／3_專門測試 的 results.json＋1E_探索即測試\結果.md 有失敗 → 照 run-flow-card 的交接檔格式寫 state/defect_handoff/<卡>.json，
//       job_closer 比對已知缺陷、新的才開缺陷員卡；5_要更新文件的頁面.md 有頁 → 開文件員卡（沒有這個檔＝跳過）。
// 輸出「===== 卡片 summary（照抄）=====」下一行＝summary。結束碼：0 跑完（有失敗也是 0，失敗交缺陷員）；2 沒跑（沒寫已重置、讀不到卡）；1 run_round 沒產出結果
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { errorSig } from './known_failures.mjs';
import { hermesBin } from './hermes_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERMES = hermesBin();
const hermes = (args) => (HERMES.endsWith('.mjs') ? spawnSync(process.execPath, [HERMES, ...args], { windowsHide: true, encoding: 'utf8' }) : spawnSync(HERMES, args, { windowsHide: true, encoding: 'utf8' }));
const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const DRY = process.argv.includes('--dry-run');
const out = (summary, code = 0) => { console.log(`\n===== 卡片 summary（照抄）=====\n${summary}`); process.exit(code); };

// --read=<round 資料夾>：只讀那一輪的結果、印出會交出去的內容；不跑 run_round、不寫交接檔、不開卡（驗收用）
const READ = arg('read');
// --body=<文字>：固定流程（scripts/flow/round.mjs）用，不讀看板卡；卡號用 --card 給的或 flow
const BODY = arg('body');
const card = arg('card') || (READ ? 't_read' : BODY != null ? 'flow' : '');
if (!card) out('沒做：要帶 --card', 2);
let body = READ ? '工單背景：已重置\n模組代碼：assetsmanager' : '';
if (BODY != null) body = BODY;
else if (!READ) try { const t = JSON.parse(hermes(['kanban', 'show', card, '--json']).stdout.replace(/^﻿/, '')); body = (t.task || t).body || ''; } catch { out(`沒做：讀不到卡 ${card}`, 2); }
if (!/已重置/.test(body)) out('沒做：工單沒寫「.89 已重置」。完整一輪會灌種子、寫資料，要人確認重置過才跑（探索員.md 第 1 步）；請總管開問題卡問人', 2);
const mods = (body.match(/模組代碼[：:]\s*([A-Za-z,\s]+)/)?.[1] || '').split(/[,\s]+/).filter(Boolean);
const t0 = Date.now();
// 資料夾由這裡決定、用 -OutDir 交給 run_round（11-27 使用者：結果不要被蓋掉；資料夾名稱帶開跑時間，不能再自己猜）
// 日期用開跑時的：跑 6 小時可能跨午夜（監督 11-12）。格式跟 run_round.ps1 自己取的一致：round[-<模組排序後用 + 接>]_<時分秒>
const dir = READ || path.join('reports', new Date(t0).toLocaleDateString('sv-SE'),
  'round' + (mods.length ? '-' + [...mods].sort().join('+') : '') + '_' + new Date(t0).toLocaleTimeString('sv-SE').replace(/:/g, ''));
// 12-01 起直接跑 Node 版（D8：Linux 伺服器沒有 PowerShell）
const cmd = [process.execPath, ['scripts/run_round.mjs', '--explore-test', ...(mods.length ? [`--modules=${mods.join(',')}`] : []), '--fresh', `--out-dir=${dir}`]];
console.log(`[round] node ${cmd[1].join(' ')}`);
if (DRY) out(`dry-run：會跑 node ${cmd[1].join(' ')}`);

// stdout 直接接出去：script_card_runner 看這裡有沒有新的一行判斷「有進度」
const r = READ ? { status: '（--read 沒跑）' } : spawnSync(cmd[0], cmd[1], { cwd: ROOT, windowsHide: true, stdio: 'inherit' });
if (!fs.existsSync(path.join(ROOT, dir))) out(`run_round 沒產出結果（結束碼 ${r.status}），沒有 ${dir}`, 1);
// 只認這輪寫的結果檔：run_round 一開始就失敗時，同一天資料夾裡可能是早上別輪留下的（監督 11-12）
const fresh = (f) => fs.existsSync(f) && (READ || fs.statSync(f).mtimeMs >= t0);
const resultFiles = [path.join(ROOT, dir, '3b_業務流程', 'results.json'), path.join(ROOT, dir, '3_專門測試', 'results.json'), path.join(ROOT, dir, '1E_探索即測試', '結果.md')];
if (!resultFiles.some(fresh)) out(`run_round 沒產出這輪的結果（結束碼 ${r.status}）：${dir} 裡的結果檔都是開跑前就有的（舊的），沒交出去；看 ${dir} 的 log`, 1);

// 讀結果：照 run_round 自己的檔名
const failed = [], failedSig = [], parts = [];
for (const [label, sub] of [['業務流程', '3b_業務流程'], ['專門測試', '3_專門測試']]) {
  const f = path.join(ROOT, dir, sub, 'results.json');
  if (!fresh(f)) continue; // 這段沒跑（例：-Modules 沒這段）或是舊檔

  const rep = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
  const st = rep.stats || {};
  const walk = (s) => {
    for (const spec of s.specs || []) for (const t of spec.tests || []) if (t.status === 'unexpected') {
      failed.push(`${spec.title}（${spec.file}:${spec.line}）`);
      failedSig.push(errorSig(t.results?.at(-1)?.error?.message || t.results?.at(-1)?.errors?.[0]?.message));
    }
    (s.suites || []).forEach(walk);
  };
  (rep.suites || []).forEach(walk);
  parts.push(`${label} 通過 ${st.expected ?? 0}、失敗 ${st.unexpected ?? 0}${st.skipped ? `、略過 ${st.skipped}` : ''}`);
}
const md = path.join(ROOT, dir, '1E_探索即測試', '結果.md');
if (fresh(md)) {
  const t = fs.readFileSync(md, 'utf8');
  parts.push(`探索即測試 ${(t.match(/\*\*(通過 \d+、失敗 \d+[^*]*)\*\*/) || [])[1] || '（看 結果.md）'}`);
  for (const m of t.matchAll(/^- ❌ (.+?)：失敗\s*\n\s+- (.+)$/gm)) { failed.push(`探索即測試 ${m[1]}`); failedSig.push(errorSig(m[2])); }
}

let note = '';
if (failed.length) {
  const jobId = body.match(/工單[：:]\s*([0-9a-f-]{32,36})/)?.[1];
  const handoff = { card, failed, failedSig, trace: dir.replace(/\\/g, '/'), title: `分類失敗：完整一輪 ${mods.join('、') || '全部模組'}`.slice(0, 80),
    body: [...(jobId ? [`工單：${jobId}`] : []), `來源：完整一輪腳本卡 ${card}`, '要做什麼：失敗分類與查重（Notion Bug Tracker 已有的不要重開），回寫最後驗證',
      ...(mods.length === 1 ? [`模組代碼：${mods[0]}`] : []), `結果：${dir}`, '失敗：', ...failed.map((f) => `- ${f}`)].join('\n') };
  if (READ) console.log(`[--read] 會寫交接檔：\n${handoff.body}`);
  else {
    const hd = process.env.QA_HANDOFF_DIR || path.join(ROOT, 'state', 'defect_handoff'); // 固定流程給自己的資料夾，job_closer 不會撿走
    fs.mkdirSync(hd, { recursive: true });
    fs.writeFileSync(path.join(hd, `${card}.json`), JSON.stringify(handoff, null, 1), 'utf8');
  }
  note = BODY != null ? '；失敗交固定流程比對已知缺陷、新的才問 AI' : '；失敗交 job_closer：已知缺陷直接回寫，新的才開缺陷員卡';
}
// 文件：沒有這個檔（沒有要更新的頁）→ 跳過
const docs = path.join(ROOT, dir, '5_要更新文件的頁面.md');
if (READ && fs.existsSync(docs)) note += '；（--read）有 5_要更新文件的頁面.md，實跑時會開文件員卡';
else if (BODY != null && fresh(docs) && /^\| /m.test(fs.readFileSync(docs, 'utf8').split('\n').slice(2).join('\n'))) note += `；要更新文件的頁：${path.relative(ROOT, docs).split(path.sep).join('/')}`; // 固定流程自己開工單
else if (fresh(docs) && /^\| /m.test(fs.readFileSync(docs, 'utf8').split('\n').slice(2).join('\n'))) {
  const jobId = body.match(/工單[：:]\s*([0-9a-f-]{32,36})/)?.[1] || '';
  const mk = hermes(['kanban', 'create', '【完整一輪】文件員：更新文件草稿', '--assignee', process.env.QA_PROFILE || 'qa', '--workspace', `dir:${ROOT}`, '--created-by', 'qachief', '--idempotency-key', `round-docs:${card}`, '--json',
    '--body', [`工單：${jobId}`, `來源：完整一輪腳本卡 ${card}`, `要做什麼：照 ${dir}/5_要更新文件的頁面.md 更新草稿（員工/文件員.md 第 3～8 步），只寫草稿、不發佈`].join('\n')]);
  note += `；要更新文件的頁 → 文件員卡 ${mk.stdout?.match(/t_[0-9a-f]+/)?.[0] || '開卡失敗'}`;
}
out(`完整一輪（${mods.join('、') || '全部模組'}，${Math.round((Date.now() - t0) / 60000)} 分，run_round 結束碼 ${r.status}）：${parts.join('；') || '沒讀到結果'}${failed.length ? `。失敗 ${failed.length} 項` : ''}${note}。結果 ${dir.replace(/\\/g, '/')}`);
