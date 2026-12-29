#!/usr/bin/env node
// AI 看改到的頁（12-29 使用者：更版後的頁面測試也直接用 AI，不配腳本）：把這一頁的程式改動給 AI，它去操作、截圖，人確認。
//   node scripts/explore/ai_change.mjs --page=/vms/#/weaknessQuery [--scope=<scope.mjs --json 存的檔>] [--out=<資料夾>]
// --scope：更新前後算好的範圍；不給就現在算（.89 還沒更新時，看的是舊版畫面，只能試跑）。
// 產出 <out>/<頁>/結果.json（同 ai_issue.mjs，答案是 正常／有問題／看不出來）。結束碼：0 有結果；1 沒看成；2 參數錯。
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { scope } from '../release/scope.mjs';
import { look } from './ai_look.mjs';

export const ANSWERS = ['正常', '有問題', '看不出來'];
export const keyOf = (page) => page.replace(/\W+/g, '_').replace(/^_|_$/g, '');
const lc = (s) => String(s || '').toLowerCase();
const MAX = 8000; // 給 AI 的程式片段上限（字）

/** 這一頁的題目。files＝GitHub compare 的 files；mine＝這一頁資料夾裡改到的檔，空的＝只改到共用 */
export function briefOf({ name, commits, files, mine }) {
  const own = files.filter((f) => mine.includes(f.filename));
  let left = MAX;
  const code = own.map((f) => { const p = (f.patch || '（沒有文字內容）').slice(0, Math.max(0, left)); left -= p.length; return `## ${f.filename}\n${p}`; });
  return [`# 這次改了什麼（${name}）`, '', '說明：', ...(commits.length ? commits.map((c) => `- ${c.說明}`) : ['- 沒有']), '',
    ...(own.length ? ['這一頁的程式改動：', ...code, ...(left <= 0 ? ['（太長，後面省略）'] : [])]
      : ['這一頁自己沒改，只改到共用程式：', ...files.slice(0, 20).map((f) => `- ${f.filename}`)])].join('\n');
}

async function main() {
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) || '';
  const page = arg('page'), base = (process.env.TEST_BASE_URL || '').replace(/\/+$/, ''), code = page.split('/')[1];
  if (!/^\/\w+\/#\/\w/.test(page) || !base) { console.error('要給 --page=/<模組>/#/<頁>，設定要有 TEST_BASE_URL'); return 2; }
  const s = arg('scope') ? JSON.parse(fs.readFileSync(arg('scope'), 'utf8')) : await scope({ only: [code] });
  const m = s.模組.find((x) => lc(x.代碼) === lc(code));
  if (!m || m.error || !m.起點sha) { console.error(`沒看成：讀不到 ${code} 改了什麼${m?.error ? `（${m.error}）` : ''}`); return 1; }
  const { stdout } = await promisify(execFile)(process.env.GH_BIN || 'gh', ['api', `repos/${m.repo}/compare/${m.起點sha}...${m.終點sha}`], { timeout: 60000, maxBuffer: 64 << 20, windowsHide: true });
  const files = JSON.parse(stdout).files;
  const hit = [...m.頁面, ...m.新頁].find((p) => lc(p.url) === lc(page));
  const name = hit?.name || metaPages().find((p) => lc(p.url) === lc(page))?.name || page;
  const r = await look({ id: name, 標題: `${m.名稱} › ${name}`, page, base, skill: 'check-change', answers: ANSWERS, out: path.resolve(ROOT, arg('out') || paths.reports('change'), keyOf(page)),
    extra: { key: keyOf(page), 共用: !hit }, brief: async () => briefOf({ name, commits: m.commits, files, mine: hit?.檔 || [] }) });
  console.log(`SUMMARY: ${name} ${r.答案}｜${r.看到}`);
  return 0;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  loadEnv();
  main().then((c) => { process.exitCode = c; }, (e) => { console.error(`沒看成：${e.message}`); process.exitCode = 1; });
}
