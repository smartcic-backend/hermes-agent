// 固定流程（LangGraph）裡的 AI 節點（D38）：叫一次 Hermes profile（oneshot，不經 gateway、不開看板卡），回 AI 的文字。
// 輸入由腳本整理好，AI 不用查任何東西；換模型或換呼叫方式只改這支。
//
//   import { askAI } from './ask_ai.mjs'
//   const { text, ms } = await askAI(QA_PROFILE, '……只回一行 JSON', { skill: 'analyze-failure' })
//
// skill（12-02）：每個 AI 節點對應一份 skills/<skill>/SKILL.md，這裡直接把內容放在問題最前面，
// AI 不用自己去找、去讀；規則只寫在 skill 一個地方（profile 的 SOUL.md 不放規則）。
//
// HERMES_BIN 指到 .mjs＝單元測試的假 hermes（用 node 跑）。
// 11-13 實測：qadefect oneshot 回一行 JSON 約 23 秒；`-t none` 會被 Hermes 拒絕，工具範圍靠 profile 本身（D37 已只留 kanban／skills／clarify／todo）。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

import { hermesUpdateState, BLOCKED_BY_UPDATE, HOW_TO_FIX } from './hermes_update.mjs';
import { hermesBin } from '../lib/hermes_paths.mjs';
import { kanban, queueMode } from '../runner/kanban.mjs';
import { paths } from '../lib/paths.mjs';

const HERMES = () => hermesBin();

// QA 的 AI 只用一個 Hermes profile（12-02：以前一個員工一個，qaflow／qadefect／qadocs）。模型、帳號、預設工具都在這個 profile；
// 要動手的節點（寫測試、看圖）每次呼叫自己帶 toolsets，其他節點只判斷、不給工具。QA_PROFILE 可換名字
export const QA_PROFILE = process.env.QA_PROFILE || 'qa';

// 叫 AI 前先看 Hermes 是不是在更新（11-26）：更新中 Hermes 會擋掉所有 AI 呼叫。
// 正在更新＝每 pollMs 看一次、最多等 waitMs；更新卡在一半＝不會自己好，直接停、講怎麼修。
export async function waitHermesReady({ waitMs = 10 * 60e3, pollMs = 10e3, state = hermesUpdateState, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const t0 = Date.now();
  for (;;) {
    const s = state();
    if (s.state === 'ok') return;
    if (s.state === 'unfinished') throw new Error(s.detail);
    if (Date.now() - t0 >= waitMs) throw new Error(`Hermes 更新等了 ${Math.round(waitMs / 60e3)} 分鐘還沒好，AI 先不叫。${HOW_TO_FIX}`);
    await sleep(pollMs);
  }
}

const SKILLS_DIR = paths.root('skills');

/** skill 的內文（去掉開頭 --- 那段 frontmatter）；找不到檔直接丟錯：節點寫錯 skill 名要馬上看到，不能默默不帶規則 */
export function skillText(name, dir = SKILLS_DIR) {
  const f = path.join(dir, name, 'SKILL.md');
  if (!fs.existsSync(f)) throw new Error(`找不到 skill「${name}」（${f}）`);
  return fs.readFileSync(f, 'utf8').replace(/^\s*---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
}

/** 把 skill 放在問題前面；沒給 skill 原樣回 */
export function withSkill(prompt, skill, dir) {
  if (!skill) return prompt;
  return `===== 這一步的做法（skill：${skill}，照這份做）=====\n${skillText(skill, dir)}\n\n===== 這次的資料與要回的格式 =====\n${prompt}`;
}

// toolsets／cwd：寫測試那種要動手的 AI（11-24）才給；判斷點照舊不給工具
// QA_AI_VIA=kanban（契約_統一用Hermes看板.md 階段 2）：改開一張看板子卡指派給 profile，Hermes 叫醒它、做完 kanban_complete 交回一行答案；
// 看板上看得到 AI 在做什麼。沒設時跟著 QA_QUEUE（kanban 就走看板），其他照舊 oneshot。
// 帶 toolsets 的（看圖 vision）、指定模型的照舊 oneshot：看板派出去的 AI 只有 profile 本身的工具和模型。
export const aiVia = () => (process.env.QA_AI_VIA || (queueMode() === 'kanban' ? 'kanban' : 'oneshot')).toLowerCase();
export async function askAI(profile, prompt, o = {}) {
  // 看板子卡標題用原本問題的第一行（套了 skill 之後第一行是 skill 標題，每張都一樣）
  if (!o.title) o = { ...o, title: String(prompt).split('\n').find((l) => l.trim())?.slice(0, 60) || '' };
  prompt = withSkill(prompt, o.skill, o.skillsDir);
  const t0 = Date.now();
  try {
    await waitHermesReady(o.ready);
    const r = aiVia() === 'kanban' && !o.toolsets && !o.model ? await askViaKanban(profile, prompt, o) : await askOnce(profile, prompt, o);
    recordAiCall({ ms: r.ms });
    return r;
  } catch (e) {
    recordAiCall({ ms: Date.now() - t0, error: e.message });
    // aiDown＝AI 根本沒給答案（連不上、更新擋住、逾時、結束碼不對）：環境的事，呼叫端不要重試、不要丟給人決定（12-17 #21）。
    // 看板子卡「舉手」是 AI 有回應、要人決定，不算
    if (!/舉手/.test(e.message)) e.aiDown = true;
    throw e;
  }
}

// 開子卡 → 每 pollMs 看一次 → done 回 result；blocked（AI 舉手要人決定）或逾時 → reject（呼叫端照原本「AI 沒回答」處理）
// unclaimedMs（預設 1 分，QA_AI_UNCLAIMED_MS）內子卡一直沒被接走（gateway 沒開，沒人派工）→ 停掉子卡、改走 oneshot。
export async function askViaKanban(profile, prompt, o = {}) {
  const { timeoutMs = 300000, cwd, title = '', pollMs = 3000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    unclaimedMs = Number(process.env.QA_AI_UNCLAIMED_MS || 60000) } = o;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-ask-'));
  const q = path.join(dir, 'q.txt');
  fs.writeFileSync(q, prompt, 'utf8');
  const t0 = Date.now();
  const made = kanban('ask', { profile, title: title || prompt.split('\n')[0].slice(0, 60), 'body-file': q, 'from-card': process.env.QA_CARD, timeout: Math.ceil(timeoutMs / 1000), workdir: cwd });
  fs.rmSync(dir, { recursive: true, force: true });
  if (!made.card) throw new Error(`${profile} 沒回答：開看板子卡失敗：${made.why || JSON.stringify(made)}`);
  for (;;) {
    const s = kanban('show', { card: made.card });
    const ms = Date.now() - t0;
    if (s.status === 'done') {
      const text = String(s.result || '').trim();
      if (!text) throw new Error(`${profile} 交回空白（看板卡 ${made.card}）`);
      return { text, ms, card: made.card };
    }
    if (s.status === 'blocked') throw new Error(`${profile} 舉手要人決定（看板卡 ${made.card}）：${s.reason || s.error || '沒寫原因'}`);
    if (s.status === 'ready' && ms > unclaimedMs
      && kanban('cancel', { card: made.card, if: 'ready', reason: `${Math.round(unclaimedMs / 1000)} 秒沒人接（Hermes gateway 沒開？），改直接叫 AI` }).ok) {
      process.stderr.write(`[ask_ai] 看板子卡 ${made.card} ${Math.round(unclaimedMs / 1000)} 秒沒被 ${profile} 接走（gateway 沒開？）→ 停掉子卡、改 oneshot\n`);
      const r = await askOnce(profile, prompt, o);
      return { ...r, ms: Date.now() - t0, fallback: 'oneshot' };
    }
    if (ms > timeoutMs) {
      kanban('cancel', { card: made.card, reason: `呼叫端等了 ${Math.round(timeoutMs / 60e3)} 分沒結果` });
      throw new Error(`${profile} 做到時間上限（${Math.round(timeoutMs / 60e3)} 分）還沒做完，被停掉（看板卡 ${made.card}，狀態 ${s.status}）`);
    }
    await sleep(pollMs);
  }
}

// stream-json 的 AI 跑在 Hermes gateway 裡，我們這端斷線 20 秒後 gateway 才真的停它（12-24 實測）：等它停了才算結束，不然呼叫端放了鎖、它還在動
const GATEWAY_STOP_MS = 30e3;

// reasoning：這次的思考強度（low／medium…），沒給照 profile 設定
// session：幫這段對話取名字；同一支程式裡再用同一個名字叫一次＝接著同一段對話講
//   12-31 .112（Hermes 2026.9.24）：「-c 名字 --create-if-missing」會先建空對話再接續，接續不准帶 -m／--provider／--reasoning
//   → 有指定模型就一定失敗（Resume retains gateway session policy）。改成：第一次不帶名字、照常帶模型，記下 Hermes 印的 session_id；
//   之後同名的用 --resume <id>，不帶建立時的參數（模型、工具組沿用第一次的）。新舊版 Hermes 都能用
// onEvent：AI 每用一次工具就回報（Hermes --format stream-json 的一筆：tool_use／tool_result／result），呼叫端拿來顯示進度
const resumeIds = new Map(); // 對話名 → Hermes 的 session_id
export function askOnce(profile, prompt, { timeoutMs = 300000, maxTurns = 2, toolsets = '', reasoning = '', session = '', onEvent, cwd, provider = '', model = '' } = {}) {
  // 用 --query-file：中文長文字放命令列參數在 Windows 會被截斷或跳脫錯
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-ask-'));
  const q = path.join(dir, 'q.txt');
  fs.writeFileSync(q, prompt, 'utf8');
  const bin = HERMES();
  const resume = session && resumeIds.get(session);
  const create = resume ? ['--resume', resume] : [...(toolsets ? ['-t', toolsets] : []),
    ...(provider ? ['--provider', provider] : []), ...(model ? ['-m', model] : []), // 沒給＝profile 設定的模型
    ...(reasoning ? ['--reasoning', reasoning] : [])];
  const args = ['-p', profile, 'chat', '-Q', '--oneshot', '--max-turns', String(maxTurns), ...create, ...(onEvent ? ['--format', 'stream-json'] : []), '--query-file', q];
  const [cmd, argv] = bin.endsWith('.mjs') ? [process.execPath, [bin, ...args]] : [bin, args];
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { windowsHide: true, ...(cwd ? { cwd } : {}) });
    let out = '';
    let err = '';
    if (onEvent) readEvents(p.stdout, (e) => { if (e.type === 'result') out += `${e.text || ''}\n${e.error || ''}`; onEvent(e); }, (l) => { out += `${l}\n`; });
    else p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; p.kill(); }, timeoutMs);
    p.on('close', async (code) => {
      clearTimeout(timer);
      if (timedOut && onEvent) await new Promise((r) => setTimeout(r, GATEWAY_STOP_MS));
      fs.rmSync(dir, { recursive: true, force: true });
      // 沒做完（逾時、格式不對）也記：呼叫端會接著同一段對話請它做完
      const id = session && !resume ? `${err}\n${out}`.match(/^\s*session_id:\s*(\S+)/m)?.[1] : '';
      if (id) resumeIds.set(session, id);
      const r = oneshotOutcome({ profile, code, out, err, timedOut, ms: Date.now() - t0, timeoutMs });
      if (r.error) reject(new Error(r.error));
      else resolve({ text: r.text, ms: r.ms });
    });
  });
}

// stream-json：一行一筆 JSON；不是 JSON 的行（Hermes 自己印的錯誤）交給 onText，跟一般輸出一樣拿來判斷原因
function readEvents(stream, onEvent, onText) {
  createInterface({ input: stream }).on('line', (l) => {
    if (l.startsWith('{"type"')) onEvent(JSON.parse(l));
    else if (l.trim()) onText(l);
  });
}

// Hermes 沒把問題送出去時印的話（12-17 實測：gateway 連不上，印在 stdout）：這段不是 AI 的答案，結束碼是幾都算沒回答
export const NOT_SENT = /Your message was not sent|couldn't start the model connection/i;

// 每次叫 hermes 都會印、跟失敗無關的警告：蓋住真正的原因（12-29）
const ALWAYS = /install out of sync|source-update completion failed/;

/** 一次 oneshot 的結果：{ text, ms } 或 { error, ms }。依序判：逾時 → 更新擋掉 → 沒送出 → 結束碼／空白（原因要講得出來） */
export function oneshotOutcome({ profile, code, out = '', err = '', timedOut = false, ms = 0, timeoutMs = 300000 }) {
  // 結尾的 session_id 行不是答案
  const text = out.split('\n').filter((l) => !/^session_id:/.test(l.trim())).join('\n').trim();
  // stderr 常常只有更新警告、真正原因在 stdout（11-26：Gateway draining: update_paused 印在 stdout）→ 兩邊都給
  const all = `${err}\n${out}`.replace(/\x1b\[[0-9;]*m/g, '').trim();
  // 11-26：逾時被砍時 stderr 照樣有每次都印的「source-update completion failed」警告 → 被誤判成「更新擋掉」，逾時要先判
  if (timedOut) return { ms, error: `${profile} 做到時間上限（${Math.round(timeoutMs / 60e3)} 分）還沒做完，被停掉` };
  if (BLOCKED_BY_UPDATE.test(all)) return { ms, error: `${profile} 沒回答：Hermes 更新沒做完，擋掉了 AI 呼叫。${HOW_TO_FIX}` };
  if (NOT_SENT.test(all)) return { ms, error: `${profile} 沒回答：Hermes 連不上模型，問題沒送出去。到容器跑 hermes doctor 看原因` };
  if (/repetition loop/i.test(all)) return { ms, error: `${profile} 一直重複同一段話，被 Hermes 切斷` };
  if (code !== 0 || !text) return { ms, error: `${profile} 沒回答（等了 ${Math.round(ms / 1000)} 秒，結束碼 ${code}）。Hermes 的原始訊息：${all.split('\n').filter((l) => !ALWAYS.test(l)).join('\n').trim().slice(-300) || '（沒有）'}` };
  return { text, ms };
}

// 最近一次流程叫 AI（askAI，看板或 oneshot）的結果：辦公室狀態列讀它（健康檢查 12-31 起改成每次真的問一句，不讀這份）
export const AI_LAST_CALL = () => process.env.QA_AI_LAST_CALL || paths.state('ai_last_call.json');
function recordAiCall(r) {
  try { fs.writeFileSync(AI_LAST_CALL(), JSON.stringify({ ok: !r.error, at: new Date().toISOString(), ms: r.ms, why: r.error || '' })); } catch { /* 記不下來不影響這次呼叫 */ }
}

// 帶圖問（比對文件全 AI 判斷，11-24）：hermes --image 只收一張（11-24 實測帶兩個只認最後一張），
// 改給 vision 工具＋圖檔路徑。圖會嵌進對話、之後每一輪重送 → 要 AI 第一輪就平行看完全部，第二輪直接回答，輪數壓在 3。
export function askAIImages(profile, prompt, images, o = {}) {
  const list = images.map((f, i) => `${i + 1}. ${f}`).join('\n');
  return askAI(profile, `${prompt}\n\n=== 圖檔（依上面標籤順序）===\n${list}\n\n做法：第一步就用 vision 工具「同時」看完上面全部 ${images.length} 張（一次發出全部呼叫，不要一張一張來），看完直接回 JSON，不要再看第二次。`,
    { timeoutMs: 15 * 60e3, ...o, toolsets: 'vision', maxTurns: 3 });
}

// AI 沒開起來（askAI 丟的錯有 aiDown）：所有用 AI 的流程都用這兩個，不要各自判斷、各自寫字（12-18 單一入口）。
//   AI 是主角的流程（比對文件、寫測試、缺陷重測判斷）：不重試，工單算「失敗」，結果寫 aiDownText(e)
//   AI 是配角的（分析失敗原因）：跳過就好，不影響工單
export const isAiDown = (e) => !!e?.aiDown;
export const aiDownText = (e) => `AI 沒開起來，修好後按「重跑」（先按最上面的「檢查」看哪裡壞）。${String(e?.message || '').slice(0, 300)}`;
