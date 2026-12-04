/**
 * 把 Markdown 文件轉成一頁自包的 HTML，給沒有 Markdown 工具的人看（主管、PM）。
 *
 * 用法：
 *   node scripts/doc/文件轉HTML.mjs 專案管理/系統亮點.md
 *   node scripts/doc/文件轉HTML.mjs 某文件.md --out=別的地方.html
 *
 * 產出不依賴任何外部 CSS/JS，可以直接寄出去或離線開，也可以在瀏覽器裡直接列印成 PDF。
 *
 * 注意：markdown-it 目前是專案的間接相依（被其他套件帶進來的），不在 package.json 裡。
 * 如果哪天 npm ci 之後這支報找不到套件，把 markdown-it 加進 devDependencies 即可。
 */
import fs from 'node:fs';
import path from 'node:path';
import MarkdownIt from 'markdown-it';

const args = process.argv.slice(2);
const input = args.find((a) => !a.startsWith('--'));
if (!input) {
  console.error('用法：node scripts/doc/文件轉HTML.mjs <檔案.md> [--out=輸出.html]');
  process.exit(1);
}
const IN = path.resolve(input);
const OUT = path.resolve((args.find((a) => a.startsWith('--out=')) || '').split('=')[1] || IN.replace(/\.md$/i, '.html'));

if (!fs.existsSync(IN)) {
  console.error(`找不到 ${IN}`);
  process.exit(1);
}

const md = new MarkdownIt({ html: false, linkify: true, typographer: false });
const body = md.render(fs.readFileSync(IN, 'utf8'));
const title = path.basename(IN, '.md');

const html = `<!doctype html>
<html lang="zh-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
  :root{--ink:#1d2430;--muted:#6b7480;--line:#e3e6ea;--accent:#2c6fbb;--bg:#f4f5f7;--card:#fff}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);line-height:1.75;
    font-family:system-ui,"Microsoft JhengHei","PingFang TC",sans-serif}
  .page{max-width:860px;margin:0 auto;background:var(--card);padding:48px 56px 72px;
    min-height:100vh;box-shadow:0 0 24px rgba(0,0,0,.05)}
  h1{font-size:26px;margin:0 0 24px;padding-bottom:14px;border-bottom:3px solid var(--ink)}
  h2{font-size:19px;margin:36px 0 12px;padding-bottom:6px;border-bottom:2px solid var(--line)}
  h3{font-size:16px;margin:24px 0 8px;color:#333}
  p{margin:10px 0}
  ul,ol{padding-left:22px;margin:10px 0}
  li{margin:4px 0}
  table{width:100%;border-collapse:collapse;margin:14px 0;font-size:14.5px}
  th,td{text-align:left;padding:9px 12px;border:1px solid var(--line);vertical-align:top}
  th{background:#eef1f4;font-weight:600;font-size:13px;color:#49515c}
  tr:nth-child(even) td{background:#fafbfc}
  code{background:#f0f2f5;padding:1px 5px;border-radius:3px;font-size:13px;
    font-family:ui-monospace,"Cascadia Mono",monospace}
  pre{background:#232a33;color:#e6edf3;padding:14px 16px;border-radius:6px;overflow-x:auto;font-size:13px}
  pre code{background:none;color:inherit;padding:0}
  blockquote{margin:14px 0;padding:10px 16px;border-left:4px solid var(--line);
    background:#fafbfc;color:#555;font-size:14.5px}
  hr{border:none;border-top:1px solid var(--line);margin:32px 0}
  a{color:var(--accent)}
  strong{color:#000}
  @media print{body{background:#fff}.page{box-shadow:none;padding:0;max-width:none}}
  @media (max-width:700px){.page{padding:24px 16px}}
</style></head>
<body><div class="page">
${body}
</div></body></html>`;

fs.writeFileSync(OUT, html, 'utf8');
console.log(`已轉出：${path.relative(process.cwd(), OUT)}`); // layout-ok: 輸入輸出都是使用者給的路徑，印相對他目前的資料夾
