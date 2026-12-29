#!/usr/bin/env node
// AI 看 issue（12-29 使用者：重測不綁腳本，AI 照重現步驟看一次、附截圖，人確認就結束）。
//   node scripts/explore/ai_issue.mjs --issue=742 [--page=/vms/#/weaknessQuery] [--out=<資料夾>]
// 頁面：--page → 內文的網址 → 標題、內文提到的頁名；都對不到就請人指定，不猜。
// 產出 <out>/<號碼>/：結果.json（{ number, 標題, page, 答案, 看到, 截圖, shots, 步驟, 其他, changed }）、步驟.jsonl、截圖。只存本機，不寫 Notion、不動 GitHub。
// 答案「還在」「修好了」一定要有截圖，沒有就改成「看不出來」：給人確認的是圖，不是 AI 的話。
// 結束碼：0 有結果（含看不出來）；1 沒看成（AI、瀏覽器沒開起來、對不到頁）；2 參數錯。
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { look } from './ai_look.mjs';

export const ANSWERS = ['還在', '修好了', '看不出來'];
const lc = (s) => String(s || '').toLowerCase();

/** issue → 可能的頁 [{ url, name }]。有網址就只看網址；沒有才用頁名（長的先，被長頁名包住的短頁名不算） */
export function pagesOfIssue({ title = '', body = '' }, pages) {
  const urls = [...new Set((body.match(/\/[A-Za-z]+\/#\/[A-Za-z0-9_/-]+/g) || []).map(lc))];
  const byUrl = pages.filter((p) => urls.includes(lc(p.url)));
  if (byUrl.length) return byUrl.sort((a, b) => urls.indexOf(lc(a.url)) - urls.indexOf(lc(b.url)));
  let text = `${title}\n${body}`;
  const hit = [];
  for (const p of pages.filter((x) => x.name.length > 2 && !/\/#\/?$/.test(x.url)).sort((a, b) => b.name.length - a.name.length)) {
    if (!text.includes(p.name)) continue;
    hit.push(p); text = text.split(p.name).join('□');
  }
  // 不同模組有同名的頁：標題有寫模組就用那個模組
  const same = hit.filter((p) => title.includes(p.module));
  return same.length ? same : hit;
}

// 原本的截圖（私人 repo 的附件要帶 token）；拿不到就沒有，AI 照文字看
async function originals(body, dir) {
  const urls = [...new Set(body.match(/https:\/\/github\.com\/user-attachments\/assets\/[\w-]+/g) || [])].slice(0, 3);
  const out = [];
  for (const [i, u] of urls.entries()) {
    const r = await fetch(u, { headers: { authorization: `Bearer ${process.env.GH_TOKEN || ''}` }, signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (!r?.ok || !/^image\//.test(r.headers.get('content-type') || '')) continue;
    const f = `${dir}/original-${i + 1}.png`;
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); out.push(f);
  }
  return out;
}

/** 看一張 issue */
export const lookIssue = ({ issue, page, out, base }, deps) => look({ id: `#${issue.number}`, 標題: issue.title, page, out, base, skill: 'check-issue', answers: ANSWERS,
  extra: { number: issue.number },
  brief: async (dir) => { const old = await originals(issue.body, dir); return [old.length && `原本的截圖：${old.join('、')}`, '', `# 這張 issue（#${issue.number}）`, issue.title, issue.body].filter((x) => x !== 0).join('\n'); } }, deps);

async function main() {
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) || '';
  const n = Number(arg('issue')), base = (process.env.TEST_BASE_URL || '').replace(/\/+$/, ''), repo = process.env.GITHUB_ISSUE_REPO;
  if (!n || !base || !repo) { console.error('要給 --issue=<號碼>，設定要有 TEST_BASE_URL、GITHUB_ISSUE_REPO'); return 2; }
  const { stdout } = await promisify(execFile)(process.env.GH_BIN || 'gh', ['issue', 'view', String(n), '--repo', repo, '--json', 'number,title,body'], { timeout: 60000, windowsHide: true });
  const issue = JSON.parse(stdout);
  const page = arg('page') || pagesOfIssue(issue, metaPages())[0]?.url;
  if (!page) { console.error(`#${n} 對不到是哪一頁，請用 --page 指定`); return 1; }
  const r = await lookIssue({ issue, page, base, out: path.resolve(ROOT, arg('out') || paths.reports('issue'), String(n)) });
  console.log(`SUMMARY: #${n} ${r.答案}｜${r.看到}`);
  return 0;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  loadEnv();
  main().then((c) => { process.exitCode = c; }, (e) => { console.error(`沒看成：${e.message}`); process.exitCode = 1; });
}
