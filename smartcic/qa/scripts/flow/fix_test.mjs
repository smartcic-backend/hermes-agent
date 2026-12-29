// 測試自己壞了 → 開「改測試」單，AI 直接改、實跑（12-29 使用者：AI 可以直接改）。流程是 write_test.mjs，護欄是 test_guard.mjs。
//   fixTest({ file, module, why, trace }) → 工單 id；同一支已經有一張還沒完成的改測試單就回那張，不再開
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { ROOT } from '../lib/paths.mjs';

/** 工單背景有這行＝程式自動開的：write_test 套護欄（驗收標準不能動、沒過就還原） */
export const AUTO_FIX = '自動修測試：是';
export const isAutoFix = (j) => String(j?.背景 || '').split('\n').some((l) => l.trim() === AUTO_FIX);

const run = (args) => {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, windowsHide: true, encoding: 'utf8', timeout: 180000, maxBuffer: 1 << 26 });
  const out = (r.stdout || '').trim();
  for (const t of [out, out.split('\n').pop()]) { try { return JSON.parse(t); } catch { /* 前面可能有別的字，試最後一行 */ } }
  throw new Error((r.stderr || r.stdout || '沒有輸出').trim().split('\n').pop().slice(0, 200));
};
const openJobs = () => run(['scripts/jobs/job.mjs', 'list', '--status=all', '--json']);

export function fixTest({ file, module, why, trace }, d = { jobs: openJobs, run }) {
  if (!file) throw new Error('找不到是哪一支測試檔');
  const list = d.jobs();
  const old = (Array.isArray(list) ? list : list.jobs || []).find((j) => !['完成', '退回'].includes(j.狀態) && String(j.背景 || '').includes(`要改的測試：${file}`));
  if (old) return { id: old.id, old: true };
  const need = [AUTO_FIX, `這支測試自己壞了，不是受測系統的問題：${String(why).slice(0, 600)}`, ...(trace ? [`失敗的 trace：${trace}`] : []),
    '只改操作的方式（找元素的寫法、等待、挑前置資料），怎樣算對（expect）一個字都不能動；只能改這一支檔。修不好就照實說，不要硬改到過。'].join('\n');
  const r = d.run(['scripts/flow/open_job.mjs', '--type=write', `--module=${module}`, `--edit=${file}`, `--need=${need}`]);
  if (!r.ok) throw new Error(r.error || '開改測試單失敗');
  return { id: r.id };
}
