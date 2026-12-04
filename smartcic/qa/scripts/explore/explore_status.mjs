/**
 * 材料包進度（只讀）：材料包跑到一半也能看，每個模組 唯讀／點進去送出 做完幾頁、失敗、還沒做、過期，
 * 試跑結果、誰拿著環境鎖、最後做完的是哪一頁、執行紀錄最後幾行。資料來源：<包>/<模組>/progress.json
 * （explore.mjs 每做完一頁就寫），頁數用常駐清單 state/materials/pages.json。
 *
 * 用法（專案根目錄）：
 *   node scripts/explore/explore_status.mjs [--out=state/materials/2026-10-30] [--watch=30]
 *   --out    看哪一包（預設今天：state/materials/<今天>）
 *   --watch  每 N 秒重新整理一次（Ctrl+C 結束）
 * 執行紀錄：開跑時把輸出存到 <包>/run.log，這裡會印最後幾行（沒有就不印）。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT, paths } from '../lib/paths.mjs';

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

const PKGS = paths.state('materials');
// 預設今天那包（跟 explore.mjs 的預設輸出一樣）
const OUT = path.resolve(getArg('out', path.join(PKGS, new Date().toLocaleDateString('sv-SE'))));
const WATCH = Number(getArg('watch', '0'));

// 「過期」判斷要跟 explore.mjs 一樣算程式版本
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);
const section = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to));
const version = () => ({
  readonly: hash(section(fs.readFileSync('scripts/explore/explore.mjs', 'utf8'), '// ───────── 瀏覽器 ─────────', '// ───────── 主流程 ─────────')),
  deep: hash(fs.readFileSync('scripts/explore/deep_explore.mjs')),
});

function report() {
  const V = version();
  const master = readJson(path.join(PKGS, 'pages.json'))?.modules || {};
  const modName = (m) => master[m]?.pages?.find((x) => x.page === `/${m}/#/`)?.name || m;
  const lines = [`材料包進度　包：${path.relative(ROOT, OUT)}　現在：${new Date().toLocaleString('sv-SE')}`, ''];
  if (!fs.existsSync(OUT)) return [...lines, '這一包還沒開始（資料夾不存在）'].join('\n');

  const mods = fs.readdirSync(OUT).filter((d) => fs.existsSync(path.join(OUT, d, 'progress.json')));
  if (!mods.length) lines.push('還沒有任何模組的進度（可能還在找頁或環境檢查）');
  let last = null;
  for (const m of mods) {
    const prog = readJson(path.join(OUT, m, 'progress.json')) || { pages: {} };
    const pages = (master[m]?.pages || []).filter((x) => !x.unreachable);
    const row = (layer, eligible) => {
      const ps = pages.filter(eligible);
      const n = { done: 0, failed: 0, todo: 0, stale: 0 };
      for (const x of ps) {
        const e = prog.pages[x.page]?.[layer];
        if (!e) n.todo++;
        else if (e.status === 'failed') n.failed++;
        // 跑到一半修了程式，當天這包已做完的頁不算過期（explore.mjs 用開跑當下的版本記，這輪結果照算；11-03）
        else if (e.version !== V[layer] && new Date(e.at).toLocaleDateString('sv-SE') !== path.basename(OUT)) n.stale++;
        else n.done++;
        if (e?.at && (!last || e.at > last.at)) last = { at: e.at, text: `${modName(m)} › ${x.name || x.page}（${layer === 'deep' ? '點進去送出' : '唯讀'}${e.status === 'failed' ? '，失敗' : ''}）` };
      }
      const bar = ps.length ? '█'.repeat(Math.round((n.done / ps.length) * 10)).padEnd(10, '░') : '──────────';
      return `${bar} ${n.done}/${ps.length}${n.failed ? `　失敗 ${n.failed}` : ''}${n.stale ? `　過期 ${n.stale}` : ''}`;
    };
    lines.push(`■ ${modName(m)}（${m}）`);
    if (prog.skipped) { lines.push(`   ⛔ 沒做：${prog.skipped}`, ''); continue; }
    lines.push(`   唯讀　　　 ${row('readonly', () => true)}`);
    // 跟 explore.mjs 的 canDeep 一樣：deep-skip、模組首頁只做唯讀
    lines.push(`   點進去送出 ${row('deep', (x) => (x.status !== 'deep-skip' && !/^\/[^/]+\/#\/$/.test(x.page)) || prog.pages[x.page]?.deep)}`);
    if (prog.pilot) lines.push(`   試跑：${prog.pilot.ok ? '✅ 通過' : `⛔ 沒過（${prog.pilot.problems.join('；')}）`}`);
    if (prog.deepBlocked) lines.push(`   ⛔ 點進去送出沒做：${prog.deepBlocked}`);
    lines.push('');
  }
  if (last) lines.push(`最後做完：${last.text}　${new Date(last.at).toLocaleTimeString('sv-SE')}`);

  const lock = spawnSync(process.execPath, ['scripts/jobs/env_lock.mjs', 'status'], { windowsHide: true, encoding: 'utf8' });
  lines.push(`環境鎖：${(lock.stdout || lock.stderr || '').trim().replace(/\r?\n/g, '\n　　　　')}`);

  const log = path.join(OUT, 'run.log');
  if (fs.existsSync(log)) {
    const tail = fs.readFileSync(log, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim()).slice(-5);
    lines.push('', `執行紀錄最後 5 行（${new Date(fs.statSync(log).mtime).toLocaleTimeString('sv-SE')} 更新）：`, ...tail.map((l) => `   ${l}`));
  }
  if (fs.existsSync(path.join(OUT, '還沒完成.md'))) lines.push('', `跑完的清單：${path.relative(ROOT, path.join(OUT, '還沒完成.md'))}（收尾時才更新）`);
  return lines.join('\n');
}

if (WATCH > 0) {
  const tick = () => { console.clear(); console.log(report()); console.log(`\n每 ${WATCH} 秒更新，Ctrl+C 結束`); };
  tick();
  setInterval(tick, WATCH * 1000);
} else {
  console.log(report());
  setTimeout(() => process.exit(0), 200);
}
