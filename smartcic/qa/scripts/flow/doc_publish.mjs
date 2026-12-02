// 比對文件的最後一步：問題卡「…文件草稿可以發佈嗎？」答完照答案收尾（11-24 使用者：比對文件要做到發佈）。
// 腳本做、不叫 AI：
//   可以發佈 → _publish_doc.mjs --fetch（備份文件中心現在的版本）→ 發佈（擋〔待確認〕、內容被別人改過就停）→ 讀回一致才算完成
//   不用改   → 工單完成，草稿留著不發
//   要改     → 工單等人決定，進度寫備註（人改好草稿後再答「可以發佈」，或工單按重跑重新比對）
// 發佈資料：state/flows/<工單>_doc/publish.json（doc_compare.mjs 寫草稿時存的）。
// 呼叫：todo_actions.mjs answer 答完自動呼叫（查重鍵 doc-draft-<工單>）；也可手動：
//   node scripts/flow/doc_publish.mjs --job=<工單 id> --choice=可以發佈 [--note=...] [--dry-run]
// 結束碼：0 做完；2 參數／找不到發佈資料；1 發佈失敗（工單已寫原因）。
import { flowPath } from './flow_dir.mjs';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeStatus } from './local_status.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const rel = (f) => path.relative(ROOT, f).replace(/\\/g, '/');

// 草稿內容雜湊（doc_compare 寫草稿時記進 publish.json，發佈前比對；11-27 P11）
export const draftHash = (text) => crypto.createHash('sha256').update(String(text).replace(/\r\n/g, '\n')).digest('hex');

export const defaultDeps = {
  readDraft: (f) => fs.readFileSync(f, 'utf8'),
  // 答「要改」時記下「人會改草稿」：之後答可以發佈不比雜湊（人改過的才是要發的）
  save(jobId, p) { fs.writeFileSync(flowPath(`${jobId}_doc`, 'publish.json'), JSON.stringify(p, null, 1)); },
  read(jobId) {
    const f = flowPath(`${jobId}_doc`, 'publish.json');
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')) : null;
  },
  publish(args) {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', '_publish_doc.mjs'), ...args], { cwd: ROOT, encoding: 'utf8', timeout: 5 * 60e3 });
    return { status: r.status ?? 1, out: `${r.stdout || ''}${r.stderr || ''}` };
  },
  updateJob(id, f) {
    writeStatus(id, f);
    const args = ['update', `--id=${id}`];
    for (const [k, v] of Object.entries(f)) if (v != null) args.push(`--${k}=${v}`);
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'job.mjs'), ...args], { cwd: ROOT, encoding: 'utf8' });
    if (r.status) throw new Error(`工單回寫失敗：${(r.stderr || r.stdout).trim()}`);
  },
};

// 腳本丟錯時抓「Error: …」那行起的幾行（原因在那，不是堆疊）；沒有才取最後幾行
const lastLine = (s) => {
  const L = String(s).trim().split('\n').filter(Boolean);
  const i = L.findIndex((l) => /^\w*Error: /.test(l));
  return (i >= 0 ? L.slice(i, i + 4).filter((l) => !/^\s+at /.test(l)) : L.slice(-3)).join(' / ').replace(/^\w*Error: /, '').slice(0, 400);
};

export function docPublish({ jobId, choice, note = '', dry = false }, d = defaultDeps) {
  const p = d.read(jobId);
  if (!p) return { code: 2, msg: `找不到 ${jobId} 的發佈資料（state/flows/${jobId}_doc/publish.json），這張單不是比對文件寫的草稿` };
  const head = `${p.module} › ${p.name}`;
  if (/^不用改/.test(choice)) {
    d.updateJob(jobId, { status: '完成', result: `人決定文件不用改，草稿不發佈（留著：${rel(p.draft)}）`, progress: '固定流程（比對文件）：人答不用改' });
    return { code: 0, msg: `${head}：不用改，工單完成` };
  }
  if (!/^可以發佈/.test(choice)) {
    try { d.save?.(jobId, { ...p, humanEdit: true }); } catch { /* 記不了：之後發佈會因雜湊不符停下，人再看 */ }
    d.updateJob(jobId, { status: '等人決定', progress: `固定流程（比對文件）：草稿要改——${note || '（沒寫備註）'}；改好 ${rel(p.draft)} 後在問題卡答「可以發佈」` });
    return { code: 0, msg: `${head}：要改，工單等人改草稿` };
  }
  // 發的一定是這張單自己寫的草稿（11-27 P11）：檔名要帶這張單的工單後 6 碼；內容雜湊要跟寫出時一樣（人答過「要改」的除外）
  if (p.draftHash) {
    if (!path.basename(String(p.draft)).includes(`_${String(jobId).slice(-6)}.`)) return fail(`發佈資料指的草稿不是這張單的（${path.basename(String(p.draft))}），沒發`);
    let now = null;
    try { now = draftHash((d.readDraft || defaultDeps.readDraft)(p.draft)); } catch (e) { return fail(`讀不到草稿 ${rel(p.draft)}：${e.message}`); }
    if (now !== p.draftHash && !p.humanEdit) return fail(`草稿內容跟這張單寫出時不一樣（被改過或被別張單蓋掉），沒發；確認 ${rel(p.draft)} 沒問題後先答「要改」再答「可以發佈」，或按重跑重新比對`);
  }
  const base = [`--page=${p.page}`];
  const f = d.publish([...base, '--fetch']);
  if (f.status) return fail(`抓文件中心現在的版本（備份）失敗：${lastLine(f.out)}`);
  const r = d.publish([...base, `--draft=${p.draft}`, `--dir=${p.dir}`, ...(dry ? ['--dry-run'] : [])]);
  if (r.status) return fail(`發佈失敗：${lastLine(r.out)}`);
  if (dry) return { code: 0, msg: `${head}：dry-run 通過（沒上傳）\n${r.out.trim()}` };
  if (!/讀回內容一致：\s*✓/.test(r.out)) return fail(`發佈後讀回跟草稿不一致：${lastLine(r.out)}`);
  const imgs = r.out.match(/新圖片 (\d+)\/(\d+)/);
  const result = `已發佈到文件中心：${p.page}（發佈前已備份 state/doccenter-backup/）；讀回一致${imgs ? `、新圖 ${imgs[1]}/${imgs[2]} 打得開` : ''}\n草稿：${rel(p.draft)}`;
  d.updateJob(jobId, { status: '完成', result, progress: '固定流程（比對文件）：已發佈' });
  return { code: 0, msg: `${head}：${result}` };

  function fail(why) {
    try { d.updateJob(jobId, { status: '等人決定', progress: `固定流程（比對文件）：發佈沒成功——${why}` }); } catch { /* 原因照樣印出 */ }
    return { code: 1, msg: `${head}：${why}` };
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const jobId = arg('job'), choice = arg('choice');
  if (!jobId || !choice) { console.error('用法：node scripts/flow/doc_publish.mjs --job=<工單 id> --choice=可以發佈|不用改|要改 [--note=...] [--dry-run]'); process.exit(2); }
  const r = docPublish({ jobId, choice, note: arg('note') || '', dry: process.argv.includes('--dry-run') });
  console.log(r.msg);
  process.exit(r.code);
}
