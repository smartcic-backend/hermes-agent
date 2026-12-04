// 查後端 API 要收哪些欄位（讀 .89 公開的 OpenAPI 規格檔，不用外網）。swagger 頁面要從外網載畫面，內網打不開時用這支。
// 用法：node scripts/pom-gen/api_fields.mjs <網址關鍵字> [模組，預設 assetsmanager]
//   例：node scripts/pom-gen/api_fields.mjs easy-allocate
//       node scripts/pom-gen/api_fields.mjs mappings ipam
import { loadEnv } from '../lib/env.mjs';
loadEnv();

const [kw, mod = 'assetsmanager'] = process.argv.slice(2);
if (!kw) { console.error('用法：node scripts/pom-gen/api_fields.mjs <網址關鍵字> [模組]'); process.exit(2); }
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const res = await fetch(`${B}/${mod}api/schema/?format=json`);
if (!res.ok) { console.error(`抓不到 ${mod}api/schema/：${res.status}`); process.exit(1); }
const text = await res.text();
let j;
try { j = JSON.parse(text); } catch { j = (await import('js-yaml')).default.load(text); }
const R = (r) => (r && r.$ref ? j.components.schemas[r.$ref.split('/').pop()] : r);
const show = (s, indent) => {
  for (const [n, v0] of Object.entries(s?.properties || {})) {
    const v = R(v0);
    const req = (s.required || []).includes(n) ? '（必填）' : '';
    const ro = v.readOnly ? '（唯讀，送了也不算）' : '';
    console.log(`${indent}${n}  ${v.type || ''}${req}${ro}  ${(v.description || '').split('\n')[0]}`);
    const sub = R(v.items) || (v.properties ? v : null);
    if (sub?.properties && indent.length < 6) show(sub, indent + '    ');
  }
};
const paths = Object.keys(j.paths).filter((p) => p.includes(kw));
if (!paths.length) { console.log(`${mod} 沒有網址含「${kw}」的 API`); process.exit(0); }
for (const p of paths) for (const [m, op] of Object.entries(j.paths[p])) {
  if (!['post', 'put', 'patch'].includes(m)) continue;
  console.log(`\n${m.toUpperCase()} ${p}`);
  if (op.description) console.log('  ' + op.description.split('\n')[0]);
  const body = R(op.requestBody?.content?.['application/json']?.schema);
  if (!body) { console.log('  （沒有 JSON 內容）'); continue; }
  console.log('  後端收的欄位：');
  show(body, '    ');
}
