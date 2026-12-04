// 引用檢查（12-04，搬 scripts 進子資料夾時加的）：程式、skills、文件、設定裡寫到的專案內檔案路徑，檔案要真的存在。
// 抓這幾種寫法：
//   'scripts/xxx.mjs' 這類專案相對路徑（任何文字檔裡，含 md、json、sh、py）
//   import／require／import() 的相對路徑（'./x.mjs'、'../lib/paths.mjs'）
//   path.join(ROOT, 'scripts', 'x.mjs')、paths.scripts('x.mjs')、paths.config('x.txt')
//
//   node scripts/check_refs.mjs          列出找不到的引用（檔案:行  路徑）
//   node scripts/check_refs.mjs --json   給程式比對用
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/paths.mjs';

const TEXT = /\.(mjs|cjs|js|ts|py|sh|md|json|yaml|yml|txt)$/;
const EXT = '(?:mjs|cjs|js|ts|py|sh|json|txt|md)';
const PROJ = new RegExp(String.raw`(?<![\w./-])((?:scripts|config|hermes|pom|tests|skills)/[^\s'"\`<>*{}()|，。、：；（）\[\]]+?\.${EXT})(?![\w])`, 'g');
const REL = /(?:from\s+|import\(\s*|require\(\s*|new URL\(\s*)['"](\.\.?\/[^'"]+)['"]/g;
const SEG = /['"]scripts['"]\s*,\s*((?:['"][^'"]+['"]\s*,\s*)*['"][^'"]+\.\w+['"])/g;
const HELP = /paths\.(scripts|config)\(\s*((?:['"][^'"]+['"]\s*,?\s*)+)\)/g;

export function files(root = ROOT) {
  return execFileSync('git', ['-c', 'core.quotepath=off', 'ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter((f) => TEXT.test(f) && !f.startsWith('node_modules/') && !f.includes('/dist/') && !f.startsWith('results/') && fs.existsSync(path.join(root, f)));
}

const segs = (s) => [...s.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);

export function scan(root = ROOT) {
  const bad = [];
  for (const f of files(root)) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    const isCode = /\.(mjs|cjs|js|ts)$/.test(f);
    text.split('\n').forEach((line, i) => {
      const refs = [];
      for (const m of line.matchAll(PROJ)) refs.push(m[1]);
      if (isCode) {
        for (const m of line.matchAll(REL)) if (/\.\w+$/.test(m[1])) refs.push(path.relative(root, path.resolve(root, path.dirname(f), m[1])).replace(/\\/g, '/'));
        for (const m of line.matchAll(SEG)) refs.push(['scripts', ...segs(m[1])].join('/'));
        for (const m of line.matchAll(HELP)) refs.push([m[1], ...segs(m[2])].join('/'));
      }
      for (const r of new Set(refs)) {
        if (/[<>$*]|\bx\.mjs$|\ba\.spec|\.\.\./.test(r)) continue; // 範例、樣板、萬用字元
        if (!fs.existsSync(path.join(root, r))) bad.push(`${f}:${i + 1}  ${r}`);
      }
    });
  }
  return bad;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bad = scan();
  if (process.argv.includes('--json')) console.log(JSON.stringify(bad, null, 1));
  else console.log(`${bad.join('\n')}\n\n找不到的引用：${bad.length} 筆`);
}
