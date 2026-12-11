#!/usr/bin/env node
// 把 系統知識/業務流程、業務規則 兩類文件轉成「寫測試」工單（12-11 架構檢討：人寫的文件不給程式讀；
// 還沒寫成測試的規則是一張待辦單，不是一份文件）。開完全部的單，兩類文件就可以刪。
//   三種單（都走 open_job --type=write，寫測試固定流程）：
//   - 流程：業務流程文件裡、測試檔頭（// 流程：…｜代號：X）還沒有這個代號的流程
//   - 問題：業務流程文件裡「- 〔問〕…」那幾行。寫測試的 AI 找不到預期結果來源會停下來問人（write_chat 的「寫到一半要問人」）
//   - 規則：業務規則文件每一節（太長的照段落切）。AI 對照現有測試，只補還沒測到的
//   node scripts/doc/business_doc_tickets.mjs --dry          列出會開哪些單（不開）
//   node scripts/doc/business_doc_tickets.mjs [--limit=5]    開還沒開過的前 N 張（每張馬上開始跑 AI，所以分批開）
//   node scripts/doc/business_doc_tickets.mjs --status       開了幾張、還剩幾張；全部開完會說可以刪文件
// 開過的記在 state/business_doc_tickets.json（key → 工單 id），重跑不會重開。要在接單的機器（.112）跑。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, paths } from '../lib/paths.mjs';
import { headers } from '../flow/flows.mjs';

const NEED_MAX = 1400; // open_job 的 need 上限 1500，留給前言
const MODULE_OF = { IPAM: 'IPAM固網管理' }; // 文件檔名 → 工單模組（IPAM 一份文件涵蓋固網、行網）
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);

function chunks(text, max) {
  const out = [];
  let cur = '';
  for (const para of text.split(/\n(?=\S)/)) {
    if (cur && cur.length + para.length + 1 > max) { out.push(cur); cur = ''; }
    cur = cur ? `${cur}\n${para}` : para;
    while (cur.length > max) { out.push(cur.slice(0, max)); cur = cur.slice(max); }
  }
  if (cur.trim()) out.push(cur);
  return out;
}

function testedCodes(root) {
  const codes = new Set();
  const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x.code) codes.add(x.code); Object.values(x).forEach(walk); } };
  walk(headers(root));
  return codes;
}

/** 全部的單：[{ key, kind, module, need }] */
export function tickets({ root = ROOT } = {}) {
  const out = [];
  // need 第一行是工單標題（open_job 取前 40 字）；拿掉 open_job 不收的控制字元（CR、tab）
  const clean = (s) => s.replace(/\r/g, '').replace(/\t/g, ' ').replace(/[\x00-\x08\x0b-\x1f]/g, '').slice(0, NEED_MAX);
  const push = (kind, module, need) => { need = clean(need); out.push({ key: `${kind}|${module}|${hash(need)}`, kind, module, need }); };
  const kdir = path.join(root, '系統知識');
  const codes = testedCodes(root);
  const flowDir = path.join(kdir, '業務流程');
  for (const f of fs.existsSync(flowDir) ? fs.readdirSync(flowDir).filter((x) => x.endsWith('.md')).sort() : []) {
    const name = f.replace(/\.md$/, '');
    const module = MODULE_OF[name] || name;
    const md = fs.readFileSync(path.join(flowDir, f), 'utf8');
    // 「## 2. 流程」底下的每條流程（### 或 ####，標題開頭是代號）
    const flowPart = md.split(/\n## /).find((s) => /^\d+\.\s*流程/.test(s)) || '';
    for (const sec of flowPart.split(/\n(?=#{3,4} )/).slice(1)) {
      const h = sec.match(/^#{3,4}\s+([A-Z]+\d+[a-z]?(?:[-–][A-Z]?\d+)?)\s+(.+)/);
      if (!h) continue;
      const [, id, title] = h;
      if (!id.split(/[-–]/).some((c) => codes.has(c))) {
        push('流程', module, `${id} ${title.trim()}\n業務流程文件（${name}）還沒寫成測試的流程，照下面寫 API＋畫面版；代號用 ${id}。卡在沒資料的，先想辦法用種子建，建不出來就停下來問人。\n${sec}`);
      }
      for (const q of sec.split('\n').filter((l) => /^\s*-\s*〔問〕/.test(l))) {
        push('問題', module, `〔問〕${id} ${q.replace(/^\s*-\s*〔問〕\s*/, '')}\n等人回答後再寫測試（出處：${name} 業務流程 ${id} ${title.trim()}）。先停下來問人這題，答案寫進測試的 依據('使用者 <日期> 回答：…')。`);
      }
    }
  }
  const ruleDir = path.join(kdir, '業務規則');
  for (const f of fs.existsSync(ruleDir) ? fs.readdirSync(ruleDir).filter((x) => x.endsWith('.md')).sort() : []) {
    const name = f.replace(/\.md$/, '');
    const module = MODULE_OF[name] || name;
    const md = fs.readFileSync(path.join(ruleDir, f), 'utf8');
    for (const sec of md.split(/\n(?=## )/).slice(1)) {
      const head = sec.split('\n')[0].replace(/^##\s*/, '');
      // 不是規則的節：頁面清單（metadata 有）、種子能建什麼（種子程式本身就是）
      if (/^(頁面|種子資料能建什麼)/.test(head)) continue;
      const parts = chunks(sec, NEED_MAX - 200);
      parts.forEach((part, i) => {
        const tag = parts.length > 1 ? `（${i + 1}/${parts.length}）` : '';
        push('規則', module, `業務規則 › ${head}${tag}\n業務規則轉測試：對照現有測試，下面規則還沒測到的才補（測到了就不用寫，回報哪支測了）。〔操作說明〕的依據寫「操作說明 ${name}：…」，〔實測〕的寫「推測：…」；〔問〕的不寫、停下來問人。\n${part}`);
      });
    }
  }
  return out;
}

const STATE = () => paths.state('business_doc_tickets.json');
const loadState = () => { try { return JSON.parse(fs.readFileSync(STATE(), 'utf8')); } catch { return {}; } };

function openOne(t) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'flow', 'open_job.mjs'), '--type=write', `--module=${t.module}`, `--need=${t.need}`],
    { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 180_000 });
  const line = String(r.stdout || '').trim().split('\n').pop();
  let j = {};
  try { j = JSON.parse(line); } catch {}
  if (r.status || !j.ok) throw new Error(`${t.kind} ${t.module}：開單失敗 ${String(j.error || r.stderr || line).slice(0, 300)}`);
  return j.id;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const has = (k) => args.includes(`--${k}`);
  const limit = Number(args.find((a) => a.startsWith('--limit='))?.slice(8) || 5);
  const all = tickets();
  const state = loadState();
  const left = all.filter((t) => !state[t.key]);
  const count = (xs) => Object.entries(xs.reduce((m, t) => ((m[t.kind] = (m[t.kind] || 0) + 1), m), {})).map(([k, v]) => `${k} ${v}`).join('、') || '0';
  if (has('dry')) {
    for (const t of left) console.log(`[${t.kind}] ${t.module}｜${t.need.split('\n')[0].slice(0, 100)}`);
    console.log(`\n還沒開 ${left.length} 張（${count(left)}）；已開 ${all.length - left.length} 張`);
  } else if (has('status')) {
    console.log(`全部 ${all.length} 張（${count(all)}）；已開 ${all.length - left.length}；還剩 ${left.length}`);
    if (!left.length) console.log('全部開完：可以刪 系統知識/業務流程/、系統知識/業務規則/');
  } else {
    let n = 0;
    for (const t of left.slice(0, limit)) {
      const id = openOne(t);
      state[t.key] = { id, kind: t.kind, module: t.module, at: new Date().toISOString() };
      fs.mkdirSync(path.dirname(STATE()), { recursive: true });
      fs.writeFileSync(STATE(), JSON.stringify(state, null, 2));
      console.log(`開了 [${t.kind}] ${t.module} → ${id}`);
      n++;
    }
    console.log(`這次開 ${n} 張；還剩 ${left.length - n} 張${left.length - n ? '（等這批跑完再開下一批）' : '，全部開完：可以刪 系統知識/業務流程/、系統知識/業務規則/'}`);
  }
}
