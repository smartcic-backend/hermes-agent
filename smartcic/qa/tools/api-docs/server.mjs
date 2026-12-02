// 本機看 .89 的 swagger：.89 的 swagger 頁要從外網 CDN 載畫面，內網電腦打不開。
// 這支把 swagger 畫面放本機、規格檔由這裡代抓（瀏覽器只連本機，不會被跨網域擋）。只讀，只聽 127.0.0.1。
// 用法（專案根目錄）：node tools/api-docs/server.mjs   → 開 http://127.0.0.1:5190
//   第一次要先在 tools/api-docs 底下 npm install
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const HERE = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(HERE, '../../.env'), quiet: true });
const B = (process.env.TEST_BASE_URL || 'http://10.11.233.89').replace(/\/$/, '');
const PORT = Number(process.env.API_DOCS_PORT || 5190);
const DIST = path.join(HERE, 'node_modules/swagger-ui-dist');
const MODULES = ['assetsmanager', 'ipam', 'authcore', 'vms', 'fwaudit', 'vpnaudit'];

const page = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>.89 API 文件</title>
<link rel="stylesheet" href="/dist/swagger-ui.css"><style>body{margin:0;background:#fafafa}</style></head><body>
<div id="ui"></div><script src="/dist/swagger-ui-bundle.js"></script><script src="/dist/swagger-ui-standalone-preset.js"></script>
<script>
SwaggerUIBundle({ dom_id: '#ui', urls: ${JSON.stringify(MODULES.map((m) => ({ name: m, url: `/schema/${m}` })))},
  presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset], layout: 'StandaloneLayout',
  filter: true, deepLinking: true, supportedSubmitMethods: [] });
</script></body></html>`;

const TYPES = { '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.map': 'application/json' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(page); }
    if (u.pathname.startsWith('/dist/')) {
      const f = path.join(DIST, path.basename(u.pathname));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      return fs.createReadStream(f).pipe(res);
    }
    const m = u.pathname.match(/^\/schema\/(\w+)$/);
    if (m && MODULES.includes(m[1])) {
      const r = await fetch(`${B}/${m[1]}api/schema/?format=json`);
      res.writeHead(r.status, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(await r.text());
    }
    res.writeHead(404); res.end();
  } catch (e) { res.writeHead(502); res.end(String(e.message)); }
}).listen(PORT, '127.0.0.1', () => console.log(`.89 API 文件：http://127.0.0.1:${PORT}（右上角切模組；只看不送，Try it out 已關閉）`));
