// 每輪跑完把測試結果寫回 Notion Bug Tracker 的「最後驗證日期／最後驗證結果」（架構 §9、契約 專案管理/契約_Notion最後驗證回寫.md）。
// 只改這兩欄；要改「狀態」的事（連續兩輪已修好、結案後又失敗）開問題卡問人。
//
//   node scripts/notion/notion_writeback.mjs --round=reports/2026-10-28/round_資產管理_0952          # 試算，不寫入
//   node scripts/notion/notion_writeback.mjs --round=reports/2026-10-28/round_資產管理_0952 --apply  # 寫入 Notion、開問題卡
//
// 需要 .env 的 NOTION_TOKEN；BUG_TRACKER_DB 換資料表、NOTION_API_BASE 換 API 位址（測試用）。
// 結束碼：0 成功；2 參數不對或找不到結果檔；1 其他錯誤。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { paths } from '../lib/paths.mjs';
loadEnv();

const TOKEN = process.env.NOTION_TOKEN;
const DB = process.env.BUG_TRACKER_DB || '8c182143cbf3499f89961c2d1842d785';
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const RETRY_MS = Number(process.env.NOTION_RETRY_MS || 1000);
const QUESTION_CARD = paths.scripts('jobs', 'question_card.mjs');

const rest = process.argv.slice(2);
const flag = (k) => rest.includes(`--${k}`);
const arg = (k, d) => {
  const hit = rest.find((a) => a.startsWith(`--${k}=`));
  return hit ? hit.slice(k.length + 3) : d;
};

class UserError extends Error { constructor(msg, code = 2) { super(msg); this.code = code; } }

// 429 一律重試；5xx 只重試查詢（同 question_card.mjs）
async function api(method, p, body) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + p, {
      method,
      headers: { Authorization: `Bearer ${TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return json;
    const retryable = res.status === 429 || (res.status >= 500 && p.endsWith('/query'));
    if (!retryable || attempt >= 3) throw new Error(`Notion ${method} ${p} 回 ${res.status}：${json.message || ''}`);
    const wait = Number(res.headers.get('retry-after')) * 1000 || RETRY_MS * 2 ** attempt;
    await new Promise((r) => setTimeout(r, wait));
  }
}

const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('');
const taipeiDate = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });

// ---- 讀這輪的測試結果 ----
function findResultFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && e.name !== 'test-results' && e.name !== 'html') out.push(...findResultFiles(path.join(dir, e.name)));
    else if (e.isFile() && (e.name === 'results.json' || e.name === '結果.json')) out.push(path.join(dir, e.name));
  }
  return out;
}

function loadTests(dir) {
  const tests = [];
  for (const f of findResultFiles(dir)) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    // 探索即測試的結果（explore.mjs 產生的 結果.json）：每頁一筆「探索即測試 › <頁>」、每條規則一筆「探索即測試 › <頁> › <規則>」
    if (Array.isArray(j.verdicts)) {
      const date = taipeiDate(j.at || fs.statSync(f).mtime);
      const st = { 失敗: 'failed', 通過: 'passed' };
      for (const v of j.verdicts) {
        tests.push({ file: '探索即測試', title: v.page, status: st[v.verdict] || 'skipped', date });
        for (const [rule, s] of Object.entries(v.rules || {})) tests.push({ file: '探索即測試', title: `${v.page} › ${rule}`, status: s, date });
      }
      continue;
    }
    const date = taipeiDate(j.stats?.startTime || fs.statSync(f).mtime);
    const walk = (suite, titles) => {
      for (const s of suite.suites || []) {
        // 最外層的 suite 標題就是檔名，不算 describe（真實報表的標題是反斜線、file 是正斜線）
        const t = s.title.replace(/\\/g, '/');
        const isFile = s.file && (t === s.file.replace(/\\/g, '/') || t === path.basename(s.file));
        walk(s, isFile ? titles : [...titles, s.title]);
      }
      for (const spec of suite.specs || []) {
        for (const t of spec.tests || []) {
          // 重試過的：只要有一次失敗就算失敗（偶發的缺陷也是缺陷）；其他看最後一次
          const all = (t.results || []).map((r) => r.status);
          const status = all.includes('failed') ? 'failed' : all[all.length - 1] || 'skipped';
          tests.push({ file: spec.file.replace(/\\/g, '/'), title: [...titles, spec.title].join(' › '), status, date });
        }
      }
    };
    walk(j, []);
  }
  return tests;
}

// 「對應測試」一行是「檔名 › 測試標題」（標題可能帶 describe）
function matchTests(ref, tests) {
  const i = ref.indexOf(' › ');
  if (i < 0) return [];
  // 報表的 file 從 testDir（tests/）算起，Notion 常寫成從專案根目錄算的 tests/...：去掉再比（11-11 有 13 筆因此對不上）
  const file = ref.slice(0, i).trim().replace(/\\/g, '/').replace(/^tests\//, '');
  const title = ref.slice(i + 3).trim();
  return tests.filter((t) => (t.file === file || t.file.endsWith('/' + file)) && (t.title === title || t.title.endsWith(' › ' + title)));
}

// perRef：每一行對應測試對到的測試。有一行沒對到（這輪只跑到一部分）就不能說已修好
function verdict(perRef) {
  const matched = perRef.flat();
  if (matched.some((t) => t.status === 'failed')) return '還在';
  if (perRef.every((m) => m.length) && matched.every((t) => t.status === 'passed')) return '已修好';
  return '這輪沒測到';
}

// 測試還沒照 §9「斷言寫正確行為」寫的缺陷（Notion 頁面 id），通過不代表修好，不寫（契約第 6 點已知例外）。
// 測試改好後把那一筆從這裡拿掉。
const NOT_BY_RULE = new Set([
  ...String(process.env.WRITEBACK_NOT_BY_RULE || '').split(',').filter(Boolean), // 測試用
]);
const notByRule = (bug) => NOT_BY_RULE.has(bug.pageId.replace(/-/g, ''));

async function loadBugs() {
  const out = [];
  let cursor;
  do {
    const r = await api('POST', `/v1/databases/${DB}/query`, { filter: { property: '對應測試', rich_text: { is_not_empty: true } }, start_cursor: cursor, page_size: 100 });
    for (const page of r.results) {
      const p = page.properties;
      out.push({
        pageId: page.id,
        name: plain(p['名稱']),
        module: p['模組']?.select?.name || '全部',
        page: plain(p['頁面']),
        // 狀態欄 11-11 改成多選標籤：有「結案」標籤就當結案
        status: p['狀態']?.type === 'multi_select' ? ((p['狀態'].multi_select || []).some((o) => o.name === '結案') ? '結案' : (p['狀態'].multi_select || []).map((o) => o.name).join('、')) : p['狀態']?.status?.name,
        refs: plain(p['對應測試']).split('\n').map((s) => s.trim()).filter(Boolean),
        retest: plain(p['重測方式']),
        prevResult: p['最後驗證結果']?.select?.name,
        prevDate: p['最後驗證日期']?.date?.start?.slice(0, 10),
      });
    }
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out;
}

function openCard(bug, kind, question, options, fallback) {
  const r = spawnSync(process.execPath, [QUESTION_CARD, 'open', '--type=判斷', '--who=使用者',
    `--module=${bug.module}`, `--page=${bug.page}`, `--question=${question}`,
    `--why=最後驗證：${bug.prevResult || '—'}（${bug.prevDate || '—'}）→ 這輪 ${bug.result}（${bug.date}）`,
    `--blocks=Bug Tracker 的狀態要由人決定（D26）`, `--options=${options.join('|')}`, `--fallback=${fallback}`,
    `--key=${kind}|${bug.pageId}`, '--json'], { windowsHide: true, env: process.env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`開問題卡失敗（${bug.name}）：${(r.stderr || '').trim()}`);
  return JSON.parse(r.stdout);
}

async function main() {
  const round = arg('round');
  if (!round) throw new UserError('[回寫] 要帶 --round=<輪次資料夾>');
  if (!fs.existsSync(round)) throw new UserError(`[回寫] 找不到 ${round}`);
  const tests = loadTests(round);
  if (!tests.length) throw new UserError(`[回寫] ${round} 底下沒有 results.json`);
  if (!TOKEN) throw new UserError('[回寫] .env 沒有 NOTION_TOKEN，連不到 Notion', 1);
  const apply = flag('apply');

  const lines = [], unmatched = [], failures = [];
  let planned = 0, written = 0, cards = 0;
  for (const bug of await loadBugs()) {
    const perRef = bug.refs.map((r) => matchTests(r, tests));
    const matched = perRef.flat();
    if (!matched.length) { unmatched.push(bug); continue; } // 這輪沒跑到，不碰
    bug.result = verdict(perRef);
    bug.date = matched.map((t) => t.date).sort().pop();
    const missing = perRef.filter((m) => !m.length).length;
    const head = `${bug.name}：${bug.prevResult || '—'}（${bug.prevDate || '—'}）→ ${bug.result}（${bug.date}），對到 ${matched.length} 支${missing ? `，${missing} 行對應測試這輪沒跑到` : ''}`;
    if (notByRule(bug)) { lines.push(`⚠ 測試沒照 §9 寫，不寫入｜${head}`); continue; }
    if (bug.prevDate && bug.prevDate > bug.date) { lines.push(`略過（Notion 上的紀錄比這輪新）｜${head}`); continue; }
    planned++;
    lines.push(`${apply ? '寫入' : '試算'}｜${head}`);
    if (!apply) continue;

    // 先用寫入前的值決定要不要開卡、先開卡再寫入：開卡失敗就不寫，下次重跑還會再判斷一次
    try {
      if (bug.result === '已修好' && bug.prevResult === '已修好' && bug.prevDate && bug.prevDate < bug.date && bug.status !== '結案') {
        const r = openCard(bug, '可以結案', `「${bug.name}」連續兩輪已修好，可以結案嗎？`, ['可以結案', '再觀察一輪', '測試寫錯，其實沒修好'], '先不結案，下一輪繼續驗');
        lines.push(`  → 問題卡 ${r.card.id}${r.created ? '' : '（已有）'}：可以結案嗎？`); cards++;
      }
      if (bug.result === '還在' && bug.status === '結案') {
        const r = openCard(bug, '重開', `「${bug.name}」結案後又失敗，要重開嗎？`, ['重開', '測試寫錯', '環境問題，先不動'], '先不重開，最後驗證已寫成「還在」');
        lines.push(`  → 問題卡 ${r.card.id}${r.created ? '' : '（已有）'}：要重開嗎？`); cards++;
      }
      await api('PATCH', `/v1/pages/${bug.pageId}`, { properties: {
        '最後驗證結果': { select: { name: bug.result } },
        '最後驗證日期': { date: { start: bug.date } },
      } });
      written++;
    } catch (e) {
      failures.push(bug.name);
      lines.push(`  ✗ 失敗，這筆沒寫入：${e.message}`);
    }
  }
  if (unmatched.length) {
    lines.push(`\n這輪一支都沒對到的缺陷 ${unmatched.length} 筆（沒跑到，或「對應測試」寫法對不上）：`);
    for (const b of unmatched) lines.push(`  ${b.name}\n    ${b.refs.join('\n    ')}`);
  }
  console.log(lines.join('\n') || '（Bug Tracker 沒有填對應測試的缺陷）');
  console.log(apply ? `\n寫入 ${written} 筆、問題卡 ${cards} 張${failures.length ? `、失敗 ${failures.length} 筆` : ''}` : `\n試算 ${planned} 筆會寫入；確認沒問題再加 --apply`);
  return failures.length ? 1 : 0;
}

main().then((c) => { process.exitCode = c; }, (e) => {
  console.error(e instanceof UserError ? e.message : `[回寫] ${e.message}`);
  process.exitCode = typeof e.code === 'number' ? e.code : 1;
});
