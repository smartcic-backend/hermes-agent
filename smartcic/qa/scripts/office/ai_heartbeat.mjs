// AI 即時進度的自動記錄：Claude Code PostToolUse hook，每次 AI 用工具就記「什麼時候、做了什麼」（契約_AI即時進度.md）。
// 算在目前正在做事的角色上（state/ai_status.json 的 active；沒有就記在總管）。
// 不記指令原文與檔案內容：Bash 只記它的說明，讀寫檔只記檔名。任何錯誤都吞掉，不能擋到 AI 的工具呼叫。
import path from 'node:path';
import { ACTIVITY, STATUS, readJson, writeJson } from './ai_status.mjs';

function describe(tool, input = {}) {
  const base = (p) => (p ? path.basename(String(p)) : '');
  if (tool === 'Bash' || tool === 'PowerShell') return input.description ? `執行：${input.description}` : '執行指令';
  if (['Read', 'Edit', 'Write', 'NotebookEdit'].includes(tool)) return `${{ Read: '讀', Edit: '改', Write: '寫', NotebookEdit: '改' }[tool]} ${base(input.file_path || input.notebook_path)}`;
  if (tool === 'Grep' || tool === 'Glob') return '搜尋檔案';
  if (tool.startsWith('mcp__playwright-test__browser_')) return `瀏覽器：${tool.slice('mcp__playwright-test__browser_'.length)}`;
  if (tool.startsWith('mcp__')) return `工具：${tool.split('__').slice(1).join(' ')}`;
  return tool;
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  try {
    const ev = JSON.parse(raw);
    if (!ev?.tool_name) return;
    const role = readJson(STATUS, {}).active || '總管';
    const act = readJson(ACTIVITY, { roles: {} });
    act.roles ||= {};
    act.roles[role] = { at: new Date().toISOString(), action: describe(ev.tool_name, ev.tool_input).slice(0, 80) };
    writeJson(ACTIVITY, act);
  } catch { /* hook 不能擋 AI */ }
});
