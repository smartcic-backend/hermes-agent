// 資產管理 › 業務流程後端 API 覆蓋率：讀測試 trace 實際打到的 API，對照前端程式碼逆推的清單。
// 用法：node scripts/pom-gen/api_coverage.mjs [test-results 資料夾，預設今天的] > 報告.md
// 分母：tests/_agents_trial/_api/資產管理/_endpoints.json（前端會呼叫的 API）
// 分類：測試檔 07_* 算「異常輸入」、08_* 算「權限」，其他算「正常流程」。只要打到就算覆蓋（不管回應幾號）。
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';

const today = new Date().toLocaleDateString('sv-SE');
const root = process.argv[2] ?? `test-results/${today}`;
const inv = JSON.parse(fs.readFileSync('tests/_agents_trial/_api/資產管理/_endpoints.json', 'utf8')).endpoints;

// 前端清單的路徑（含 :id）轉成比對用的正規式
const toRe = (p) => new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:id/g, '[^/]+') + '$');
const rules = inv.map((e) => ({ ...e, re: toRe(e.path), hit: { 正常: new Set(), 異常: new Set(), 權限: new Set() }, statuses: new Set() }));

// 11-26 起預設的 test-results/<日期> 底下多一層「每次執行」的資料夾：兩層都找（run_round 帶的 --output 還是直接一層）
const ls = (p) => { try { return fs.readdirSync(p, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; } };
const dirs = [...ls(root), ...ls(root).flatMap((s) => ls(path.join(root, s)).map((d) => path.join(s, d)))].filter((d) => path.basename(d).includes('_api-資產管理'));
let traces = 0;
for (const d of dirs) {
  const zipPath = path.join(root, d, 'trace.zip');
  if (!fs.existsSync(zipPath)) continue;
  traces++;
  const kind = /資產管理-07/.test(d) ? '異常' : /資產管理-08/.test(d) ? '權限' : '正常';
  const zip = new AdmZip(zipPath);
  for (const ent of zip.getEntries().filter((x) => /trace\.network$/.test(x.entryName))) {
    for (const line of ent.getData().toString('utf8').split('\n')) {
      if (!line) continue;
      let s; try { s = JSON.parse(line).snapshot; } catch { continue; }
      if (!s?.request?.url) continue;
      const u = new URL(s.request.url);
      const m = s.request.method;
      for (const r of rules) if (r.method === m && r.re.test(u.pathname)) { r.hit[kind].add(d.replace(/^_agents_trial-_api-資產管理-/, '').slice(0, 40)); r.statuses.add(s.response?.status); }
    }
  }
}

const mark = (s) => (s.size ? '✅' : '—');
const lines = [`# 資產管理 › 業務流程後端 API 覆蓋率`, ``, `- 來源：${root}（${traces} 份 trace）`, `- 分母：前端程式碼會呼叫的 ${inv.length} 支 API（\`_endpoints.json\`）`, ``];
const pct = (n, d) => `${n}/${d}（${d ? Math.round((n / d) * 100) : 0}%）`;
const writes = rules.filter((r) => r.write);
lines.push(`| 項目 | 覆蓋 |`, `|---|---|`);
lines.push(`| 正常流程（全部 API） | ${pct(rules.filter((r) => r.hit.正常.size).length, rules.length)} |`);
lines.push(`| 異常輸入（寫入類） | ${pct(writes.filter((r) => r.hit.異常.size).length, writes.length)} |`);
lines.push(`| 權限（寫入類） | ${pct(writes.filter((r) => r.hit.權限.size).length, writes.length)} |`);
lines.push(`| 任一種有打到 | ${pct(rules.filter((r) => r.hit.正常.size || r.hit.異常.size || r.hit.權限.size).length, rules.length)} |`, ``);
for (const flow of [...new Set(rules.map((r) => r.flow))]) {
  lines.push(`## ${flow}`, ``, `| API | 正常 | 異常 | 權限 | 回應碼 |`, `|---|---|---|---|---|`);
  for (const r of rules.filter((x) => x.flow === flow)) lines.push(`| \`${r.method} ${r.path.replace('/assetsmanagerapi', '')}\` | ${mark(r.hit.正常)} | ${r.write ? mark(r.hit.異常) : '·'} | ${r.write ? mark(r.hit.權限) : '·'} | ${[...r.statuses].sort().join(', ')} |`);
  lines.push('');
}
const miss = rules.filter((r) => !r.hit.正常.size && !r.hit.異常.size && !r.hit.權限.size);
lines.push(`## 完全沒打到的 ${miss.length} 支`, '', ...miss.map((r) => `- \`${r.method} ${r.path}\``));
console.log(lines.join('\n'));
