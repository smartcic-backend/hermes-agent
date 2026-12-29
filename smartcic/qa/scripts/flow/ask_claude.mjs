// 叫 Claude Code（無畫面 claude -p）做一件要動手的事；AI 探索用（12-24 使用者：本機的 Qwen 會原地打轉，改用 Haiku）。
// 判斷、寫測試那些節點照舊走 Hermes（ask_ai.mjs）。
//
//   const { text } = await askClaude('探索這一頁…', { skill: 'explore-page', session: <uuid>, cwd: 工作資料夾, allow: ['Bash(sh /tmp/x/b *)'], onEvent, timeoutMs });
//   再用同一個 session 叫一次＝接著同一段對話講
//
// 預設只給 Bash、Read（tools 可換）；沒在 allow 裡的指令直接拒絕（不會停下來等人按同意），工作資料夾以外也讀不到。
// 不載入專案的 CLAUDE.md、hook、MCP：探索只照 skill 做。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { hermesHome } from '../lib/hermes_paths.mjs';
import { withSkill } from './ask_ai.mjs';

const MODEL = 'haiku';
const LINUX = process.platform !== 'win32';

/** 容器裡裝在 Hermes 根目錄的 npm-global（不在 PATH）；沒有就用 PATH 上的。CLAUDE_BIN 指到 .mjs＝單元測試的假 claude */
function claudeBin() {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  const own = path.join(hermesHome(), '.npm-global', 'bin', 'claude');
  return LINUX && fs.existsSync(own) ? own : 'claude';
}

// 密碼、金鑰不帶給 AI（它用不到，瀏覽器已經登入好）；留著 ANTHROPIC_API_KEY 還會蓋掉 claude 自己的登入。
// 家目錄：流程可能跑在 profile 的家目錄，登入資料在 Hermes 根目錄（docker exec 登入時的家）
function cleanEnv() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ANTHROPIC|CLAUDE)|PASS|TOKEN|SECRET|KEY/i.test(k)));
  return LINUX ? { ...env, HOME: hermesHome() } : env;
}

const textOf = (content) => (Array.isArray(content) ? content.map((c) => c.text || (c.type === 'image' ? '（圖）' : '')).join('\n') : String(content ?? ''));

/** claude 的一筆 stream-json → [{ type: 'text'｜'tool_use'｜'tool_result', … }]，跟 Hermes 的事件同一個樣子 */
export function eventsOf(e) {
  if (!['assistant', 'user'].includes(e.type) || !Array.isArray(e.message?.content)) return [];
  return e.message.content.flatMap((c) => {
    if (c.type === 'text' && e.type === 'assistant') return [{ type: 'text', text: `${c.text}\n` }];
    if (c.type === 'tool_use') return [{ type: 'tool_use', name: c.name, input: c.input }];
    if (c.type === 'tool_result') return [{ type: 'tool_result', output: textOf(c.content), error: !!c.is_error }];
    return [];
  });
}

/** 沒拿到答案的原因，講得出要做什麼 */
function whyNot({ result, err, code, timedOut, timeoutMs }) {
  const raw = `${result?.result || ''}\n${err}`.trim();
  if (timedOut) return `Claude 做到時間上限（${Math.round(timeoutMs / 60e3)} 分）還沒做完，被停掉`;
  if (code === 'ENOENT') return '找不到 claude 指令（這台沒裝 Claude Code）';
  if (/not logged in|\/login|authenticat|oauth|invalid api key/i.test(raw)) return 'Claude 沒登入或登入過期，請在這台重新登入：claude auth login';
  if (/usage limit|rate limit|hit your .*limit|out of credits/i.test(raw)) return `Claude 用量到上限，等額度恢復再重跑：${raw.split('\n')[0].slice(0, 200)}`;
  if (result?.subtype === 'error_max_turns') return 'Claude 做到步數上限還沒做完，被停掉';
  return `Claude 沒回答（結束碼 ${code}）：${raw.slice(-300) || '沒有訊息'}`;
}

/** 這個帳號在 Claude Code 能選的模型 [{ value, resolvedModel, displayName }]：開對話前的握手就會給，不花用量 */
export function claudeModels({ timeoutMs = 25e3 } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(claudeBin(), ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--setting-sources', '', '--strict-mcp-config'], { env: cleanEnv(), windowsHide: true });
    let err = '';
    const end = (fn, v) => { clearTimeout(timer); p.kill(); fn(v); };
    const timer = setTimeout(() => end(reject, new Error('Claude Code 沒回應')), timeoutMs);
    createInterface({ input: p.stdout }).on('line', (l) => {
      const models = l.startsWith('{') && JSON.parse(l).response?.response?.models;
      if (models) end(resolve, models);
    });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => end(reject, new Error(whyNot({ err, code: e.code }))));
    p.on('close', (code) => end(reject, new Error(whyNot({ err, code }))));
    p.stdin.on('error', () => {});
    p.stdin.write(`${JSON.stringify({ type: 'control_request', request_id: '1', request: { subtype: 'initialize' } })}\n`);
  });
}

const started = new Set(); // 開過的對話：第二次要用 --resume

/** 回 { text, ms }；沒答案就丟錯，錯誤有 aiDown（ask_ai.mjs isAiDown）＝AI 的事，不是受測系統的事 */
export function askClaude(prompt, { skill, session, cwd, tools = 'Bash,Read', allow = [], onEvent = () => {}, timeoutMs = 5 * 60e3, maxTurns = 150, model = MODEL }) {
  const bin = claudeBin(), t0 = Date.now();
  const args = ['-p', '--model', model, '--output-format', 'stream-json', '--verbose', '--max-turns', String(maxTurns),
    ...(started.has(session) ? ['--resume', session] : ['--session-id', session]),
    '--tools', tools, '--permission-mode', 'dontAsk', '--setting-sources', '', '--strict-mcp-config', ...(allow.length ? ['--allowedTools', ...allow] : [])];
  const [cmd, argv] = bin.endsWith('.mjs') ? [process.execPath, [bin, ...args]] : [bin, args];
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { cwd, env: cleanEnv(), windowsHide: true });
    let result = null, err = '', timedOut = false;
    const timer = setTimeout(() => { timedOut = true; p.kill(); }, timeoutMs);
    const end = (code) => {
      clearTimeout(timer);
      if (!timedOut && code === 0 && result && !result.is_error && result.result?.trim()) return resolve({ text: result.result, ms: Date.now() - t0 });
      return reject(Object.assign(new Error(whyNot({ result, err, code, timedOut, timeoutMs })), { aiDown: true }));
    };
    createInterface({ input: p.stdout }).on('line', (l) => {
      if (!l.startsWith('{')) { err += `${l}\n`; return; }
      const e = JSON.parse(l);
      if (e.type === 'system' && e.subtype === 'init') started.add(session);
      if (e.type === 'result') result = e;
      eventsOf(e).forEach(onEvent);
    });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => end(e.code));
    p.on('close', end);
    p.stdin.on('error', () => {}); // claude 沒開起來時管線會先斷，原因由 close 那邊講
    p.stdin.end(withSkill(prompt, skill)); // 從 stdin 給：中文長文字放命令列在 Windows 會壞
  });
}
