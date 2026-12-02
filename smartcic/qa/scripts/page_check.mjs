// 一行看 .89 某頁有沒有某段字：打開頁面、讀字、截整頁圖，只印一行結果（＋截圖路徑）。唯讀，不用拿鎖。
// 給 Hermes 員工重測「手動」缺陷用，不要自己一步步操作瀏覽器（11-11：qwen 自己操作 35 分鐘，這支約 1 分鐘）。
//
//   node.exe scripts/page_check.mjs --url=/basicsetting/#/logrecord --text="瀏覽器版本" [--absent="流灠"]
//
// --url：網址路徑（完整網址查 state-map/<模組代碼>.json）；--text：應該出現的字；--absent：不該出現的字（錯字）。
// 結束碼：0＝符合（有 text、沒有 absent）；1＝不符合；2＝參數不對或頁面打不開。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
// Git Bash（員工的終端機也是）會把開頭 / 的參數改成 Windows 路徑（/basicsetting → C:/Program Files/Git/basicsetting），還原回來
const rawUrl = (arg('url') || '').replace(/^[A-Za-z]:[\\/].*?[\\/]Git(?:[\\/]usr)?[\\/]/, '/');
const url = rawUrl && !/^https?:|^\//.test(rawUrl) ? `/${rawUrl}` : rawUrl;
const text = arg('text') || '';
const absent = arg('absent') || '';
if (!url || (!text && !absent)) {
  console.error('用法：node.exe scripts/page_check.mjs --url=<路徑> --text="應該有的字" [--absent="不該有的字"]');
  process.exit(2);
}

const out = path.join('test-results', `page_check_${Date.now()}`);
const json = path.join(out, 'results.json');
spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', [
  'playwright', 'test', 'tests/_agents_trial/_工具/page_check.spec.ts', '--project=agents-trial', '--workers=1',
  '--reporter=json', `--output=${out}`,
], { windowsHide: true,
  cwd: ROOT, shell: process.platform === 'win32', encoding: 'utf8',
  env: { ...process.env, PAGE_URL: url, PAGE_TEXT: text, PAGE_ABSENT: absent, PLAYWRIGHT_JSON_OUTPUT_NAME: json, API_MONITOR_ENABLED: 'false' },
});

let r;
try {
  const rep = JSON.parse(fs.readFileSync(path.join(ROOT, json), 'utf8'));
  const find = (s) => (s.specs || []).flatMap((sp) => sp.tests || []).concat((s.suites || []).flatMap(find));
  const t = (rep.suites || []).flatMap(find).find((x) => (x.results || []).length && x.projectName === 'agents-trial');
  r = t?.results?.at(-1);
  r.ann = Object.fromEntries((t.annotations || []).concat(r.annotations || []).map((a) => [a.type, a.description]));
} catch {
  console.log(`page_check 沒跑起來（${url}），看 ${out}`);
  process.exit(2);
}
const shot = r.ann.screenshot ? path.relative(ROOT, r.ann.screenshot) : '（沒截到）';
if (r.ann['text-found'] === undefined) {
  console.log(`page_check：頁面打不開或沒載入（${url}）：${(r.error?.message || '').split('\n')[0].slice(0, 150)}；截圖 ${shot}`);
  process.exit(2);
}
const okText = r.ann['text-found'] === 'true';
const hasAbsent = r.ann['absent-found'] === 'true';
const ok = okText && !hasAbsent;
console.log(`page_check ${ok ? '符合' : '不符合'}：${url}${text ? `｜「${text}」${okText ? '有' : '沒有'}` : ''}${absent ? `｜「${absent}」${hasAbsent ? '還在' : '沒有了'}` : ''}；截圖 ${shot}`);
process.exit(ok ? 0 : 1);
