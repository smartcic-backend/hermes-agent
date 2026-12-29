// 寫測試選 Claude 時（12-29 使用者：每個用 AI 的地方都要能選所有模型）。Hermes 的模型照舊在專案裡做（write_test.mjs）。
// Claude 看到的都會送到 Anthropic，所以不進真的專案資料夾（放密碼的 .env、登入狀態在那裡）：
//   在複本裡寫（fix_ai.mjs makeRoom，沒有密碼），只能改 tests/specs、pom/lib；上 .89 用程式先登入好的瀏覽器
//   它不能跑指令：缺陷內容、回答過的問題由程式先查好給它；測試由流程跑，沒過就帶著失敗資料再叫一次
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { howTo } from '../explore/ai_look.mjs';
import { openTicketBrowser } from '../explore/ticket_browser.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { ROOT } from '../lib/paths.mjs';
import { askerOf } from './ai_models.mjs';
import { claudePath, GUIDE, putEvidence } from './fix_ai.mjs';

const CAN_WRITE = ['tests/specs', 'pom/lib'];
const filesIn = (dir) => Object.fromEntries(CAN_WRITE.flatMap((r) => fs.readdirSync(path.join(dir, r), { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f).split(path.sep).join('/'), fs.readFileSync(f, 'utf8')]; })));

/** 要經過的頁 → [{ name, url }]：工單「頁面」欄或標題、背景裡提到的頁名，沒提到就這個模組全部 */
export function pagesFor({ job, module }, all = metaPages()) {
  const mine = all.filter((p) => !module || p.module === module);
  const said = `${job.頁面 || ''} ${job.工單 || ''} ${job.背景 || ''}`;
  const hit = mine.filter((p) => said.includes(p.name));
  return { start: hit[0] || mine[0], list: mine };
}
const cli = (...a) => { const r = spawnSync(process.execPath, a, { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120e3, maxBuffer: 1 << 26 }); return r.status ? `（查不到：${(r.stderr || r.stdout || '').trim().split('\n')[0].slice(0, 200)}）` : r.stdout.trim(); };

export const deps = {
  ask: (p, o, model) => askerOf(model)(p, o),
  openBrowser: openTicketBrowser,
  base: () => process.env.TEST_BASE_URL,
  bug: (id) => cli('scripts/jobs/todo_actions.mjs', 'bug', `--id=${id}`),
  answered: (jobId) => { try { const mine = JSON.parse(cli('scripts/jobs/question_card.mjs', 'list', '--status=已回答', '--json')).filter((c) => JSON.stringify(c).includes(`寫測試:${jobId}`)); return mine.length ? JSON.stringify(mine) : ''; } catch { return ''; } },
};

/** 回 { text, files: { 路徑: 新內容 } }；files 只有 AI 在複本裡新增或改到的 */
export async function writeInRoom({ jobId, job, module, bug, images = [], room, run, prompt, timeoutMs }, d = deps) {
  const before = filesIn(room.dir);
  const pages = pagesFor({ job, module });
  const pics = images.map((f, i) => { const to = `使用者的圖_${i + 1}${path.extname(f)}`; fs.copyFileSync(path.join(ROOT, f), path.join(room.dir, to)); return to; });
  const seen = run?.failed?.length ? putEvidence(room.dir, run) : [];
  const base = String(d.base() || '').replace(/\/$/, '');
  const b = pages.start && base ? await d.openBrowser(base + pages.start.url) : null;
  try {
    const text = [prompt, '', '# 你在哪裡、能做什麼（跟上面不一樣時以這裡為準）',
      `- 工作資料夾 ${room.dir.split(path.sep).join('/')} 是專案的複本，只有這裡讀得到；讀檔、搜尋一律用這裡的路徑。`,
      '- 不能跑 node、npx、ls、測試、機械檢查（會被拒絕）：找檔用 Glob、Grep，寫好就回 JSON，由流程跑；沒過會把失敗資料給你再改。skill 裡叫你跑指令的地方都跳過，要的資料在下面。',
      `- 只能新增或改 ${CAN_WRITE.join('、')} 底下的檔（Write／Edit，用工作資料夾裡的相對路徑）。不要留試驗檔。`,
      GUIDE,
      ...(pics.length ? [`- 使用者附的圖：${pics.join('、')}，先用 Read 看完。`] : []),
      ...(seen.length ? [`- 上次跑測試的失敗資料：${seen.join('、')}。`] : []),
      ...(bug ? ['', '# 缺陷內容', d.bug(bug)] : ['', '# 這張單已回答的問題', d.answered(jobId) || '（沒有）']),
      '', '# 這個模組的頁面', ...pages.list.map((p) => `- ${p.name}：${base}${p.url}`),
      ...(b ? ['', '# 瀏覽器（在 .89 實際點，確認畫面、前端送什麼）', `瀏覽器指令：${b.command}`, `畫面檔資料夾：${b.dir}/`, `現在停在：${pages.start.name}。換頁用 goto <上面的網址>；看前端送了什麼用 network。`, howTo(), '- 上面說不要讀專案裡的檔案，這次不算：複本裡的檔都可以看。自己建的資料自己刪掉。'] : [])].join('\n');
    const allow = [...CAN_WRITE.map((r) => `Edit(/${claudePath(path.join(room.dir, r))}/**)`), ...(b ? [`Bash(${b.command} *)`, 'Bash(sleep *)', `Read(/${claudePath(b.dir)}/**)`] : [])];
    const r = await d.ask(text, { skill: 'write-flow-test', session: room.session, cwd: room.dir, tools: `Read,Grep,Glob,Edit,Write${b ? ',Bash' : ''}`, allow, timeoutMs, maxTurns: 250 }, room.model);
    const now = filesIn(room.dir);
    return { text: r.text, files: Object.fromEntries(Object.entries(now).filter(([f, c]) => before[f] !== c)) };
  } finally { await b?.close(); }
}
