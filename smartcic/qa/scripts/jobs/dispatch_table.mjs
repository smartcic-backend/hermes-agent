// 工單先查派工對照表（scripts/jobs/job_types.mjs）：剛好配到一條 → 回傳 dispatch-job 的 --step，總管不用醒（11-12 使用者決定，D35）。
// 11-12 自測M1：總管 97 秒才開第一張卡、7 次呼叫，挑的測試還跟預期不同；跑測試那段早就 0 次 AI。
// 模糊的不硬配：配到兩條以上、關鍵字找不到測試、更版沒有剛好一個網址 → 回 null，照舊叫總管。
//
//   import { matchJob } from './dispatch_table.mjs'
//   node scripts/jobs/dispatch_table.mjs --title="…" [--background="…"] [--page="…"]   （只印配到什麼，不開卡）
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MODULE_CODE } from '../round/module_pages.mjs';
import { ROOT } from '../lib/paths.mjs';
import { RULES } from './job_types.mjs';

const folderOf = (mod) => (/^IPAM/.test(mod) ? 'IPAM' : mod);

// 模組資料夾底下（_api、_flow）檔名含關鍵字的 .spec.ts，相對路徑、正斜線
function findTests(mod, kw, root = ROOT) {
  const out = [];
  for (const kind of ['_api', '_flow']) {
    const dir = path.join(root, 'tests', 'specs', kind, folderOf(mod));
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.spec.ts') && f.includes(kw)) out.push(`tests/specs/${kind}/${folderOf(mod)}/${f}`);
  }
  return out;
}

/** job：{ title, context, page }。回傳 { rule, engine, steps } 或 { rule: null, why }。engine：「固定流程」＝跑 scripts/flow/run_job.mjs（D38）；「Hermes」＝dispatch-job 開卡 */
export function matchJob(job, { rules = RULES, root = ROOT } = {}) {
  const text = [job.title, job.context, job.page].filter(Boolean).join('\n');
  const hits = [];
  for (const r of rules) {
    const m = text.match(new RegExp(r.比對));
    if (!m || (r.排除 && new RegExp(r.排除).test(text))) continue;
    if (r.需要 === '已重置' && !/已重置/.test(text)) continue;
    const v = { 標題: job.title || '' };
    if (r.類型 === '路徑') {
      const paths = [...new Set((text.match(/tests\/[^\s`'"，、。；（）()\]]+/g) || []).map((p) => p.replace(/[.,:;]+$/, '')))].filter((p) => fs.existsSync(path.join(root, p.replace(/:\d+$/, ''))));
      if (!paths.length) continue;
      v.路徑 = paths.join(' ');
    } else if (r.類型 === '關鍵字') {
      v.模組 = m.groups.模組; v.功能 = m.groups.功能;
      const t = findTests(v.模組, v.功能, root);
      if (!t.length) continue; // 找不到測試＝交總管
      v.路徑 = t.join(' ');
    } else if (r.類型 === '更版') {
      // 背景有網址＝那幾頁；沒有＝標題要寫模組（整個模組）。兩個都沒有交總管
      const urls = [...new Set(text.match(/\/[A-Za-z]+\/#\/[A-Za-z0-9_/]+/g) || [])];
      const mod = Object.keys({ ...MODULE_CODE, 系統設定: 1 }).find((n) => String(job.title || '').includes(n));
      if (!urls.length && !mod) continue;
      v.範圍 = urls.length ? urls.join('、') : `整個${mod}`;
    }
    hits.push({ anchored: r.比對.startsWith('^'), rule: r.名稱, engine: r.引擎 || 'Hermes', ai: !!r.用AI, steps: r.派工.map((s) => s.replace(/<(\S+?)>/g, (_, k) => v[k] ?? `<${k}>`)) });
  }
  // 標題開頭就認得的（辦公室開的「寫測試：」「比對文件：」…）優先：背景是人寫的需求、可能提到「跑一輪」「更版」「tests/…」，
  // 不該因此變成等人決定（12-11 業務規則轉測試單）
  const top = hits.filter((h) => h.anchored);
  const pick = (h) => { const { anchored, ...rest } = h; return rest; };
  if (hits.length === 1) return pick(hits[0]);
  if (top.length === 1) return pick(top[0]);
  return { rule: null, why: hits.length ? `配到 ${hits.length} 條（${hits.map((h) => h.rule).join('、')}），等人決定` : '對照表沒有配到，等人決定' };
}

/** 這條規則的流程會不會叫 AI（規則表的「用AI」）。會叫的排在看板等 qa_runner 認領（同時最多 QA_RUNNER_MAX 張）；
 *  不叫的開單就跑（scripts/flow/start.mjs，12-08 使用者）。不認得的規則當成會叫：寧可排隊，也不要繞過上限 */
export function usesAI(rule, { rules = RULES } = {}) {
  const r = rules.find((x) => x.名稱 === rule);
  return !r || !!r.用AI;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  console.log(JSON.stringify(matchJob({ title: arg('title'), context: arg('background'), page: arg('page') }), null, 1));
}
