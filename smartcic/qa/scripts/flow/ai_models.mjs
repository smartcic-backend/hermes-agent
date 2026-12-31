// 每個用到 AI 的地方可以選哪個模型（12-29 使用者：要能直接在辦公室比不同模型的效果）。代號、名稱、怎麼叫都只在這裡。
//
//   node scripts/flow/ai_models.mjs      印 { models: [{ id, name, group }], default, notes }（辦公室選單）
//   node scripts/flow/ai_models.mjs --uses [--use=<哪件事> --model=<代號，空的＝改回預設>]   每件 AI 工作現在用哪個模型／改
//   claude:<模型>                        Claude Code（claude -p，ask_claude.mjs）：畫面內容會送到 Anthropic
//   hermes:<供應商>/<模型>               Hermes qa profile（ask_ai.mjs askOnce）
// 清單都是現問的，不寫死：Claude 問 Claude Code 這個帳號能用哪些，Hermes 問它自己的模型選單（hermes_models.py）。
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { hermesHome } from '../lib/hermes_paths.mjs';
import { paths } from '../lib/paths.mjs';
import { hermesPython } from '../runner/kanban.mjs';
import { askAI, askAIImages, askOnce, QA_PROFILE, waitHermesReady, withSkill } from './ask_ai.mjs';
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
async function askHermes({ provider, model }, prompt, { skill, session, cwd, timeoutMs, maxTurns, onEvent }) {
  try {
    await waitHermesReady();
    // session 沒給＝不接續（以前變成固定的 explore-undefined，會接到別人的對話）
    for (let left = 2; ; left--) {
      try { return await askOnce(QA_PROFILE, withSkill(prompt, skill), { ...HERMES, provider, model, timeoutMs, maxTurns, onEvent, session: session ? `explore-${session}` : '', cwd }); } catch (e) {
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

// 每件 AI 工作用哪個模型（探索除外：開單時選）。預設空的＝Hermes qa profile 設定的那個。
// 每件都能選所有模型。兩邊能給的工具不一樣，做法各自處理：看失敗、修測試在 fix_ai.mjs，寫測試在 write_ai.mjs。
export const USES = {
  look: { name: '看失敗、給建議', default: DEFAULT },
  fix: { name: '自動修測試', default: DEFAULT },
  watch: { name: '更版後看 issue、看改到的頁', default: DEFAULT },
  write: { name: '寫測試', default: '' },
  chat: { name: '寫測試前的對話', default: '' },
  doc: { name: '比對文件', default: '' },
  retest: { name: '判斷 issue 重測結果', default: '' },
};
const usesFile = () => process.env.QA_AI_USES || paths.state('ai_uses.json');
const readUses = () => (fs.existsSync(usesFile()) ? JSON.parse(fs.readFileSync(usesFile(), 'utf8')) : {});
export const isClaude = (id) => id.startsWith('claude:');
export const modelOf = (use) => readUses()[use] || USES[use].default;
export const listUses = () => Object.entries(USES).map(([key, u]) => ({ key, ...u, model: modelOf(key) }));
export function setUse(use, id) {
  const u = USES[use];
  if (!u) throw new Error(`沒有這件 AI 工作：${use}`);
  if (id && !MODEL_RE.test(id)) throw new Error(`不認得的模型：${id}`);
  const all = readUses();
  if (id && id !== u.default) all[use] = id; else delete all[use];
  fs.mkdirSync(path.dirname(usesFile()), { recursive: true });
  fs.writeFileSync(usesFile(), JSON.stringify(all, null, 1));
}

/** 資料都整理好、只要 AI 判斷的那種（寫測試的工具由 o 帶）：照這件工作選的模型問，回 { text, ms } */
export async function askFor(use, prompt, { images = [], ...o } = {}, { claude = askClaude, hermes = askAI, hermesImages = askAIImages } = {}) {
  const id = modelOf(use), { provider, model } = id ? parse(id) : {};
  if (!id || provider) {
    const opts = { ...o, ...(provider ? { provider, model } : {}) };
    return images.length ? hermesImages(QA_PROFILE, prompt, images, opts) : hermes(QA_PROFILE, prompt, opts);
  }
  // Claude：關在空的暫存資料夾，只看得到這次的圖；沒圖就不給工具
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-ask-'));
  try {
    const list = images.map((f, i) => { const n = `${i + 1}${path.extname(f)}`; fs.copyFileSync(f, path.join(cwd, n)); return `${i + 1}. ${n}`; });
    const text = list.length ? `${prompt}\n\n=== 圖檔（依上面標籤順序，在工作資料夾）===\n${list.join('\n')}\n\n先用 Read 看完全部 ${list.length} 張，再照格式回答。` : prompt;
    return await claude(text, { skill: o.skill, session: randomUUID(), cwd, model, tools: list.length ? 'Read' : '', maxTurns: list.length + 5, timeoutMs: o.timeoutMs ?? (list.length ? 15 : 5) * 60e3 });
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  if (!process.argv.includes('--uses')) console.log(JSON.stringify(await listModels()));
  else {
    try { if (arg('use')) setUse(arg('use'), arg('model') || ''); console.log(JSON.stringify({ ok: true, uses: listUses() })); } catch (e) { console.log(JSON.stringify({ ok: false, error: e.message })); }
  }
}
