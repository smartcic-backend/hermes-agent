// 看失敗、修測試的 AI（預設 Haiku，辦公室可換：ai_models.mjs USES）。AI 碰不到真的檔案：
//   askLook   看失敗、給建議（suggest_fail.mjs）：只能讀、搜
//   makeRoom  複製一份專案資料到暫存資料夾（業務規則、頁面 metadata、測試、程式都有，12-29 使用者：所有檔案都可以看），
//             加上這次失敗的資料（訊息、當下的畫面內容、截圖、trace 重點）。放密碼、登入狀態的檔不在裡面：AI 看到的會送到 Anthropic
//   askFix    改測試：能讀、搜，只能改那一支；都出不了那個資料夾；沒有終端機、沒有密碼、碰不到受測系統
// 選 Hermes 的模型時不給工具（它的工具關不住，寫得到真的專案，12-29 實測）：要看的檔程式先挑好放進問題，要改的由它回「哪段換成哪段」、程式改在複本上
// 改完由 write_test.mjs 只把那一支測試拿回來，過了護欄（test_guard.mjs）才實跑。
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { digest } from '../lib/trace_digest.mjs';
import { ROOT } from '../lib/paths.mjs';
import { askerOf, askFor, isClaude, modelOf } from './ai_models.mjs';
import { whereOf } from './where_fail.mjs';

export const EVIDENCE = '失敗資料';
const DIRS = ['系統知識', 'tests', 'pom', 'scripts', 'skills', 'config', '專案管理'];
const TEXT = /\.(md|json|ts|mjs|cjs|js|py|sh|txt|tsv|ya?ml)$/;
const LOOK = 'Read,Grep,Glob';
// 對錯看哪裡：AI 只看測試檔時，把規則寫明「應該擋」的缺陷判成測試寫錯（12-29 P16）
export const GUIDE = `工作資料夾是這個專案的複本，都可以看：
- 系統知識/業務規則/<模組>.md：**對錯以這裡為準**，寫了使用者哪天確認過什麼。先用 Grep 搜這個功能。
- 系統知識/頁面/<模組>/<頁>.json：這一頁有哪些欄位、按鈕、視窗、API。系統知識/業務流程/<模組>.md：流程怎麼走。
- tests/specs、pom：測試和頁面物件的原始碼。可能比這次失敗還新；跟失敗當下的寫法不一樣時，以現在的檔為準。`;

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
  const pick = (f) => { const n = path.basename(f); return !n.startsWith('.') && n !== 'node_modules' && (fs.statSync(f).isDirectory() || TEXT.test(n)); };
  for (const r of DIRS) if (fs.existsSync(path.join(ROOT, r))) fs.cpSync(path.join(ROOT, r), path.join(dir, r), { recursive: true, filter: pick });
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

/** Claude Code 權限規則用的絕對路徑（C:/x → /c/x） */
export const claudePath = (f) => f.split(path.sep).join('/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);

// 不給工具的模型：把要看的內容直接放進問題（太長的截掉，Qwen 讀太多會打轉）
const cut = (t, n) => (t.length > n ? `${t.slice(0, n)}\n…（後面太長，略）` : t);
export function packed(dir, { file, module, seen }) {
  const part = (f, n) => (f && TEXT.test(f) && fs.existsSync(path.join(dir, f)) ? [`=== ${f} ===\n${cut(fs.readFileSync(path.join(dir, f), 'utf8'), n)}`] : []);
  const at = '系統知識/業務規則'; // 一份可能管好幾個模組：IPAM.md＝IPAM固網管理、IPAM行動網路管理
  const rules = module && fs.existsSync(path.join(dir, at)) ? fs.readdirSync(path.join(dir, at)).filter((f) => module.startsWith(f.replace(/\.md$/, ''))).map((f) => `${at}/${f}`) : [];
  return ['你沒有工具，要看的內容都在下面。', ...part(file, 40e3), ...seen.filter((f) => TEXT.test(f)).slice(0, 3).flatMap((f) => part(f, 12e3)), ...rules.flatMap((f) => part(f, 20e3))].join('\n\n');
}
const SWAP = `你不能直接改檔。每個要改的地方回一段，前後不要加別的符號；「找」要跟檔案裡一字不差、而且只出現一次：
<<<<找
原本的幾行
====換成
改好的幾行
>>>>`;
/** 把 AI 回的「哪段換成哪段」套進去；對不上就丟錯，不亂猜 */
export function swap(code, text) {
  const eol = code.includes('\r\n') ? '\r\n' : '\n';
  let out = code.replace(/\r\n/g, '\n');
  for (const [, a, b] of String(text).replace(/\r\n/g, '\n').matchAll(/<<<<找\n([\s\S]*?)\n====換成\n([\s\S]*?)\n?>>>>/g)) {
    if (out.split(a).length !== 2) throw new Error(`AI 要改的那段在檔案裡對到 ${out.split(a).length - 1} 處：${a.trim().slice(0, 80)}`);
    out = out.replace(a, () => b);
  }
  return out.replace(/\n/g, eol);
}

export function promptOf({ file, why, seen, again }) {
  return [
    again ? '你剛才改的還沒過，這是最新的失敗資料，請再改一次。' : '這支 Playwright 測試失敗了，判斷是測試自己過時（不是受測系統壞）。請直接改好它。',
    `要改的檔：${file}（用 Edit 改這一支，別的檔改了也不會用）`,
    `失敗資料：${seen.join('、')}。error-context.md 有失敗當下整個畫面的內容，先看它：要找的東西現在叫什麼、在哪裡。`,
    ...(why ? [`先前的判斷：${why}`] : []),
    '',
    GUIDE,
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
export async function askLook(prompt, { run, timeoutMs }, ask = askerOf(modelOf('look')), { model = modelOf('look'), plain = askFor } = {}) {
  const room = makeRoom();
  try {
    const seen = putEvidence(room.dir, run);
    if (!isClaude(model)) return await plain('look', `${prompt}\n\n${packed(room.dir, { ...whereOf(run.failed[0], run.scope), seen })}`, { skill: 'analyze-failure', timeoutMs });
    return await ask(`${prompt}\n\n${GUIDE}\n- 這次的失敗資料：${seen.join('、')}。error-context.md 是失敗當下整個畫面的內容，先看它。`, { skill: 'analyze-failure', session: room.session, cwd: room.dir, tools: LOOK, timeoutMs, maxTurns: 30 });
  } finally { fs.rmSync(room.dir, { recursive: true, force: true }); }
}

/** 回 { text, code, ms }：code＝改完的內容 */
export async function askFix({ room, file, module = '', why, run, again = false, timeoutMs = 5 * 60e3 }, ask = askerOf(modelOf('fix')), { model = modelOf('fix'), plain = askFor } = {}) {
  const seen = putEvidence(room.dir, run);
  if (!isClaude(model)) {
    const at = path.join(room.dir, file);
    const { text, ms } = await plain('fix', [promptOf({ file, why, seen, again }), SWAP, packed(room.dir, { file, module, seen })].join('\n\n'), { timeoutMs });
    fs.writeFileSync(at, swap(fs.readFileSync(at, 'utf8'), text), 'utf8');
    return { text: text.replace(/<<<<找[\s\S]*?>>>>/g, '').trim(), ms, code: fs.readFileSync(at, 'utf8') };
  }
  const { text, ms } = await ask(promptOf({ file, why, seen, again }), { session: room.session, cwd: room.dir, tools: `${LOOK},Edit`, allow: [`Edit(/${claudePath(path.join(room.dir, file))})`], timeoutMs, maxTurns: 40 });
  return { text, ms, code: fs.readFileSync(path.join(room.dir, file), 'utf8') };
}
