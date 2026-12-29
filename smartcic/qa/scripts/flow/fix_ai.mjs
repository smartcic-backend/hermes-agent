// 看失敗、修測試的 AI（12-29 使用者：先用 Haiku）。AI 碰不到真的檔案：
//   askLook   看失敗、給建議（suggest_fail.mjs）：只有 Read
//   makeRoom  複製一份 tests／pom 到暫存資料夾，加上這次失敗的資料（訊息、當下的畫面內容、截圖、trace 重點）
//   askFix    改測試：Read、Edit，只能在那個資料夾裡、只能改那一支；沒有終端機、沒有密碼、碰不到受測系統
// 改完由 write_test.mjs 只把那一支測試拿回來，過了護欄（test_guard.mjs）才實跑。
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { digest } from '../lib/trace_digest.mjs';
import { ROOT } from '../lib/paths.mjs';
import { askClaude } from './ask_claude.mjs';

const EVIDENCE = '失敗資料';

/** 這次每條失敗附的檔（畫面內容、截圖）：從 Playwright 的 results.json 找 */
function attachments(traceDir, lines) {
  const mine = (title) => lines.some((l) => l.includes(title)); // 只給要看的那幾條
  const out = [];
  let j;
  try { j = JSON.parse(fs.readFileSync(path.resolve(ROOT, traceDir, 'results.json'), 'utf8')); } catch { return out; }
  const walk = (s) => {
    for (const p of (s.specs || []).filter((x) => mine(x.title))) for (const t of p.tests) for (const r of t.results) if (r.status !== 'passed') for (const a of r.attachments || []) if (a.path && ['error-context', 'screenshot'].includes(a.name)) out.push(path.resolve(ROOT, a.path));
    (s.suites || []).forEach(walk);
  };
  (j.suites || []).forEach(walk);
  return out.filter((f) => fs.existsSync(f));
}

export function makeRoom() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-fix-'));
  for (const r of ['tests/specs', 'pom']) fs.cpSync(path.join(ROOT, r), path.join(dir, r), { recursive: true, filter: (f) => fs.statSync(f).isDirectory() || /\.(ts|json)$/.test(f) });
  return { dir, session: randomUUID() };
}

/** 把這次的失敗寫進資料夾；回 AI 要看的檔（相對路徑） */
export function putEvidence(dir, run, d = { digest, attachments }) {
  const to = path.join(dir, EVIDENCE);
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(to);
  const text = (run.failed || []).map((line, i) => {
    const nth = run.failed.slice(0, i).filter((x) => x === line).length;
    return `## ${line}\n\n失敗訊息：${run.failedSig?.[i] || '（沒抓到）'}\n\ntrace 重點：\n${run.trace ? d.digest(run.trace, line, {}, nth) : '（沒有）'}\n`;
  }).join('\n');
  fs.writeFileSync(path.join(to, '訊息.md'), text, 'utf8');
  const files = ['訊息.md'];
  for (const [i, f] of (run.trace ? d.attachments(run.trace, run.failed) : []).slice(0, 8).entries()) {
    const name = `${i + 1}_${path.basename(f)}`;
    fs.copyFileSync(f, path.join(to, name));
    files.push(name);
  }
  return files.map((f) => `${EVIDENCE}/${f}`);
}

export function promptOf({ file, why, seen, again }) {
  return [
    again ? '你剛才改的還沒過，這是最新的失敗資料，請再改一次。' : '這支 Playwright 測試失敗了，判斷是測試自己過時（不是受測系統壞）。請直接改好它。',
    `要改的檔：${file}（用 Edit 改這一支，別的檔改了也不會用）`,
    `失敗資料：${seen.join('、')}。error-context.md 有失敗當下整個畫面的內容，先看它：要找的東西現在叫什麼、在哪裡。`,
    ...(why ? [`先前的判斷：${why}`] : []),
    '',
    '規則（程式會逐條比對，違反就整個作廢）：',
    '- 只改操作的方式：找元素的寫法、等待、挑前置資料。',
    '- 每個 expect(...) 整句一個字都不能動，也不能刪、不能註解掉。',
    '- 不能加 test.skip／fixme、catch、if、提早 return 讓它「看起來過」；不要用固定秒數的等待。',
    '- 改最少的地方。畫面內容裡找得到根據才改；找不到根據、或要改 expect 才會過，就不要動檔案。',
    '',
    '你不能跑測試，改完由程式跑。最後用一兩句中文說：哪裡過時、改成什麼；不改的話說為什麼。',
  ].join('\n');
}

/** 看失敗：在複本裡只能讀。回 { text, ms } */
export async function askLook(prompt, { run, timeoutMs }, ask = askClaude) {
  const room = makeRoom();
  try {
    const seen = putEvidence(room.dir, run);
    return await ask(`${prompt}\n\n工作資料夾裡有測試原始碼（tests/specs、pom）和這次的失敗資料：${seen.join('、')}。error-context.md 是失敗當下整個畫面的內容，先看它。`, { skill: 'analyze-failure', session: room.session, cwd: room.dir, tools: 'Read', timeoutMs, maxTurns: 30 });
  } finally { fs.rmSync(room.dir, { recursive: true, force: true }); }
}

/** 回 { text, code, ms }：code＝改完的內容 */
export async function askFix({ room, file, why, run, again = false, timeoutMs = 5 * 60e3 }, ask = askClaude) {
  const seen = putEvidence(room.dir, run);
  const abs = path.join(room.dir, file).split(path.sep).join('/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);
  const { text, ms } = await ask(promptOf({ file, why, seen, again }), { session: room.session, cwd: room.dir, tools: 'Read,Edit', allow: [`Edit(/${abs})`], timeoutMs, maxTurns: 40 });
  return { text, ms, code: fs.readFileSync(path.join(room.dir, file), 'utf8') };
}
