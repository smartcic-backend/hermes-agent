// AI 探索可以選哪個模型（12-29 使用者：要能直接在辦公室比不同模型的效果）。代號、名稱、怎麼叫都只在這裡。
//
//   node scripts/flow/ai_models.mjs      印 { models: [{ id, name, group }], default, notes }（辦公室選單）
//   claude:<模型>                        Claude Code（claude -p，ask_claude.mjs）：畫面內容會送到 Anthropic
//   hermes:<供應商>/<模型>               Hermes qa profile（ask_ai.mjs askOnce）
// 清單都是現問的，不寫死：Claude 問 Claude Code 這個帳號能用哪些，Hermes 問它自己的模型選單（hermes_models.py）。
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { hermesHome } from '../lib/hermes_paths.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { hermesPython } from '../runner/kanban.mjs';
import { askOnce, QA_PROFILE, waitHermesReady, withSkill } from './ask_ai.mjs';
import { askClaude, claudeModels } from './ask_claude.mjs';

export const DEFAULT = 'claude:haiku'; // 不帶版本＝Claude Code 目前最新的 Haiku
export const MODEL_RE = /^(claude:\w[\w.[\]-]*|hermes:\w[\w.:-]*\/\w[\w.:@/+-]*)$/;

const parse = (id) => { const [, kind, rest] = String(id).match(/^(\w+):(.+)$/) || []; return kind === 'claude' ? { model: rest } : { provider: rest?.split('/')[0], model: rest?.split('/').slice(1).join('/') }; };
/** 給人看的名字：claude-opus-5-5 → Claude Opus 5.5；hermes:…/Qwen4-35B → Qwen4-35B（Hermes） */
export const nameOf = (id) => {
  const { provider, model } = parse(id);
  if (provider) return `${model.split('/').pop()}（Hermes）`;
  const [, family, ver = '', big = ''] = model.match(/^(?:claude-)?([a-z]+)((?:-\d{1,2})*)(?:-\d{8})?(\[1m\])?$/) || [];
  return family ? `Claude ${family[0].toUpperCase()}${family.slice(1)}${ver && ` ${ver.slice(1).replace(/-/g, '.')}`}${big && ' 1M'}` : model;
};

async function hermesModels() {
  const o = { encoding: 'utf8', windowsHide: true, timeout: 60e3, cwd: hermesHome(), env: { ...process.env, HERMES_HOME: path.join(hermesHome(), 'profiles', QA_PROFILE) } };
  try { return JSON.parse((await promisify(execFile)(hermesPython(), ['-X', 'utf8', paths.scripts('flow', 'hermes_models.py')], o)).stdout.trim().split('\n').pop()); } catch (e) { throw new Error((e.stderr || e.message).trim().split('\n').pop().slice(0, 160)); }
}
export async function listModels({ claude = claudeModels, hermes = hermesModels } = {}) {
  const models = [{ id: DEFAULT, name: nameOf(DEFAULT), group: 'Claude Code' }], notes = [];
  const [fromClaude, fromHermes] = [claude, hermes].map(async (f) => f()); // 兩邊同時問
  fromHermes.catch(() => {}); // 錯誤在下面講
  try {
    for (const m of await fromClaude) {
      if (m.value === 'default') continue; // 就是下面其中一個
      if (`claude:${m.value}` === DEFAULT) { models[0].name = nameOf(`claude:${m.resolvedModel}`); continue; }
      const id = `claude:${m.resolvedModel || m.value}`; // 記到版本：以後看結果才知道是哪一版
      if (!models.some((x) => x.id === id)) models.push({ id, name: nameOf(id), group: 'Claude Code' });
    }
  } catch (e) { notes.push(`讀不到 Claude 的模型清單，只列預設：${e.message}`); }
  try {
    // Anthropic 的不從 Hermes 列：上面 Claude Code 已經有同樣的模型
    for (const p of await fromHermes) if (p.slug !== 'anthropic') for (const m of p.models) if (!/embed/i.test(m)) models.push({ id: `hermes:${p.slug}/${m}`, name: nameOf(`hermes:${p.slug}/${m}`), group: `Hermes：${p.slug}` });
  } catch (e) { notes.push(`讀不到 Hermes 的模型清單：${e.message}`); }
  const bad = models.filter((m) => !MODEL_RE.test(m.id));
  if (bad.length) notes.push(`名稱有空白或特殊符號，不能選：${bad.map((m) => m.name).join('、')}`);
  return { models: models.filter((m) => !bad.includes(m)), default: DEFAULT, notes };
}

// Hermes 的探索設定（12-24 實測 Qwen）：low 跑得完、medium 想到繞圈；要給終端機才能操作瀏覽器
const HERMES = { reasoning: 'low', toolsets: 'terminal,file,vision' };
async function askHermes({ provider, model }, prompt, { skill, session, timeoutMs, maxTurns, onEvent }) {
  try {
    await waitHermesReady();
    for (let left = 2; ; left--) {
      try { return await askOnce(QA_PROFILE, withSkill(prompt, skill), { ...HERMES, provider, model, timeoutMs, maxTurns, onEvent, session: `explore-${session}`, cwd: ROOT }); } catch (e) {
        if (!left || !/Gateway connection failed/.test(e.message)) throw e; // 這句＝話還沒送到 AI，再送不會重做
        await new Promise((ok) => setTimeout(ok, 45e3));
      }
    }
  } catch (e) { e.aiDown = true; throw e; }
}

/** 代號 → 跟 askClaude 同一個用法的 ask(prompt, opts) */
export function askerOf(id = DEFAULT) {
  if (!MODEL_RE.test(id)) throw new Error(`不認得的模型：${id}`);
  const m = parse(id);
  return m.provider ? (prompt, o) => askHermes(m, prompt, o) : (prompt, o) => askClaude(prompt, { ...o, model: m.model });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(JSON.stringify(await listModels()));
