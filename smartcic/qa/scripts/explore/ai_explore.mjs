#!/usr/bin/env node
// AI 探索（12-24 使用者：探索改成 AI 自己開瀏覽器操作，辦公室只傳要測哪一頁）。
// 固定流程「探索幾頁」（flow/explore_flow.mjs）叫這支：頁面從 --module／--only 進，結果只從 結果.json 出。
// 瀏覽器由這裡開、登入、開到要測的頁、測完關（ticket_browser.mjs），一頁一個，同時跑幾張都不會互搶；AI 只連進來操作。
// 指示全在 skills/explore-page/SKILL.md，這裡只給操作瀏覽器的指令；AI 每一步印一行人話，辦公室「執行中」卡片讀 log 最後一行。
//
//   node scripts/explore/ai_explore.mjs --module=vms --only=/weaknessQuery[,/其他頁] --out=<資料夾> [--hint="<使用者補充的話>"] [--model=<flow/ai_models.mjs 的代號>]
//
// 產出：結果.json（流程、首頁都讀這份；verdicts 一頁一筆，格式同 explore.mjs）、結果.md（給人看）、<頁名>_AI報告.md（AI 原文）、<頁名>_步驟.jsonl（每一步用了什麼工具、看到什麼）
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isAiDown } from '../flow/ask_ai.mjs';
import { askerOf, DEFAULT } from '../flow/ai_models.mjs';
import { loadEnv } from '../lib/env.mjs';
import { failReason } from '../lib/fail_reason.mjs';
import { 模組名稱of } from '../lib/modules.mjs';
import { pageRules } from '../lib/page_rules.mjs';
import { 讀頁面 } from '../lib/page_store.mjs';
import { ROOT } from '../lib/paths.mjs';
import { openTicketBrowser } from './ticket_browser.mjs';

// 預設用 Haiku（12-24 使用者；12-29 起可以選，flow/ai_models.mjs）：本機的 Qwen 常常原地打轉，被切斷或做到逾時，拆成幾段對話也一樣
const AI = { timeoutMs: 25 * 60e3, maxTurns: 150 };
// 動作少於這個數就說「沒問題」不算測過（12-24 實測：只動 3 下就回報正常的，兩個真缺陷都漏掉）
export const MIN_ACTIONS = 5;
const HAND_IN_MS = 5 * 60e3; // 留給 AI 交報告的時間

const ACTIONS = { click: '按', dblclick: '按兩下', fill: '輸入', pressSequentially: '輸入', press: '按鍵', selectOption: '選', check: '勾選', uncheck: '取消勾選', dragTo: '拖曳', setInputFiles: '上傳' };

/** 指令的輸出 → 真的做到的動作（人話，一次串好幾個指令就有好幾個）。看 Playwright 回報「跑了哪行」，不看 AI 說它要做什麼 */
export function actionsOf(output = '') {
  const ran = String(output).matchAll(/await page\.((?:(?!await page\.|\\n|\n).)*)\.(\w+)\(((?:(?!\\n|\n).)*)\);/g);
  return [...ran].filter(([, , method]) => ACTIONS[method]).map(([, target, method, arg]) => {
    const what = [target.match(/(?:name: |getBy(?:Text|Label|Placeholder|Title|AltText)\()'([^']*)'/)?.[1], arg.match(/^'([^']*)'/)?.[1]].filter(Boolean).join('：');
    return `${ACTIONS[method]}${what && `「${what}」`}`;
  });
}

const TITLES = ['發現', '沒測到的', '改了什麼', '做了什麼'];
/** AI 的回報 → { findings, untested, changed }；沒照格式回 null（不能當成沒問題）。一條＝「- 」開頭那行，加上接在下面的行 */
export function parseReport(text = '') {
  const parts = {};
  let at = null;
  for (const line of text.split('\n')) {
    const title = TITLES.find((t) => line.replace(/[#*\s：:]/g, '') === `【${t}】`); // 標題自己一行才算；發現裡提到「【新增】」不是標題
    if (title) { at = parts[title] = []; continue; }
    if (!at || !/[\p{L}\p{N}]/u.test(line)) continue;
    const body = line.replace(/^\s*(?:[-*•]|\d+[.、)])\s*/, '').trim();
    if (body === line.trim() && at.length) at[at.length - 1] += ` ${body}`;
    else at.push(body);
  }
  const list = (t) => (parts[t] || []).filter((l) => !/^沒有[。.]?$/.test(l));
  const said = list('發現'), findings = said.filter((l) => /證據[：:]/.test(l)); // 發現一定要附證據；「沒有發現問題」這種話不是一條發現
  if (!parts.發現?.length || (said.length && !findings.length)) return null;
  return { findings, untested: [...list('沒測到的'), ...said.filter((l) => !findings.includes(l)).map((l) => `AI 提到但沒附證據：${l}`)], changed: list('改了什麼') };
}

// 發現後面的「｜截圖：發現1.png」（12-31 使用者：探索的問題要有截圖）：拆出來另外記，文字不帶檔名（會進 Notion 缺陷）。
// failShots 跟 fails 一一對應，只放檔名；檔案在 shots（瀏覽器關掉才複製過去），辦公室照檔名找（fail_shot.mjs）
const SHOT = /\s*[｜|]\s*截圖[：:]\s*(\S+?\.png)\s*/;
export function splitShots(fails) {
  return { fails: fails.map((f) => f.replace(SHOT, ' ').trim()), failShots: fails.map((f) => path.basename(f.match(SHOT)?.[1] || '')) };
}

/** AI 邊做邊寫下的發現（「- 哪裡不對勁｜證據：…」單獨一行），重複的只留一條。中斷時靠這個，不用等最後的報告 */
export const notedIn = (text = '') => [...new Set([...text.matchAll(/^\s*[-*•]\s*(\S.*[｜|]\s*證據[：:]\s*\S.*?)\s*$/gm)].map((m) => m[1]))];

/** 給 AI 的這一頁資料（一行一項）：能不能碰照 lib/page_rules.mjs，跟辦公室選單同一份 */
const briefOf = (name, browser, { readonly, protect }, hint) => [
  `探索 ${name}`,
  hint && `使用者補充（他懂這個系統：照這個測、照這個判斷什麼算正常；下面不能動的資料還是不能動）：${hint}`,
  `瀏覽器指令：${browser.command}`,
  `畫面檔資料夾：${browser.dir}/`,
  `不能動的資料：列上有「${[...new Set([...protect, process.env.TEST_USERNAME].filter(Boolean))].join('」「')}」的`,
  readonly && `這一頁只能看：${readonly}`,
  '有些頁的送出會被測試程式擋下，那不是缺陷',
].filter(Boolean).join('\n');

// AI 話講到一半斷掉、時間到、沒照格式回：接著同一段對話，先請它做完，再不行就請它把看到的交出來。
// 以前整張變空白，連它已經找到的問題、新增的資料都沒回報
const GO_ON = '剛才中斷了，瀏覽器還開著。從剛才的地方繼續，做過的不用重做；做完照原本說的四段格式回報。';
const BAD_FORMAT = 'AI 沒照格式回報';
const HAND_IN = '不要再操作，也不要用任何工具。照原本說的四段格式，回報到目前為止看到的。';

/** 探索一頁：網址進，verdict 出。AI 沒開起來、沒照格式回、動太少都是「沒跑完」，不丟錯（其他頁照跑） */
export async function explorePage({ page, name, base, out, hint = '' }, { ask = askerOf(DEFAULT), openBrowser = openTicketBrowser, log = console.log } = {}) {
  const file = (x) => path.join(out, `${page.replace(/\W+/g, '_')}_${x}`);
  const shots = [];
  const result = (verdict, { fails = [], warns = [], changed = [], env = false } = {}) => ({ module: page.split('/')[1], page, name, verdict, ...splitShots(fails), warns, changed: changedOf(changed, sent(browser)), env, shots, actions, ms: Date.now() - t0 });
  const t0 = Date.now();
  let browser, actions = 0;
  const rules = pageRules(page);
  if (rules.skip) return result('沒跑完', { fails: [`這一頁設定成不探索：${rules.skip}`] });
  for (const x of ['步驟.jsonl', 'AI報告.md', '截圖']) fs.rmSync(file(x), { recursive: true, force: true }); // 同一張工單重跑：不要跟上一次的混在一起
  let typing = '', said = '', told = ''; // typing＝AI 正在打的字（一小段一小段來），said＝最近講完的一句，told＝從頭到現在講的全部
  const onEvent = (e) => {
    if (e.type === 'text') { typing += e.text; told += e.text; return; }
    if (typing) told += '\n';
    if (typing.trim()) { said = typing.replace(/\s+/g, ' ').trim(); fs.appendFileSync(file('步驟.jsonl'), `${JSON.stringify({ type: 'text', text: typing })}\n`); }
    typing = '';
    if (e.type !== 'tool_use' && e.type !== 'tool_result') return;
    fs.appendFileSync(file('步驟.jsonl'), `${JSON.stringify(e)}\n`);
    if (e.type !== 'tool_result') return;
    const did = actionsOf(e.output);
    actions += did.length;
    log(`${name}：第 ${actions} 次操作，${did.join('、') || '看畫面'}${said && `｜AI：${said}`}`);
  };
  try {
    log(`${name}：開瀏覽器、登入`);
    browser = await openBrowser(base + page);
    const chat = { ...AI, session: randomUUID(), cwd: browser.dir, allow: [`Bash(${browser.command} *)`, 'Bash(sleep *)'], onEvent };
    const deadline = Date.now() + AI.timeoutMs;
    let report = null, cut = null; // cut＝被切斷還沒做完（重複輸出、時間到）；只是格式不對不算
    for (const prompt of [briefOf(name, browser, rules, hint), GO_ON, HAND_IN]) {
      const left = deadline - Date.now(), first = !actions;
      if (prompt === GO_ON && (!cut || left < HAND_IN_MS)) continue; // 做完了只是格式不對、或時間不夠再做：直接請它交
      try {
        const { text } = await ask(prompt, { ...chat, ...(first ? { skill: 'explore-page' } : {}), timeoutMs: prompt === HAND_IN ? HAND_IN_MS : left });
        fs.writeFileSync(file('AI報告.md'), text);
        report = parseReport(text);
        if (prompt !== HAND_IN) cut = null;
      } catch (e) { cut = e; }
      if (report) break;
      if (!actions) break; // 一開始就沒動：是 AI 沒開起來，再問也沒用
      log(`${name}：${cut?.message || BAD_FORMAT}，接著同一段對話再問一次`);
    }
    // 有完整報告就照報告（它中途以為有問題、後來確認沒事的不會列）；沒有的話，加上它邊做邊記的
    const noted = cut || !report ? notedIn(told) : [];
    if (!report && !noted.length) throw cut || new Error(BAD_FORMAT);
    const { untested = [], changed = [] } = report || {}, findings = [...new Set([...(report?.findings || []), ...noted])];
    const warns = [...(cut || !report ? [`AI 沒做完就中斷（${cut?.message || BAD_FORMAT}），只有中斷前看到的`] : []), ...untested];
    if (findings.length) return result('失敗', { fails: findings, warns, changed });
    if (cut) return result('沒跑完', { fails: ['AI 做到一半中斷，中斷前沒看到問題，不能算測過'], warns, changed, env: true });
    if (actions < MIN_ACTIONS) return result('沒跑完', { fails: [`AI 只操作 ${actions} 次就說沒問題，不算測過`], warns, changed });
    return result('通過', { warns, changed });
  } catch (e) {
    // env＝環境或 AI 的事，修好重跑就好，不用人判斷（固定流程看這個欄位，不要再從文字猜）
    const known = failReason(e.message);
    const why = known.env ? known.why : `${browser ? '' : '瀏覽器沒開到要測的頁（登入或開頁沒成功）：'}${e.message.split('\n')[0]}`; // 只取第一行，後面是 Playwright 的過程
    return result('沒跑完', { fails: [why], env: !browser || !actions || isAiDown(e) || known.env }); // 一次都沒操作＝AI 沒開起來
  } finally {
    if (browser) { shots.push(...keepShots(browser.dir, file('截圖'))); await browser.close(); }
  }
}

// AI 截的圖留在工單資料夾當證據（瀏覽器關掉，暫存的畫面檔就刪了）；報告讀 verdict 的 shots
function keepShots(from, to) {
  const pngs = fs.existsSync(from) ? fs.readdirSync(from).filter((x) => x.endsWith('.png')) : [];
  if (pngs.length) fs.mkdirSync(to, { recursive: true });
  return pngs.map((f) => { fs.copyFileSync(path.join(from, f), path.join(to, f)); return path.relative(ROOT, path.join(to, f)).split(path.sep).join('/'); });
}

// AI 在「改了什麼」寫一句「沒有新增、修改…只改了篩選」不是改資料（12-29：卡片寫成「AI 改了受測系統的資料」）；真的有送出就全部留著
export const changedOf = (said, real) => (real.length ? [...said, ...real] : said.filter((x) => !/^(沒有|未|無)/.test(x)));

// 真的送出過、會改資料的請求，不管 AI 有沒有說都列（12-24：它說新增 1 筆，實際可能還刪了別的）
function sent(browser) {
  const n = {};
  for (const w of browser?.writes || []) n[w] = (n[w] || 0) + 1;
  return Object.keys(n).length ? [`實際送出 ${browser.writes.length} 次會改資料的請求：${Object.entries(n).map(([w, c]) => (c > 1 ? `${w}（${c} 次）` : w)).join('、')}`] : [];
}

const resultMd = (verdicts) => verdicts.map((v) => [`## ${v.name}：${v.verdict}`, ...v.fails.map((x) => `- ${x}`), ...v.warns.map((x) => `- 沒測到：${x}`), ...v.changed.map((x) => `- 改了資料：${x}`)].join('\n')).join('\n\n');

// 先寫暫存檔再改名：讀的人不會看到寫一半的
function save(out, base, verdicts) {
  // card：工單卡片上也要寫
  const notes = verdicts.filter((v) => v.changed.length).map((v) => ({ card: true, text: `AI 改了受測系統的資料（${v.name}）：${v.changed.join('；')}` }));
  for (const [name, text] of [['結果.json', JSON.stringify({ at: new Date().toISOString(), 受測系統: base, verdicts, notes }, null, 2)], ['結果.md', resultMd(verdicts)]]) {
    fs.writeFileSync(path.join(out, `${name}.tmp`), text);
    fs.renameSync(path.join(out, `${name}.tmp`), path.join(out, name));
  }
}

async function main() {
  loadEnv();
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) || '';
  const module = arg('module'), hashes = arg('only').split(',').filter(Boolean), out = arg('out');
  const base = (process.env.TEST_BASE_URL || '').replace(/\/$/, '');
  if (!module || !hashes.length || !out || !base) { console.error('錯誤：要給 --module、--only、--out，.env 要有 TEST_BASE_URL'); return 2; }
  fs.mkdirSync(out, { recursive: true });
  console.log(`受測系統：${base}`);
  const verdicts = [], ask = askerOf(arg('model') || DEFAULT);
  for (const h of hashes) {
    const page = `/${module}/#${h}`;
    const v = await explorePage({ page, name: `${模組名稱of(module) || module} › ${讀頁面(page)?.name || h}`, base, out, hint: arg('hint') }, { ask });
    console.log(`${v.name}：${v.verdict}${v.fails.length ? `，${v.fails.join('；')}` : ''}`);
    verdicts.push(v);
    save(out, base, verdicts); // 每頁做完就存：後面的頁出事，前面的結果還在
  }
  return 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
