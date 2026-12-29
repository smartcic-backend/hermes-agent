// AI 開瀏覽器看一件事、附截圖回一個答案（12-29）。看 issue（ai_issue.mjs）、看改到的頁（ai_change.mjs）共用，差別只有題目和答案選項。
// 答案除了「看不出來」一定要有截圖，沒有就改成「看不出來」：給人確認的是圖，不是 AI 的話。
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { askerOf, modelOf } from '../flow/ai_models.mjs';
import { paths } from '../lib/paths.mjs';
import { deployedAt } from '../release/scope.mjs';
import { openTicketBrowser } from './ticket_browser.mjs';

const AI = { timeoutMs: 12 * 60e3, maxTurns: 90 };

/** AI 的回報 → 結果；沒照格式回 null。has(檔名)＝那張截圖真的存在 */
export function parseAnswer(text, has, answers) {
  const part = (t) => String(text).match(new RegExp(`【${t}】\\s*\\n([\\s\\S]*?)(?=\\n\\s*【|$)`))?.[1].trim() || '';
  const said = part('答案').split('\n')[0].replace(/[\s。.*]/g, '');
  if (!answers.includes(said)) return null;
  const shot = (part('截圖').match(/[\w.-]+\.png/) || [])[0] || '';
  const ok = !!shot && has(shot);
  const list = (t) => part(t).split('\n').map((l) => l.replace(/^\s*[-*•]\s*/, '').trim()).filter((l) => l && !/^沒有[。.]?$/.test(l));
  const 答案 = said !== '看不出來' && !ok ? '看不出來' : said;
  return { 答案, 看到: 答案 === said ? part('看到什麼') : `AI 說「${said}」但沒有截圖，不算數。${part('看到什麼')}`, 截圖: ok ? shot : '', 步驟: list('做了什麼'), 其他: list('其他') };
}

// 瀏覽器怎麼操作只寫在 explore-page 一份
export const howTo = () => fs.readFileSync(paths.root('skills', 'explore-page', 'SKILL.md'), 'utf8').match(/## 瀏覽器\n([\s\S]*?)\n## /)[1].trim();

/** brief(畫面檔資料夾) → 題目文字；extra＝另外記進結果的欄位 */
export async function look({ id, 標題, page, out, base, skill, answers, brief, extra = {} }, { ask = askerOf(modelOf('watch')), openBrowser = openTicketBrowser, log = console.log, version = deployedAt } = {}) {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const 版本 = await version(base, page.split('/')[1]); // 看的是 .89 哪一版：更新後舊結果不能算（辦公室比對）
  const browser = await openBrowser(base + page);
  try {
    const onEvent = (e) => { if (e.type === 'text' && e.text.trim()) log(`${id}：${e.text.replace(/\s+/g, ' ').trim().slice(0, 160)}`); fs.appendFileSync(path.join(out, '步驟.jsonl'), `${JSON.stringify(e)}\n`); };
    const chat = { ...AI, session: randomUUID(), cwd: browser.dir, allow: [`Bash(${browser.command} *)`, 'Bash(sleep *)'], onEvent };
    const text = [`瀏覽器指令：${browser.command}`, `畫面檔資料夾：${browser.dir}/`, `現在停在：${page}`, '', '# 怎麼操作瀏覽器', howTo(), '', await brief(browser.dir)].join('\n');
    const has = (f) => !f.startsWith('original-') && fs.existsSync(path.join(browser.dir, f));
    let r = parseAnswer((await ask(text, { ...chat, skill })).text, has, answers);
    r ??= parseAnswer((await ask(`照原本說的五段格式回報，不要再操作。【答案】只能是這三個其中一個，一字不差：${answers.join('／')}。`, { ...chat, timeoutMs: 3 * 60e3 })).text, has, answers);
    if (!r) throw new Error('AI 沒照格式回報');
    if (browser.blocked.length) Object.assign(r, { 答案: '看不出來', 看到: `測試程式擋下了送出（${[...new Set(browser.blocked)].join('、')}），畫面上的失敗可能是這樣來的，不算數。AI 看到：${r.看到}` });
    const shots = fs.readdirSync(browser.dir).filter((f) => f.endsWith('.png'));
    for (const f of shots) fs.copyFileSync(path.join(browser.dir, f), path.join(out, f));
    const res = { ...extra, 標題, page, 版本, ...r, shots, changed: [...browser.writes], at: new Date().toISOString() };
    fs.writeFileSync(path.join(out, '結果.json'), JSON.stringify(res, null, 1));
    return res;
  } finally { await browser.close(); }
}
