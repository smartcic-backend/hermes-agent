// 探索員「探索幾頁（唯讀）」的腳本卡：不叫 AI。
// 2026-11-12 自測S7：探索員 AI 跑 316 秒／9 次呼叫，實際只做 update_page_check（60 秒）＋讀快照列欄位、篩選、按鈕，
// 還把頁面上有、頁面物件沒有的「操作類型」下拉漏掉（寫成頁面物件無差異）。
// 讀卡 → 找頁面網址（/<模組>/#/<頁>）→ scripts/update_page_check.mjs（唯讀：開頁、拍 ARIA、gen_pom 實測篩選不送出）
// → 從新快照列出 欄位／篩選／按鈕，跟 pom/models 的頁面物件比，列「頁面上有、頁面物件沒有」的篩選。
//
//   node.exe scripts/explore_page_card.mjs --card=t_xxxxxxxx
//   node.exe scripts/explore_page_card.mjs --page=/ipamFixed/#/fixedHistory [--job=<工單 id>]   （沒有卡時）
// 不寫 Notion 工單（收尾由 job_closer 彙整卡片 summary）。由 scripts/script_card_runner.mjs 的 explore-page 種類呼叫。
// 結束碼：0 做完；1 有頁失敗；2 卡片格式不對（沒有頁面網址）
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesBin } from './hermes_paths.mjs';
import { runTag, uniqueRun, updatePaths } from './lib/update_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERMES = hermesBin();
const uniq = (a) => [...new Set(a)];

// ARIA 快照 → 主內容的欄位、篩選、具名按鈕（跳過左側選單 complementary、上方 banner）
export function readSnapshot(yaml) {
  const body = [];
  let skip = false;
  for (const l of yaml.split('\n')) {
    if (/^- /.test(l)) skip = /^- (complementary|banner)\b/.test(l);
    if (!skip) body.push(l);
  }
  const columns = uniq(body.map((l) => l.match(/columnheader "([^"]+)"/)?.[1]).filter(Boolean));
  const filters = [];
  body.forEach((l, i) => {
    if (/^\s*- combobox\b/.test(l)) {
      const name = l.match(/combobox "([^"]+)"/)?.[1] || body[i + 1]?.match(/^\s*- text: (.+)$/)?.[1]?.trim();
      filters.push({ kind: '下拉', name: name || '（沒有名稱）' });
    }
    const tb = l.match(/^\s*- textbox "([^"]+)"/);
    if (tb) filters.push({ kind: '文字', name: tb[1] });
    if (/^\s*- radiogroup\b/.test(l)) {
      const radios = [];
      for (let k = i + 1; k < body.length && !/^\s*- (radiogroup|combobox|textbox|table|button)\b/.test(body[k]); k++) {
        const m = body[k].match(/^\s*- radio "([^"]+)"/);
        if (m) radios.push(m[1]);
      }
      if (radios.length) filters.push({ kind: '切換', name: radios.join('／') });
    }
  });
  const buttons = uniq(body.map((l) => l.match(/^\s*- button "([^"]+)"/)?.[1]).filter((b) => b && !/版本號|共\s*\d+\s*列/.test(b)));
  return { columns, filters, buttons };
}

// 頁面上的篩選 vs 頁面物件：名稱含頁面物件已知欄位名（textFields／selectFields／skippedFields／tabs）、或就是關鍵字框 → 算有
export function compareModel(snap, model) {
  if (!model) return { missing: [], panel: [], note: '找不到這頁的頁面物件（pom/models）' };
  const known = [...Object.keys(model.textFields || {}), ...Object.keys(model.selectFields || {}),
    ...(model.skippedFields || []).map((f) => f.name), ...Object.keys(model.tabs || {}),
    // 列表上方的切換鈕／下拉（gen_pom 11-12 起產生）
    ...Object.keys(model.pageRadios || {}), ...Object.keys(model.pageSelects || {})].filter(Boolean);
  const kw = model.keyword?.placeholder;
  const missing = snap.filters.filter((f) => !(f.kind === '文字' && kw && f.name === kw) && !known.some((k) => f.name.includes(k)));
  return { missing, panel: [...Object.keys(model.textFields || {}), ...Object.keys(model.selectFields || {})], note: '' };
}

function main() {
  const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const done = (summary, code) => { console.log(`\n===== 卡片 summary（照抄，然後結卡；不要自己挑頁、不要自己下指令）=====\n${summary}`); process.exit(code); };

  let text = '';
  if (arg('card')) {
    const r = spawnSync(HERMES, ['kanban', 'show', arg('card'), '--json'], { windowsHide: true, encoding: 'utf8' });
    if (r.status) done(`沒做：讀不到卡 ${arg('card')}`, 2);
    let t;
    try { const j = JSON.parse(r.stdout); t = j.task || j; } catch { done(`沒做：卡 ${arg('card')} 的內容讀不懂`, 2); }
    text = t.body || ''; // 只讀內文：dispatch-job 的卡片標題會截斷（11-12 自測S7：標題的 /ipamFixed/#/fixedHis 被當成第 2 頁）
  } else {
    text = [arg('page'), arg('job') && `工單：${arg('job')}`].filter(Boolean).join('\n');
  }
  const found = uniq(text.match(/\/[A-Za-z]+\/#\/[A-Za-z0-9_\-/]+/g) || []);
  const pages = found.filter((p) => !found.some((q) => q !== p && q.startsWith(p))); // 被截斷的前綴不算一頁
  if (!pages.length) done('沒做：卡片內文、工單背景都沒寫頁面網址（/<模組>/#/<頁>），請總管寫進卡片後重開', 2);
  const job = text.match(/工單[：:]\s*([0-9a-f]{32})/)?.[1];

  console.log(`[explore-page] 探索員（唯讀）｜${pages.join('、')}`);
  // 這次的名字自己給（11-27 起 update_page_check 每次一份），才知道快照在哪
  const today = new Date().toLocaleDateString('sv-SE');
  const run = uniqueRun(ROOT, today, runTag({ code: pages[0].split('/')[1], job: job || '' }));
  const r = spawnSync(process.execPath, ['scripts/update_page_check.mjs', `--page=${pages.join(',')}`, ...(job ? [`--job=${job}`] : []), `--run=${run}`],
    { windowsHide: true, cwd: ROOT, encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  console.log(out.trim());

  const snapDir = path.join(ROOT, updatePaths(today, run).snap);
  const models = fs.readdirSync(path.join(ROOT, 'pom', 'models')).filter((f) => f.endsWith('.json'))
    .map((f) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'pom', 'models', f), 'utf8')); } catch { return null; } }).filter(Boolean);
  const parts = [];
  for (const p of pages) {
    // /ipamFixed/#/fixedHistory → ipamFixed__fixedHistory.yaml（update_page_check 存在 _update/<今天>/<run>/）
    const file = p.replace(/^\//, '').replace('/#/', '__').replace(/\//g, '_') + '.yaml';
    const snapPath = path.join(snapDir, file);
    const model = models.find((m) => m.page === p);
    const name = model?.name || p;
    if (!fs.existsSync(snapPath)) { parts.push(`${name}：沒拍到快照（${path.relative(ROOT, snapPath).replace(/\\/g, '/')}）`); continue; }
    const snap = readSnapshot(fs.readFileSync(snapPath, 'utf8'));
    const cmp = compareModel(snap, model);
    parts.push([
      `${name}（${p}）`,
      `欄位：${snap.columns.join('、') || '（沒有表格）'}`,
      `頁面上的篩選：${snap.filters.map((f) => `${f.name}（${f.kind}）`).join('、') || '無'}`,
      cmp.panel.length ? `頁面物件的篩選面板：${cmp.panel.join('、')}` : '',
      `按鈕：${snap.buttons.join('、') || '無具名按鈕'}`,
      cmp.note || (cmp.missing.length ? `頁面物件缺：${cmp.missing.map((f) => `${f.name}（${f.kind}）`).join('、')}` : '頁面物件沒缺篩選'),
    ].filter(Boolean).join('；'));
  }
  const failed = r.status !== 0;
  done(`探索 ${pages.length} 頁（唯讀，腳本卡）${failed ? `；update_page_check 結束碼 ${r.status ?? '逾時'}，有頁失敗` : ''}。${parts.join('｜')}。報告 reports/${today}/更版比對/`, failed ? 1 : 0);
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) main();
