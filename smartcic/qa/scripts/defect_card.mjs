// 缺陷員卡「AI 只判斷、腳本整理輸入、代為輸出」（D37，11-12 使用者）：
//   prepare(h)：開卡前替缺陷員查好——每個失敗的頁面（模組 › 頁面）、Expected／Received、Bug Tracker 查重結果、合法模組／類型，
//               最後附「只回一行 JSON」的格式。缺陷員不用下任何指令。
//   parseAnswer(summary, meta)：解析缺陷員回的那行；格式不對回 { ok:false, why }。
//   applyAnswer(ans, meta)：照答案代它呼叫 bug_tracker create／bug_verify，回一句給工單結果。
// 11-12 自測M1b：缺陷員 180 秒、22 次呼叫——讀原始碼、拿模組代碼當模組名、試錯 4 次才學會 bug_tracker 參數。
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from './trace_digest.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAME_OF = { assetsmanager: '資產管理', ipamFixed: 'IPAM固網管理', ipamMobile: 'IPAM行動網路管理' };
export const ACTIONS = ['建單', '還在', '測試預期不合理', '環境問題'];

const run = (script, args) => spawnSync(process.execPath, [path.join('scripts', script), ...args], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 120000 });
const cleanLine = (l) => l.replace(/（[^（）]*\.spec\.ts:\d+）$/, '').trim();

// 測試名裡的「模組 › 頁面」（測試命名慣例）；沒有就用模組名
export function pageOf(line, moduleName) {
  const m = cleanLine(line).replace(/^【[^】]*】/, '').match(/([^\s›]+)\s*›\s*([^\s›（(：:]+)/);
  return m ? { module: m[1], page: m[2] } : { module: moduleName, page: '' };
}

/** h：交接檔（failed、failedSig、trace、card、body 裡的「模組代碼：」）。opts.options/opts.search 給單元測試換掉 Notion */
export function prepare(h, opts = {}) {
  const scope = (h.body || '').match(/模組代碼[：:]\s*([A-Za-z]+)/)?.[1] || '';
  let options = opts.options;
  if (!options) { const r = run('bug_tracker.mjs', ['options']); try { options = JSON.parse(r.stdout); } catch { options = { 模組: [], 類型: [] }; } }
  const moduleName = NAME_OF[scope] || options.模組.find((m) => scope && m.toLowerCase().includes(scope.toLowerCase())) || '';
  const fails = (h.failed || []).map((line, i) => {
    const pg = pageOf(line, moduleName);
    const mod = options.模組.includes(pg.module) ? pg.module : moduleName;
    const file = line.match(/([^/\\（]+)\.spec\.ts/)?.[1] || '';
    const q = [pg.page, file].filter(Boolean).join('|');
    let found = [];
    if (q) {
      if (opts.search) found = opts.search(q);
      else { const r = run('bug_tracker.mjs', ['search', `--q=${q}`, '--json']); try { found = JSON.parse(r.stdout); } catch { found = null; } }
    }
    // trace 重點（11-25 使用者：AI 判斷要看 trace）：腳本先整理好，AI 不用下指令
    // 撞名的測試：第幾個同名的。h.nths：只交一條時（AI 分析一次一條，11-26）由呼叫端給它在整份清單的位置
    const nth = h.nths?.[i] ?? (h.failed || []).slice(0, i).filter((x) => x === line).length;
    const tr = h.trace ? (opts.digest || digest)(h.trace, line, {}, nth) : '';
    return { line, sig: h.failedSig?.[i] || '', module: mod, page: pg.page, q, found, tr };
  });
  const meta = { scope, moduleName, types: options.類型 || [], trace: h.trace || '', sourceCard: h.card || '', fails: fails.map(({ line, sig, module, page }) => ({ line, sig, module, page })) };
  const text = [
    '',
    '===== 已替你查好（不用再查檔、不用下任何指令）=====',
    ...fails.flatMap((f, i) => [
      `失敗 ${i + 1}：${f.line}`,
      `  頁面：${f.module}${f.page ? ` › ${f.page}` : '（測試名看不出頁面）'}`,
      `  失敗訊息：${f.sig || '（沒抓到）'}`,
      f.found === null ? '  查重：查不到（Notion 讀取失敗）' : !f.q ? '  查重：沒有關鍵字' : f.found.length
        ? `  查重（${f.q}）找到 ${f.found.length} 筆：${f.found.slice(0, 5).map((r) => `\n    -「${r.title}」［${r.status || '無狀態'}］id ${r.id}${r.test ? `；對應測試：${r.test.slice(0, 120)}` : ''}`).join('')}`
        : `  查重（${f.q}）：查無`,
      ...(f.tr ? ['  trace 重點：', ...f.tr.split('\n').map((l) => '    ' + l)] : []),
    ]),
    '判斷時對照 trace 重點：失敗前做了什麼、送出的查詢帶了哪些參數、有沒有 API 回錯，再決定是腳本、環境還是系統的問題。',
    `合法類型：${(options.類型 || []).join('、')}`,
    '',
    '===== 你只要回一行 JSON（kanban_complete 的 summary 整段就是這一行，不要加別的字）=====',
    // 11-26 體檢：以前範例寫死 "類別":"第6類"、"動作":"建單"、"前後端":"後端"，AI 照抄（25 個失敗全是第6類）→ 改成 <> 待填；類別欄沒人用，拿掉
    '{"失敗":<第幾個>,"動作":"<見下一行>","標題":"<模組_頁面_問題，建單才填>","類型":"<從合法類型挑，建單才填>","前後端":"<前端｜後端｜不確定>","說明":"<一句話：預期什麼、實際什麼，依據是 trace 重點哪一行>","缺陷id":"<還在才填>"}',
    '- 每個 <> 都要換成你的判斷，不要照抄範例；四種動作機會一樣，看證據選。',
    `- 動作只能是：${ACTIONS.join('｜')}。「還在」＝查重找到的那筆就是同一個原因，缺陷id 填那筆的 id；「測試預期不合理」「環境問題」不建單。`,
    '- 標題照「模組_頁面_問題」，模組用上面「頁面」那行的中文；類型從合法類型挑；前後端填 前端｜後端｜不確定。',
    '- 有多個失敗就一個失敗一行 JSON（換行分開），"失敗" 填第幾個。建單、回寫 Notion 由腳本代做。',
  ].join('\n');
  return { text, meta };
}

/** 回 { ok:true, answers:[…] } 或 { ok:false, why } */
export function parseAnswer(summary, meta, options = null) {
  const objs = [];
  for (const m of String(summary || '').matchAll(/\{[^{}]*\}/g)) { try { objs.push(JSON.parse(m[0])); } catch { /* 不是 JSON 的大括號 */ } }
  if (!objs.length) return { ok: false, why: '沒有找到 JSON（要回一行 {"失敗":1,"動作":…}）' };
  const n = meta.fails.length;
  const answers = [];
  for (const a of objs) {
    const idx = Number(a.失敗 || (n === 1 ? 1 : 0));
    if (!(idx >= 1 && idx <= n)) return { ok: false, why: `"失敗" 要是 1～${n}` };
    if (!ACTIONS.includes(a.動作)) return { ok: false, why: `"動作" 只能是 ${ACTIONS.join('｜')}（收到「${a.動作}」）` };
    if (a.動作 === '建單') {
      if (!/^[^_]+_[^_]+_.+/.test(a.標題 || '')) return { ok: false, why: `"標題" 要是「模組_頁面_問題」（收到「${a.標題 || ''}」）` };
      const types = String(a.類型 || '').split(/[,、]/).map((s) => s.trim()).filter(Boolean);
      if (!types.length || (options && types.some((t) => !options.類型.includes(t)))) return { ok: false, why: `"類型" 要從合法類型挑（收到「${a.類型 || ''}」）` };
    }
    if (a.動作 === '還在' && !/^[0-9a-f-]{32,36}$/.test(String(a.缺陷id || ''))) return { ok: false, why: '"動作" 是「還在」時 "缺陷id" 要填查重找到的那筆 id' };
    answers.push({ ...a, 失敗: idx });
  }
  return { ok: true, answers };
}

/** 照答案代做；回一句話（給工單結果）。opts.dry：只回會做什麼（單元測試） */
export function applyAnswer(answers, meta, opts = {}) {
  const notes = [];
  for (const a of answers) {
    const f = meta.fails[a.失敗 - 1];
    const label = `失敗 ${a.失敗}`;
    if (a.動作 === '建單') {
      const args = ['create', `--title=${a.標題}`, `--module=${f.module || meta.moduleName}`, `--page=${f.page || '（未知）'}`, `--type=${a.類型}`,
        `--detail=${a.說明 || ''}\n前後端：${a.前後端 || '不確定'}\n失敗訊息：${f.sig}`, `--test=${f.line}`,
        ...(meta.trace ? [`--trace=${meta.trace}`] : []), `--source=卡 ${meta.defectCard || ''}（來自 ${meta.sourceCard}）`];
      if (opts.dry) { notes.push(`${label}：會建單 ${JSON.stringify(args)}`); continue; }
      const r = run('bug_tracker.mjs', args);
      const out = (r.stdout || r.stderr || '').trim();
      notes.push(r.status === 0 ? `${label}：新缺陷，${out.split('\n')[0]}` : r.status === 3 ? `${label}：${out.split('\n')[0]}` : `${label}：建單失敗（${out.split('\n').at(-1)}）`);
    } else if (a.動作 === '還在') {
      // --sig：失敗特徵一起記進已知對照表（11-27：沒帶時 bug_verify 只去 defect_handoff 找，固定流程不寫那裡 → 特徵空、重跑一直算新失敗）
      const args = [`--id=${a.缺陷id}`, '--result=還在', '--if-open', ...(meta.trace ? [`--trace=${meta.trace}`] : []), `--test=${f.line}`, ...(f.sig ? [`--sig=${f.sig}`] : [])];
      if (opts.dry) { notes.push(`${label}：會回寫還在 ${JSON.stringify(args)}`); continue; }
      const r = run('bug_verify.mjs', args);
      notes.push(`${label}：${(r.stdout || r.stderr || '').trim().split('\n')[0]}`);
    } else notes.push(`${label}：${a.動作}，不建單（${a.說明 || ''}）`);
  }
  return notes.join('；');
}
