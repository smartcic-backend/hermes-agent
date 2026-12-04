/**
 * 系統知識索引產生器
 *
 * 目的：讓 AI（或新同事）接手某一頁時，從一個入口就找得到這頁的所有資料，不用靠人口頭交代。
 * 索引本身不寫業務知識，只負責「指路」：
 *   - 機械性事實（網址、哪支錄製腳本碰過、探索結果、Page Object）→ 由這支程式從現有資料產生，
 *     隨時可重產，不會過時。輸出：系統知識/索引.md（每次覆寫）
 *   - 什麼才是正確結果 → .89 文件中心操作說明、已回答的問題（scripts/jobs/question_card.mjs）；都沒有的不要推測，開問題問人。
 *     （12-03 起不再建 系統知識/業務規則/<模組>.md 範本）
 *
 * 資料來源（都是現有的）：
 *   - state/aria-snapshots/*.yaml：左側選單的「名稱 → 網址」
 *   - state/doc-center-live/<日期>/：.89 文件中心抓下來的操作說明（依頁名比對檔名；最新那天，或 DOC_DIR 指定；
 *     沒有就先跑 node scripts/doc/fetch_doc_center.mjs。12-03 起不再用 9 月的本機副本）
 *   - state/filter-discovery/*.jsonl：哪些人工錄製腳本實際在這頁操作過（排除 tests/specs/ 的 AI 測試）
 *   - state/deep-explore/*.json：自動探索的結果
 *   - pom/pages/、pom/models/、pom/review/：Page Object 與審核單
 *
 * 用法（專案根目錄）：node scripts/doc/build_knowledge_index.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, paths } from '../lib/paths.mjs';

const OUT_DIR = path.join(ROOT, '系統知識');
const LIVE = paths.state('doc-center-live');
const DOC_DIR = process.env.DOC_DIR ? path.resolve(process.env.DOC_DIR)
  : path.join(LIVE, (fs.existsSync(LIVE) ? fs.readdirSync(LIVE) : []).filter((d) => fs.existsSync(path.join(LIVE, d, '_清單.json'))).sort().at(-1) || '（沒有）');
if (!fs.existsSync(DOC_DIR)) { console.error(`找不到 .89 文件中心的操作說明（${path.relative(ROOT, DOC_DIR)}）：先跑 node scripts/doc/fetch_doc_center.mjs`); process.exit(1); }

// 跟 test-runner/frontend/src/views/CoverageMapView.vue 的 MODULE_NAME_MAP 同一份對照
const MODULE_NAME = {
  assetsmanager: '資產管理',
  vms: '弱點管理',
  vpnaudit: 'RAS連線查閱',
  fwaudit: 'FW規則檢視',
  gcb: '資產組態與風險',
  tgipwebui: 'TGIPWEB管理者',
  dataplatform: 'IPAM固網管理',
  basicsetting: '系統設定',
  markdown: '文件中心',
  root: '系統門戶',
};

const rel = (p) => path.relative(OUT_DIR, p).split(path.sep).join('/');
const link = (label, p) => `[${label}](${encodeURI(rel(p))})`;

// ───────── 1. 選單：名稱 → 網址 ─────────
function loadMenu() {
  const dir = paths.state('aria-snapshots');
  const menu = {}; // module → { '#/route': '名稱' }
  if (!fs.existsSync(dir)) return menu;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
    const mod = f.split('__')[0];
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/- link "\s*([^"]+?)\s*"/);
      if (!m) continue;
      for (let j = i + 1; j < Math.min(lines.length, i + 3); j++) {
        const u = lines[j].match(/\/url: "?(#[^"\s]+)"?/);
        if (u) {
          // 選單名稱前面有圖示字元（私用區），去掉
          const name = m[1].replace(/^[^一-鿿A-Za-z0-9(]+/, '').trim();
          if (name) (menu[mod] ||= {})[u[1]] = name;
          break;
        }
      }
    }
  }
  return menu;
}

// ───────── 2. 操作說明：依頁名找檔案 ─────────
function loadDocs() {
  const docs = {}; // 模組中文名 → [{ name, file }]
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) {
        const mod = path.relative(DOC_DIR, p).split(path.sep)[0];
        (docs[mod] ||= []).push({ name: e.name.replace(/\.md$/, ''), file: p });
      }
    }
  };
  if (fs.existsSync(DOC_DIR)) walk(DOC_DIR);
  return docs;
}
const norm = (s) => s.replace(/[\s()（）]/g, '').toLowerCase();

// ───────── 3. 哪些人工錄製腳本實際在這頁操作過 ─────────
function loadRecordedUse() {
  const dir = paths.state('filter-discovery');
  const use = {}; // '/module/#/route' → Set(spec)
  if (!fs.existsSync(dir)) return use;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const ev = JSON.parse(line);
        if (ev.type === 'navigate' || /^tests\/(?:_agents_trial|specs)\//.test(ev.spec || '')) continue;
        // 只算「在這頁真的操作過」：填欄位、打開篩選框，或點頁面內容裡的按鈕觸發的 API。
        // 點左側選單、登入按鈕造成的 API（例如登入後首頁自動載入）只是「經過」，不算——
        // 否則登入後的首頁會被算成每支腳本都操作過（2026-10-02 實際算錯過）。
        if (ev.type === 'api') {
          const t = ev.trigger || {};
          const chrome = /el-menu|el-sub-menu|menubar|aside/.test((t.parents || []).join(' ') + ' ' + (t.classes || ''));
          if (!t.tag || chrome || /Welcome|Login/i.test(t.text || '')) continue;
        }
        const u = new URL(ev.url);
        const key = `${u.pathname.replace(/\/$/, '')}${u.hash.split('?')[0]}`;
        (use[key] ||= new Set()).add(ev.spec);
      } catch {}
    }
  }
  return use;
}

// ───────── 4. 組索引 ─────────
const menu = loadMenu();
const docs = loadDocs();
const recordedUse = loadRecordedUse();
const today = new Date().toISOString().slice(0, 10);

const out = [];
out.push('# 系統知識索引', '');
out.push(`> 由 \`scripts/doc/build_knowledge_index.mjs\` 產生（${today}）。**不要手改這個檔**，資料變了就重跑那支程式。`);
out.push('');
out.push('## 給 AI 的使用方式', '');
out.push('接手某一頁的任務時，依序讀這幾樣（索引表裡有連結）：', '');
out.push('1. **操作說明**：這頁是做什麼的、有哪些操作、流程順序（文件中心，人寫的）');
out.push('2. **已回答的問題**：什麼才是正確結果（`node scripts/jobs/question_card.mjs list --status=已回答`）');
out.push('3. **Page Object／頁面模型／審核單**：按鈕怎麼定位、欄位對應哪個 API 參數、要等哪支請求（程式產生、已實測）');
out.push('4. **錄製腳本、探索結果**：人實際怎麼操作過、自動探索看到哪些彈窗', '');
out.push('注意：「人工錄製腳本」欄只列**記錄器（2026-10-01 起預設開啟）實際看到在這頁操作過**的腳本。顯示「—」不代表沒有腳本，可能只是還沒在開著記錄器的情況下跑過。', '');
out.push('規則：', '');
out.push('- 操作說明和已回答的問題都沒有的，**不要自己推測**當成正確答案；開問題問人');
out.push('- 定位器、API 參數這類事實，以 Page Object／頁面模型為準；沒有的話用 `scripts/pom-gen/gen_pom.mjs` 產生，不要憑畫面自己發明');
out.push('- 測試慣例見專案根目錄 `CLAUDE.md`、`.claude/agents/playwright-test-*.md` 的 Project rules', '');

const summary = [];
for (const [code, routes] of Object.entries(menu).sort()) {
  const modName = MODULE_NAME[code] || code;
  const modDocs = docs[modName] || [];
  const rows = [];
  const usedDocs = new Set();
  let cDoc = 0, cRec = 0, cExp = 0, cPom = 0;
  for (const [hash, name] of Object.entries(routes).sort((a, b) => a[1].localeCompare(b[1], 'zh-Hant'))) {
    const route = `/${code}/${hash}`;
    const routeKey = `/${code}${hash}`;
    const doc = modDocs.find((d) => norm(d.name) === norm(name));
    if (doc) { usedDocs.add(doc.file); cDoc++; }
    const specs = [...(recordedUse[routeKey] || [])].sort();
    if (specs.length) cRec++;
    const safe = route.replace(/^\//, '').replace(/[^a-zA-Z0-9_一-鿿-]/g, '_');
    const expFile = paths.state('deep-explore', `${safe}.json`);
    let exp = '—';
    if (fs.existsSync(expFile)) {
      try {
        const j = JSON.parse(fs.readFileSync(expFile, 'utf8'));
        const containers = j.screens.filter((s) => /「/.test(s.result || '')).length;
        exp = `彈窗 ${containers}、點擊 ${j.actions}${j.findings.length ? `、⚠️ 線索 ${j.findings.length}` : ''}`;
        cExp++;
      } catch {}
    }
    const pomFile = path.join(ROOT, 'pom', 'pages', `${name}頁.ts`);
    const reviewFile = path.join(ROOT, 'pom', 'review', `${name}.md`);
    let pom = '—';
    if (fs.existsSync(pomFile)) {
      pom = `${link('Page Object', pomFile)}${fs.existsSync(reviewFile) ? '、' + link('審核單', reviewFile) : ''}`;
      cPom++;
    }
    rows.push(
      `| ${name} | \`${hash}\` | ${doc ? link('說明', doc.file) : '—'} | ${specs.length ? specs.map((s) => link(path.basename(s).replace(/\.spec\.ts$/, ''), path.join(ROOT, s))).join('<br>') : '—'} | ${exp} | ${pom} |`,
    );
  }
  summary.push(`| ${modName} | ${Object.keys(routes).length} | ${cDoc} | ${cRec} | ${cExp} | ${cPom} |`);
  out.push(`## ${modName}（\`${code}\`）`, '');
  out.push('| 頁面 | 網址 | 操作說明 | 人工錄製腳本（記錄器看到在這頁操作過） | 自動探索 | Page Object |');
  out.push('|---|---|---|---|---|---|');
  out.push(...rows, '');
  const orphan = modDocs.filter((d) => !usedDocs.has(d.file));
  if (orphan.length) {
    out.push(`<details><summary>有操作說明、但選單裡沒對到網址的 ${orphan.length} 份</summary>`, '');
    out.push(...orphan.map((d) => `- ${link(d.name, d.file)}`), '', '</details>', '');
  }

}

// 只有文件、選單沒爬到的模組
const crawled = new Set(Object.keys(menu).map((c) => MODULE_NAME[c] || c));
const docOnly = Object.keys(docs).filter((m) => !crawled.has(m));
if (docOnly.length) {
  out.push('## 只有操作說明、還沒爬到網址的模組', '');
  for (const m of docOnly) out.push(`- **${m}**：${docs[m].length} 份說明，例如 ${docs[m].slice(0, 3).map((d) => link(d.name, d.file)).join('、')}`);
  out.push('');
}

out.splice(out.indexOf('## 給 AI 的使用方式'), 0, '## 總覽', '', '| 模組 | 頁面數 | 有操作說明 | 有人工錄製 | 有自動探索 | 有 Page Object |', '|---|---|---|---|---|---|', ...summary, '');
fs.writeFileSync(path.join(OUT_DIR, '索引.md'), out.join('\n'), 'utf8');
console.log(`✅ 系統知識/索引.md（${summary.length} 個模組）`);
console.log(summary.join('\n'));
