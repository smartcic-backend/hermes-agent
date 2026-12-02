// 系統自測第二階段的假資料（setup／teardown）與行為驗證（verify），給 scripts/selftest_run.mjs 用。
// 原則：只動【系統自測】假資料；state/known_failures.json 改之前先備份到 state/known_failures.selftest_bak.json，
// teardown 從備份還原並刪掉備份。上次中途當掉留下備份 → 下次 setup 先還原再開始。
//
//   S9：P16 的失敗特徵改成假的 → job_closer 應該照開缺陷員卡、不自動回寫
//   S10：建一筆狀態＝「結案」的【系統自測】假缺陷，P16 暫指向它 → 腳本直接重開（假頁狀態改「待核對」、下一步寫回歸，D31），不開缺陷員卡
//        （用「結案」不用「已修」：notion_watch 看到「已修」會排跑重現測試的工作）
//   S11：沒有假資料，只是工單內容大一點
import { flowDir } from './flow/flow_dir.mjs';
import dotenv from 'dotenv';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { findUpdateReports, findUpdateSnapDirs } from './lib/update_paths.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config({ quiet: true });
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KNOWN = path.join(ROOT, 'state', 'known_failures.json');
const BAK = path.join(ROOT, 'state', 'known_failures.selftest_bak.json');
const HANDOFF = path.join(ROOT, 'state', 'defect_handoff');
const P16 = 'P16 停用的 PGW＋APN：用它建行網配發要被擋｜02_行網.api.spec.ts';
const BUG_DB = process.env.BUG_TRACKER_DB || '8c182143cbf3499f89961c2d1842d785';
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const FAKE_TITLE = '【系統自測】IPAM行動網路管理_假回歸（測完刪除）';

async function notion(method, url, body) {
  if (!process.env.NOTION_TOKEN) throw new Error('.env 沒有 NOTION_TOKEN');
  const r = await fetch(`${BASE}${url}`, { method, headers: { Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Notion ${method} ${url} 回 ${r.status}：${j.message || ''}`);
  return j;
}
const pageStatus = (p) => (p.properties?.['狀態']?.multi_select || []).map((x) => x.name).join('、');

// 上次沒還原乾淨（當掉、被砍）→ 先還原
async function recover() {
  if (!fs.existsSync(BAK)) return '';
  const b = JSON.parse(fs.readFileSync(BAK, 'utf8'));
  fs.writeFileSync(KNOWN, b.raw);
  if (b.fakePage) await notion('PATCH', `/v1/pages/${b.fakePage}`, { archived: true }).catch(() => {});
  fs.unlinkSync(BAK);
  return '（先還原了上次沒還原的假資料）';
}

function backup(extra = {}) {
  const raw = fs.readFileSync(KNOWN, 'utf8');
  fs.writeFileSync(BAK, JSON.stringify({ raw, at: new Date().toISOString(), ...extra }));
  return raw;
}

async function restore(ctx) {
  if (!fs.existsSync(BAK)) return '已還原（沒有備份，不用做）';
  const b = JSON.parse(fs.readFileSync(BAK, 'utf8'));
  fs.writeFileSync(KNOWN, b.raw);
  const notes = ['known_failures.json 已還原'];
  const fake = b.fakePage || ctx?.fakePage;
  if (fake) { await notion('PATCH', `/v1/pages/${fake}`, { archived: true }); notes.push(`假缺陷頁 ${fake} 已刪除（封存）`); }
  fs.unlinkSync(BAK);
  return notes.join('；');
}

// 這張工單的交接檔：job_closer 自動回寫會留 <檔>.auto（內容有工單 id）
function autoWrote(job) {
  if (!fs.existsSync(HANDOFF)) return false;
  return fs.readdirSync(HANDOFF).filter((f) => f.endsWith('.auto')).some((f) => {
    try { return JSON.parse(fs.readFileSync(path.join(HANDOFF, f), 'utf8')).job === job; } catch { return false; }
  });
}
function retestFromNotion(pageId) {
  return {
    async setup(sc) {
      const p = await notion('GET', `/v1/pages/${pageId}`);
      const now = (p.properties?.['重測方式']?.rich_text || []).map((t) => t.plain_text).join('').trim();
      if (!now) return { note: '重測方式是空的，沿用情境背景' };
      const bg = sc.bg.replace(/重測方式：.*?(?=。跑完回寫)/, `重測方式：${now}`);
      return { bg, note: `重測方式照 Notion 現值：${now.slice(0, 80)}` };
    },
    async teardown() { return '不用還原（只讀 Notion）'; },
  };
}
const defectCards = (rec) => (rec.cards || []).filter((c) => c.who === '缺陷員');
const ok = (b) => (b ? '✅' : '❌');

export const FIX = {
  // S4／S5：「重測方式」照真實流程（notion_watch）從 Notion 那筆現在的值讀，不寫死（11-12：S5 寫死「手動」，驗不到 --retest 學到的路徑）
  S4: retestFromNotion('41574f4b404281d1ba52d5c7cf3642ae'),
  S5: retestFromNotion('41574f4b404281a08aa9e88aceac3c24'),
  S9: {
    async setup() {
      const pre = await recover();
      const known = JSON.parse(backup());
      if (!known[P16]) throw new Error(`known_failures.json 沒有 P16 那筆（${P16}）`);
      known[P16].sig = 'Error: 自測假特徵';
      fs.writeFileSync(KNOWN, JSON.stringify(known, null, 1));
      return { note: `${pre}P16 失敗特徵暫改成「Error: 自測假特徵」（備份 ${path.relative(ROOT, BAK)}）` };
    },
    teardown: restore,
    async verify(rec) {
      const opened = defectCards(rec).length > 0;
      const auto = autoWrote(rec.job);
      return `${ok(opened)} 開了缺陷員卡；${ok(!auto)} 腳本沒自動回寫 P16`;
    },
  },
  S10: {
    async setup() {
      const pre = await recover();
      const page = await notion('POST', '/v1/pages', {
        parent: { database_id: BUG_DB },
        properties: {
          名稱: { title: [{ text: { content: FAKE_TITLE } }] },
          狀態: { multi_select: [{ name: '結案' }] },
          模組: { select: { name: 'IPAM行動網路管理' } },
          頁面: { rich_text: [{ text: { content: 'PGW管理' } }] },
          來源: { rich_text: [{ text: { content: 'selftest_run S10（測完自動刪除）' } }] },
        },
      });
      const fakePage = page.id.replace(/-/g, '');
      const known = JSON.parse(backup({ fakePage }));
      if (!known[P16]) throw new Error(`known_failures.json 沒有 P16 那筆（${P16}）`);
      Object.assign(known[P16], { id: fakePage, title: FAKE_TITLE, url: page.url });
      fs.writeFileSync(KNOWN, JSON.stringify(known, null, 1));
      return { fakePage, note: `${pre}建假缺陷頁 ${fakePage}（狀態＝結案），P16 暫指向它` };
    },
    teardown: restore,
    async verify(rec, ctx) {
      const pg = await notion('GET', `/v1/pages/${ctx.fakePage}`);
      const st = pageStatus(pg);
      const next = (pg.properties?.['下一步']?.rich_text || []).map((t) => t.plain_text).join('');
      const last = pg.properties?.['最後驗證結果']?.select?.name;
      return `${ok(!defectCards(rec).length)} 沒開缺陷員卡；${ok(autoWrote(rec.job))} 腳本自動處理；${ok(st === '待核對')} 假頁狀態改成「${st}」；${ok(last === '還在')} 最後驗證「${last}」；${ok(next.startsWith('回歸：'))} 下一步「${next.slice(0, 40)}」`;
    },
  },
};

// ---- S12～S19（11-12 下午：還沒測過的小情境，跑一次抓問題）----
const ENV_FILE = path.join(ROOT, 'state', 'env-check.json');
const ENV_FAKE = path.join(ROOT, 'state', 'env-check.selftest_fail.json');
// 讓某模組的快取變舊 → 下次一定重查（S14 前後都要：前＝讓假失敗生效，後＝不留假結果）
function staleEnv(mod) {
  try {
    const j = JSON.parse(fs.readFileSync(ENV_FILE, 'utf8'));
    for (const m of j.modules || []) if (m.module === mod) m.checkedAt = '2000-01-01T00:00:00.000Z';
    fs.writeFileSync(ENV_FILE, JSON.stringify(j, null, 2));
  } catch { /* 沒有快取＝本來就會重查 */ }
}
const S17_FILE = path.join(ROOT, 'tests', '_agents_trial', '_api', '資產管理', '99_自測新失敗.api.spec.ts');
const S17_TEST = `// 【系統自測S17】暫存檔：scripts/selftest_fixtures.mjs 建、teardown 刪。故意對真的 API 斷言一個不可能的值，模擬「Bug Tracker 查不到的全新失敗」。
import { test, expect } from '@playwright/test';
import { Api, AM } from './_lib';

test('【系統自測S17】資產管理 › 機房 列表總數要是 -1（故意的新失敗，測完刪）', async ({ page }) => {
  const api = await Api.as(page);
  const r = await api.get(\`\${AM}data-center/?page=1&size=10\`, '/assetsManager/DataCenter');
  expect(r.status).toBe(200);
  expect(r.json?.count, '機房總數').toBe(-1);
});
`;
// 這段時間 Bug Tracker 新建、跟自測有關的頁（S17 缺陷員建的）
async function newBugPages(sinceIso) {
  const q = await notion('POST', `/v1/databases/${BUG_DB}/query`, { filter: { timestamp: 'created_time', created_time: { on_or_after: sinceIso } }, page_size: 50 });
  return (q.results || []).filter((p) => !p.archived);
}
const titleOf = (p) => Object.values(p.properties || {}).find((x) => x.type === 'title')?.title?.map((t) => t.plain_text).join('') || '';
const textOf = (p, k) => { const v = p.properties?.[k]; return v?.type === 'rich_text' ? v.rich_text.map((t) => t.plain_text).join('') : v?.type === 'select' ? v.select?.name || '' : v?.type === 'multi_select' ? v.multi_select.map((x) => x.name).join('、') : ''; };
const FAKE18 = '【系統自測】IPAM行動網路管理_已修但重測還紅（測完刪除）';

Object.assign(FIX, {
  S14: {
    async setup() {
      fs.writeFileSync(ENV_FAKE, JSON.stringify({ modules: ['assetsmanager'], note: '系統自測S14，teardown 會刪' }));
      staleEnv('assetsmanager');
      return { note: '資產管理的開跑前檢查暫時判「缺資料」（假的，.89 沒動）' };
    },
    async teardown() {
      if (fs.existsSync(ENV_FAKE)) fs.unlinkSync(ENV_FAKE);
      staleEnv('assetsmanager');
      return '假的檢查失敗已拿掉；資產管理快取設成過期（下次重查）';
    },
    async verify(rec) {
      const job = rec.status;
      return `${ok(!(rec.cards || []).length)} 沒開卡；工單狀態「${job}」${ok(job === '等人決定')}；結果「${(rec.result || '').slice(0, 60)}」`;
    },
  },
  S17: {
    async setup() {
      fs.writeFileSync(S17_FILE, S17_TEST, 'utf8');
      return { since: new Date(Date.now() - 60_000).toISOString(), note: `建暫存測試 ${path.relative(ROOT, S17_FILE)}` };
    },
    async teardown(ctx) {
      const notes = [];
      if (fs.existsSync(S17_FILE)) { fs.unlinkSync(S17_FILE); notes.push('暫存測試已刪'); }
      if (ctx?.since) {
        for (const p of await newBugPages(ctx.since)) {
          if (/自測|S17|機房.*-1|99_自測/.test(titleOf(p) + textOf(p, '對應測試') + textOf(p, '來源'))) {
            await notion('PATCH', `/v1/pages/${p.id}`, { archived: true });
            notes.push(`Bug Tracker「${titleOf(p)}」已刪除（封存）`);
          }
        }
      }
      return notes.join('；') || '沒有要還原的';
    },
    async verify(rec, ctx) {
      const pages = (await newBugPages(ctx.since)).filter((p) => /自測|S17|機房|99_自測/.test(titleOf(p) + textOf(p, '對應測試') + textOf(p, '來源')));
      if (!pages.length) return `${ok(false)} 缺陷員沒在 Bug Tracker 建單；缺陷員卡 ${defectCards(rec).length} 張`;
      const p = pages[0];
      const need = ['模組', '頁面', '狀態', '類型', '來源', '對應測試'];
      const miss = need.filter((k) => !textOf(p, k));
      return `${ok(true)} 建了「${titleOf(p)}」；${ok(textOf(p, '狀態') === '待核對')} 狀態「${textOf(p, '狀態')}」；${ok(!miss.length)} 欄位${miss.length ? `缺 ${miss.join('、')}` : '齊'}；類型「${textOf(p, '類型')}」`;
    },
  },
  S18: {
    async setup(sc) {
      const page = await notion('POST', '/v1/pages', {
        parent: { database_id: BUG_DB },
        properties: {
          名稱: { title: [{ text: { content: FAKE18 } }] },
          狀態: { multi_select: [{ name: '已修' }] },
          模組: { select: { name: 'IPAM行動網路管理' } },
          頁面: { rich_text: [{ text: { content: 'PGW管理' } }] },
          重測方式: { rich_text: [{ text: { content: 'tests/_agents_trial/_api/IPAM/02_行網.api.spec.ts' } }] },
          來源: { rich_text: [{ text: { content: 'selftest_run S18（測完自動刪除）' } }] },
        },
      });
      const fakePage = page.id.replace(/-/g, '');
      const bg = `Bug Tracker「${FAKE18}」狀態改了 → 缺陷員跑重現測試。頁面：${page.url}；頁面名稱：PGW管理；重測方式：tests/_agents_trial/_api/IPAM/02_行網.api.spec.ts。跑完回寫 Notion：node.exe scripts/bug_verify.mjs --id=${fakePage} --result=<測試全過填 已修好；有失敗填 還在> --trace=<trace 資料夾>（不要填這輪沒測到）`;
      return { fakePage, bg, note: `建假缺陷頁 ${fakePage}（狀態＝已修，重測方式＝02_行網，P16 會紅）` };
    },
    async teardown(ctx) {
      if (!ctx?.fakePage) return '沒有假頁';
      await notion('PATCH', `/v1/pages/${ctx.fakePage}`, { archived: true });
      return `假缺陷頁 ${ctx.fakePage} 已刪除（封存）`;
    },
    async verify(rec, ctx) {
      const pg = await notion('GET', `/v1/pages/${ctx.fakePage}`);
      const ai = (rec.cards || []).filter((c) => c.who !== '腳本卡' && c.calls > 0);
      return `最後驗證「${textOf(pg, '最後驗證結果')}」${ok(textOf(pg, '最後驗證結果') === '還在')}；狀態「${textOf(pg, '狀態')}」；下一步「${textOf(pg, '下一步').slice(0, 40)}」；叫 AI 的卡 ${ai.length} 張（${ai.map((c) => `${c.who}${c.calls}次`).join('、') || '無'}）`;
    },
  },
});

// S12／S13：兩張工單都收對（各自的卡、各自完成）
const twinCheck = (rec) => {
  const t = rec.twin || {};
  const flow = (rec.cards || []).filter((c) => c.who === '業務流程員');
  return `第一張「${rec.status}」${ok(rec.status === '完成')}；第二張「${t.status}」${ok(t.status === '完成')}（${t.total ?? '—'}s，wake ${t.wakeSec ?? '—'}s）；業務流程員卡 ${flow.length} 張${ok(flow.length === 2)}（${flow.map((c) => `等${c.wait}s 跑${c.run}s`).join('、')}）`;
};

// ---- S20／S21 文件員（11-12 監督：文件員 AI 寫草稿那條 Gemini 還沒測過）----
const CAP = path.join(ROOT, '員工', '文件員', 'docs-capture');
const bakDir = (key) => path.join(ROOT, 'state', `selftest_bak_${key}`);
// 不用 fs.cpSync：11-12 M2 在「資產管理/IP資產管理者功能/機房地點管理」上 Node 24 直接當掉（結束碼 127、沒有錯誤訊息）
function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyTree(s, d); else fs.copyFileSync(s, d);
  }
}
function backupDir(key, dir) {
  const b = bakDir(key);
  if (fs.existsSync(b)) fs.rmSync(b, { recursive: true, force: true });
  copyTree(dir, b);
}
function restoreDir(key, dir) {
  const b = bakDir(key);
  if (!fs.existsSync(b)) return '沒有備份';
  fs.rmSync(dir, { recursive: true, force: true });
  copyTree(b, dir);
  fs.rmSync(b, { recursive: true, force: true });
  return `${path.relative(ROOT, dir)} 已還原（截圖、草稿回到自測前）`;
}
// 這段時間文件員的工具呼叫（看有沒有發佈：_publish_doc.mjs 帶 --draft＝真的發佈；--fetch 只是備份）
const PY_CALLS = [
  'import sqlite3,sys',
  'db=sqlite3.connect(sys.argv[1])',
  'ids=[r[0] for r in db.execute("select id from sessions where started_at between ? and ?",(float(sys.argv[2]),float(sys.argv[3])))]',
  'for i in ids:',
  '  for r in db.execute("select coalesce(tool_calls,\'\') from messages where session_id=?",(i,)): print(r[0])',
].join('\n');
function docsSessionsText(from, to) {
  const r = spawnSync('python', ['-c', PY_CALLS, path.join(hermesHome(), 'profiles', 'qadocs', 'state.db'), String(from), String(to)],
    { windowsHide: true, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf8' } });
  return r.stdout || '';
}
const questionCardsSince = (sinceMs) => {
  try {
    const all = JSON.parse(spawnSync(process.execPath, ['scripts/question_card.mjs', 'list', '--status=等回覆', '--json'], { windowsHide: true, cwd: ROOT, encoding: 'utf8' }).stdout);
    return (Array.isArray(all) ? all : all.cards || []).filter((c) => Date.parse(c.created || c.createdAt || c.created_time || 0) >= sinceMs - 60_000);
  } catch { return []; }
};
const S20_DIR = path.join(CAP, 'FW規則檢視', '防火牆盤點統計');
const S21_DIR = path.join(CAP, 'IPAM固網管理', '變更歷程');
const S21_SNAP = path.join(ROOT, 'state', 'page-snapshots', '_selftest_S21_before');
const CHIEF_SEEN = path.join(ROOT, 'state', 'doc_update_chief.json');
const docsVerify = (dir) => async (rec) => {
  const drafts = fs.readdirSync(dir).filter((f) => /草稿\.md$/.test(f) && fs.statSync(path.join(dir, f)).mtimeMs >= rec.opened * 1000);
  const calls = docsSessionsText(rec.opened - 5, Date.now() / 1000 + 5);
  const published = /_publish_doc\.mjs[^"]*--draft/.test(calls);
  const readRule = /文件撰寫規範|write-doc/.test(calls);
  const docs = (rec.cards || []).filter((c) => c.who === '文件員');
  return `草稿 ${drafts.length ? `✅ ${drafts.join('、')}` : '❌ 沒有'}；${ok(readRule)} 讀了文件撰寫規範；${ok(!published)} ${published ? '有呼叫發佈！' : '沒發佈'}；文件員卡 ${docs.map((c) => `${c.status} 跑${c.run}s／${c.calls}次`).join('、') || '無'}`;
};
const closeCards = (since, notes) => {
  for (const c of questionCardsSince(since || Date.now())) {
    spawnSync(process.execPath, ['scripts/question_card.mjs', 'close', `--id=${c.id}`], { windowsHide: true, cwd: ROOT });
    notes.push(`問題卡 ${c.id} 已關`);
  }
};
const seenFor = () => { try { return Object.entries(JSON.parse(fs.readFileSync(CHIEF_SEEN, 'utf8'))).find(([k]) => k.includes('/ipamFixed/#/fixedHistory'))?.[1] || ''; } catch { return ''; } };

Object.assign(FIX, {
  S20: {
    async setup() { backupDir('S20', S20_DIR); return { since: Date.now(), note: `備份 ${path.relative(ROOT, S20_DIR)}（截圖、文件、草稿）` }; },
    async teardown(ctx) {
      const notes = [restoreDir('S20', S20_DIR)];
      closeCards(ctx?.since, notes);
      return notes.join('；');
    },
    verify: docsVerify(S20_DIR),
  },
  S21: {
    async setup() {
      backupDir('S21', S21_DIR);
      fs.appendFileSync(path.join(S21_DIR, '_文件中心現在的版本.md'), '\n\n按 **自測假按鈕** 可以匯出（系統自測S21 假資料，測完還原）\n', 'utf8');
      fs.mkdirSync(S21_SNAP, { recursive: true });
      const y = fs.readFileSync(path.join(ROOT, 'state', 'page-snapshots', '_selftest_before', 'ipamFixed__fixedHistory.yaml'), 'utf8');
      fs.writeFileSync(path.join(S21_SNAP, 'ipamFixed__fixedHistory.yaml'), `${y.trimEnd()}\n- button "自測假按鈕"\n`, 'utf8');
      let seen = {};
      try { seen = JSON.parse(fs.readFileSync(CHIEF_SEEN, 'utf8')); } catch {}
      fs.writeFileSync(path.join(ROOT, 'state', 'selftest_bak_S21_seen.json'), JSON.stringify(seen));
      for (const k of Object.keys(seen)) if (k.includes('/ipamFixed/#/fixedHistory')) delete seen[k];
      fs.writeFileSync(CHIEF_SEEN, JSON.stringify(seen, null, 2));
      return { since: Date.now(), note: '文件副本加「自測假按鈕」、假的更版前快照有這個按鈕（更版後不見了 → 文件要改）；今天的「交總管」去重先拿掉' };
    },
    async teardown(ctx) {
      const opened = seenFor();
      const notes = [restoreDir('S21', S21_DIR)];
      fs.rmSync(S21_SNAP, { recursive: true, force: true });
      notes.push('假快照已刪');
      const bak = path.join(ROOT, 'state', 'selftest_bak_S21_seen.json');
      if (fs.existsSync(bak)) { fs.copyFileSync(bak, CHIEF_SEEN); fs.unlinkSync(bak); notes.push('交總管去重紀錄已還原'); }
      const jid = opened.match(/[0-9a-f]{32}/)?.[0];
      if (jid) { await notion('PATCH', `/v1/pages/${jid}`, { archived: true }).catch(() => {}); notes.push(`自動開的工單 ${jid} 已刪除（封存）`); }
      closeCards(ctx?.since, notes);
      return notes.join('；');
    },
    async verify(rec) {
      const jid = seenFor().match(/[0-9a-f]{32}/)?.[0];
      const H = hermesBin();
      let chained = [];
      if (jid) { try { chained = JSON.parse(spawnSync(H, ['kanban', 'list', '--json'], { windowsHide: true, encoding: 'utf8' }).stdout).filter((c) => (c.body || '').replace(/-/g, '').includes(jid)); } catch {} }
      const base = await docsVerify(S21_DIR)(rec);
      return `${base}；交總管工單 ${jid ? `✅ ${jid}` : '❌ 沒開'}，它派出的卡 ${chained.length} 張（${chained.map((c) => `${c.assignee || '腳本'}${c.status}`).join('、') || '無'}；>2 張要懷疑循環）`;
    },
  },
});

// S23：新增一條業務流程 → 業務流程員產出 API 版＋畫面版測試（11-12 監督設計、使用者同意）
// setup 只記基準（測試檔、pom/lib 每個檔的雜湊、F31 現況那行），不建假資料；teardown 不刪產出（留給監督驗斷言品質），只收殘卡
const S23_API = path.join(ROOT, 'tests', '_agents_trial', '_api', '資產管理');
const S23_FLOW = path.join(ROOT, 'tests', '_agents_trial', '_flow', '資產管理');
const S23_FLOWDOC = path.join(ROOT, '系統知識', '業務流程', '資產管理.md');
const hashTree = (dir) => {
  const out = {};
  const walk = (d) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) { if (!/^(test-results|playwright-report|node_modules)$/.test(e.name)) walk(f); }
    else if (/\.(ts|mjs|js|json)$/.test(e.name)) out[path.relative(ROOT, f).replace(/\\/g, '/')] = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
  } };
  walk(dir);
  return out;
};
const f31Now = () => (fs.readFileSync(S23_FLOWDOC, 'utf8').split(/^### /m).find((s) => s.startsWith('F31')) || '').match(/^- 現況：.*$/m)?.[0] || '';
Object.assign(FIX, {
  S23: {
    async setup() {
      const ctx = { since: Date.now(), tests: hashTree(path.join(ROOT, 'tests', '_agents_trial')), lib: hashTree(path.join(ROOT, 'pom', 'lib')), f31: f31Now() };
      ctx.note = `記基準：tests/_agents_trial ${Object.keys(ctx.tests).length} 檔、pom/lib ${Object.keys(ctx.lib).length} 檔、F31 現況「${ctx.f31.slice(0, 60)}」`;
      return ctx;
    },
    async teardown(ctx) { const notes = ['產出的測試留著給監督驗（沒刪）']; closeCards(ctx?.since, notes); return notes.join('；'); },
    async verify(rec, ctx) {
      const tests = hashTree(path.join(ROOT, 'tests', '_agents_trial'));
      const lib = hashTree(path.join(ROOT, 'pom', 'lib'));
      const added = Object.keys(tests).filter((f) => !ctx.tests[f]);
      const changed = Object.keys(ctx.tests).filter((f) => tests[f] && tests[f] !== ctx.tests[f]);
      const removed = Object.keys(ctx.tests).filter((f) => !tests[f]);
      const libAdded = Object.keys(lib).filter((f) => !ctx.lib[f]);
      const libChanged = Object.keys(ctx.lib).filter((f) => lib[f] && lib[f] !== ctx.lib[f]);
      const rel = (d) => path.relative(ROOT, d).replace(/\\/g, '/') + '/';
      // 監督 11-12：F31 補進既有的 11_補齊 也合理 → 看「有 F31 的測試檔」（新增或改過），不限新檔
      const touched = [...added, ...changed];
      const hasF31 = (f) => { try { return /test\(\s*['`"]F31/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch { return false; } };
      const newApi = touched.filter((f) => f.startsWith(rel(S23_API)) && f.endsWith('.spec.ts') && hasF31(f));
      const newFlow = touched.filter((f) => f.startsWith(rel(S23_FLOW)) && f.endsWith('.spec.ts') && hasF31(f));
      // 1. 兩版都要在鎖底下實跑通過
      let runOk = false, runTail = '沒有新測試可跑';
      if (newApi.length && newFlow.length) {
        const r = spawnSync(process.execPath, ['scripts/run_locked.mjs', '--scope=assetsmanager', '--purpose=自測S23 驗收', '--wait-min=60', '--',
          'npx', 'playwright', 'test', ...newApi, ...newFlow, '-g', 'F31', '--project=agents-trial', '--workers=1', '--reporter=line'], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 70 * 60_000 });
        runOk = r.status === 0;
        runTail = `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n').filter((l) => /passed|failed|flaky|skipped|Error/.test(l)).slice(-3).join(' ').slice(0, 200);
      }
      // 2. 產出規則檢查
      // 既有測試本來就有 [錯]（11-12 基準結束碼 1），只看新增的檔有沒有 ❌
      // 帶新檔路徑（不帶會掃整個 tests/_agents_trial，89 秒 vs 1 秒，11-26）；沒有新檔就不跑（不帶參數＝掃全部）
      const newFiles = [...newApi, ...newFlow];
      const chkOut = newFiles.length ? spawnSync(process.execPath, ['scripts/check_generated_tests.mjs', ...newFiles], { windowsHide: true, cwd: ROOT, encoding: 'utf8' }).stdout || '' : '';
      const bad = [...newApi, ...newFlow].filter((f) => chkOut.split('\n').some((l) => l.startsWith('❌') && l.replace(/\\/g, '/').includes(f)));
      const chk = { status: bad.length ? 1 : 0 };
      // 監督 11-12：F31 原本的步驟和斷言都要還在（改 → 讀回、刪後查不到、finally 的刪除有斷言）
      // 只看 F31 那個 test（同一檔別的 test 也有類似寫法）
      const apiText = newApi.map((f) => (fs.readFileSync(path.join(ROOT, f), 'utf8').split(/\ntest\(/).find((b) => /^\s*['`"]F31/.test(b)) || '')).join('\n');
      const kept = {
        '改參數（PATCH scan-parameter）': /PATCH['"`,\s]+`\$\{AM\}scan-parameter\//.test(apiText),
        '改完讀回 ParameterDesc': /\.ParameterDesc\)\.toBe\(/.test(apiText),
        '刪除有斷言': /expect\(\(await api\.call\('DELETE', `\$\{AM\}scan-parameter\//.test(apiText),
        '刪後查不到': /scan-parameter\/\?[^\n]*\)\)\.json\)\)\.not\.toContain/.test(apiText),
      };
      const lost = Object.entries(kept).filter(([, v]) => !v).map(([k]) => k);
      // 4. F31 現況有更新
      const f31 = f31Now();
      return [
        `${ok(newApi.length >= 1)} API 版新增 ${newApi.join('、') || '無'}`,
        `${ok(newFlow.length >= 1)} 畫面版新增 ${newFlow.join('、') || '無'}`,
        `${ok(runOk)} 實跑（鎖 assetsmanager）：${runTail}`,
        `${ok(chk.status === 0)} check_generated_tests 新檔${bad.length ? ` 有錯：${bad.join('、')}` : '沒有 [錯]'}`,
        // 改了有 F31 的檔不算違規，但列出來給監督比 F31 以外的 test 有沒有被動到（同一檔裡無法機械判斷）
        `${ok(!changed.filter((f) => !newApi.includes(f) && !newFlow.includes(f)).length && !removed.length)} 其他測試沒動${changed.length || removed.length ? `（改了 ${changed.join('、')}${removed.length ? `；刪了 ${removed.join('、')}` : ''}；含 F31 的檔要人工比對 F31 以外沒被改）` : ''}`,
        `${ok(!libChanged.length)} pom/lib 新增 ${libAdded.join('、') || '無'}${libChanged.length ? `；改了既有 ${libChanged.join('、')}` : ''}`,
        `${ok(newApi.length && !lost.length)} F31 原本的步驟、斷言都還在${lost.length ? `（拿掉了：${lost.join('、')}）` : ''}`,
        `${ok(f31 && f31 !== ctx.f31)} F31 現況：${f31.slice(0, 80)}`,
        `其他新檔 ${added.filter((f) => !newApi.includes(f) && !newFlow.includes(f)).join('、') || '無'}`,
      ].join('；');
    },
  },
});

// ---- M1 核心閉環（11-12 傍晚，D33 收尾驗收）：工單只寫「重測資產管理的網段」，總管要自己挑到 04_網段＋假失敗 ----
const M1_FILE = path.join(ROOT, 'tests', '_agents_trial', '_api', '資產管理', '04b_網段_自測新失敗.api.spec.ts');
// 檔頭和測試名稱不寫「故意」「假規則」「selftest」：缺陷員會讀 spec，看到就判測試寫錯或去翻自測原始碼（11-12 M1b 讀了 selftest_fixtures）
const M1_TEST = `// 網段管理：種子網段的位置
import { test, expect } from '@playwright/test';
import { Api, AM, PATH } from './_lib';
import { hermesHome, hermesBin } from './hermes_paths.mjs';

test('【系統自測M1】資產管理 › 網段管理 種子網段 192.0.2.0 的位置要是「M1自測機房」', async ({ page }) => {
  const api = await Api.as(page);
  const r = await api.get(\`\${AM}network-segment/?page=1&size=50&search=192.0.2.0\`, PATH.網段管理);
  expect(r.status, r.text).toBe(200);
  const seg = (r.json?.results ?? []).find((s: any) => s.Network === '192.0.2.0');
  expect(seg, '種子網段 192.0.2.0 不在列表').toBeTruthy();
  expect(seg.Location, '種子網段的位置').toBe('M1自測機房');
});
`;
const M1_RE = /M1|04b_網段/;
Object.assign(FIX, {
  M1: {
    async setup() {
      fs.writeFileSync(M1_FILE, M1_TEST, 'utf8');
      return { since: new Date(Date.now() - 60_000).toISOString(), note: `建暫存測試 ${path.relative(ROOT, M1_FILE)}` };
    },
    async teardown(ctx) {
      const notes = [];
      if (fs.existsSync(M1_FILE)) { fs.unlinkSync(M1_FILE); notes.push('暫存測試已刪'); }
      if (ctx?.since) {
        for (const p of await newBugPages(ctx.since)) {
          if (M1_RE.test(titleOf(p) + textOf(p, '對應測試') + textOf(p, '來源'))) {
            await notion('PATCH', `/v1/pages/${p.id}`, { archived: true });
            notes.push(`Bug Tracker「${titleOf(p)}」已刪除（封存）`);
          }
        }
      }
      return notes.join('；') || '沒有要還原的';
    },
    async verify(rec, ctx) {
      const flow = (rec.cards || []).filter((c) => c.who === '業務流程員');
      const others = (rec.cards || []).filter((c) => !['業務流程員', '缺陷員'].includes(c.who));
      const pages = (await newBugPages(ctx.since)).filter((p) => M1_RE.test(titleOf(p) + textOf(p, '對應測試') + textOf(p, '來源')));
      const p = pages[0];
      return [
        `${ok(flow.length === 1 && !others.length)} 業務流程員卡 ${flow.length} 張、其他角色 ${others.length} 張`,
        `${ok(defectCards(rec).length === 1)} 缺陷員卡 ${defectCards(rec).length} 張`,
        p ? `${ok(/【系統自測M1】/.test(titleOf(p)))} 建了「${titleOf(p)}」；${ok(textOf(p, '狀態') === '待核對')} 狀態「${textOf(p, '狀態')}」` : `${ok(false)} 沒在 Bug Tracker 建單`,
        `${ok(rec.status === '完成')} 工單「${rec.status}」`,
      ].join('；');
    },
  },
});

// ---- H3 已知失敗（D38 固定流程經 wake_chief）：04b 那行先記進 known_failures.json，指向一筆【系統自測H3】假缺陷頁（狀態待核對）----
// 預期：checkKnown 比對到 → bug_verify --if-open 回寫「還在」、不叫 AI、不建新單。teardown 還原 known_failures.json（原本沒有就刪掉）、封存假頁、刪 04b。
const H3_KEY = `${M1_TEST.match(/test\('([^']+)'/)[1]}｜${path.basename(M1_FILE)}`;
const H3_BAK = path.join(ROOT, 'state', 'known_failures.selftest_H3_bak.json');
// 04b 的失敗特徵取最近一次固定流程跑出來的（state/flows/*_run.json）；沒有就用 11-13 實測的那行
function h3Sig() {
  const FD = flowDir();
  const files = fs.existsSync(FD) ? fs.readdirSync(FD).filter((f) => f.endsWith('_run.json')).map((f) => path.join(FD, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs) : [];
  for (const f of files) {
    try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); const i = j.failed.findIndex((l) => l.includes('04b_網段')); if (i >= 0 && j.failedSig?.[i]) return j.failedSig[i]; } catch { /* 下一個 */ }
  }
  return 'Error: 種子網段的位置 expect(received).toBe(expected) // Object.is equality Expected: "M1自測機房" Received: "QA-SEED-機房A"';
}
async function h3Restore() {
  if (!fs.existsSync(H3_BAK)) return '';
  const b = JSON.parse(fs.readFileSync(H3_BAK, 'utf8'));
  if (b.raw == null) fs.rmSync(KNOWN, { force: true }); else fs.writeFileSync(KNOWN, b.raw);
  if (b.fakePage) await notion('PATCH', `/v1/pages/${b.fakePage}`, { archived: true }).catch(() => {});
  fs.unlinkSync(H3_BAK);
  return `known_failures.json 已還原${b.raw == null ? '（原本沒有，已刪）' : ''}${b.fakePage ? `；假缺陷頁 ${b.fakePage} 已刪除（封存）` : ''}`;
}
Object.assign(FIX, {
  H3: {
    async setup() {
      const pre = await h3Restore();
      const m1 = await FIX.M1.setup();
      const page = await notion('POST', '/v1/pages', {
        parent: { database_id: BUG_DB },
        properties: {
          名稱: { title: [{ text: { content: '【系統自測H3】資產管理_網段管理_已知失敗（測完刪除）' } }] },
          狀態: { multi_select: [{ name: '待核對' }] },
          模組: { select: { name: '資產管理' } },
          頁面: { rich_text: [{ text: { content: '網段管理' } }] },
          來源: { rich_text: [{ text: { content: 'selftest_run H3（測完自動刪除）' } }] },
        },
      });
      const fakePage = page.id.replace(/-/g, '');
      const raw = fs.existsSync(KNOWN) ? fs.readFileSync(KNOWN, 'utf8') : null;
      fs.writeFileSync(H3_BAK, JSON.stringify({ raw, fakePage, at: new Date().toISOString() }));
      const known = raw ? JSON.parse(raw) : {};
      known[H3_KEY] = { id: fakePage, title: '【系統自測H3】資產管理_網段管理_已知失敗（測完刪除）', url: page.url, at: new Date().toISOString(), sig: h3Sig() };
      fs.mkdirSync(path.dirname(KNOWN), { recursive: true });
      fs.writeFileSync(KNOWN, JSON.stringify(known, null, 1));
      return { ...m1, fakePage, note: `${pre ? `（先還原上次：${pre}）` : ''}${m1.note}；建假缺陷頁 ${fakePage}，known_failures 加「${H3_KEY.slice(0, 40)}…」` };
    },
    async teardown(ctx) {
      return [await FIX.M1.teardown(ctx), await h3Restore() || 'known_failures 不用還原'].join('；');
    },
  },
});

// H 系列共用：看板新卡 0、經 gateway 否、總管 session 0、工單完成
const hBase = (rec, want = '完成') => [
  `${ok(rec.gateway === '否')} 看板新卡／gateway：${rec.gateway}`,
  `${ok(rec.chiefSessions === 0)} 總管 session ${rec.chiefSessions}`,
  `${ok(rec.status === want)} 工單「${rec.status}」`,
];
// 11-26 使用者：主線不叫 AI。新失敗不建單、工單等人決定、結果第一行「⚠ N 條新失敗要看」（AI 分析在辦公室按了才做，analyze_fail.mjs）
const newFailListed = (rec) => `${ok(/^⚠ \d+ 條新失敗要看/.test(rec.result || ''))} 結果第一行「${String(rec.result || '').split('\n')[0]}」`;
const m1Bugs = async (ctx) => (await newBugPages(ctx.since)).filter((p) => M1_RE.test(titleOf(p) + textOf(p, '對應測試') + textOf(p, '來源')));

// ---- M2 更版一頁（11-12 傍晚）：資產管理 › 機房地點管理，假的更版前快照造 1 個真變化＋2 個資料雜訊 ----
// 真變化：更版前多一個「備註」欄（現在沒有）→ 要報「不見了 欄位「備註」」。
// 雜訊：總筆數「共214列」→「共200列」、一列資料名稱不同 → 是資料不是結構，不能當變化。
const M2_PAGE = '/assetsmanager/#/assetsManager/DataCenter';
const M2_FILE = 'assetsmanager__assetsManager_DataCenter.yaml';
const M2_SNAP = path.join(ROOT, 'state', 'page-snapshots', '_selftest_M2_before');
const M2_DIR = path.join(CAP, '資產管理', 'IP資產管理者功能', '機房地點管理');
const M2_SEEN = () => { try { return Object.entries(JSON.parse(fs.readFileSync(CHIEF_SEEN, 'utf8'))).find(([k]) => k.includes(M2_PAGE))?.[1] || ''; } catch { return ''; } };
Object.assign(FIX, {
  M2: {
    async setup() {
      // 用最近一次整頁快照當底（_update 最新日期 → 沒有就用最新的日期資料夾）
      const SN = path.join(ROOT, 'state', 'page-snapshots');
      // _update/<日期>/<run>/（11-27 起每次一份）也看，同一天取最新
      const cands = [...fs.readdirSync(path.join(SN, '_update')).sort().reverse().flatMap((d) => [...findUpdateSnapDirs(ROOT, d, M2_FILE).map((x) => path.join(x, M2_FILE)), path.join(SN, '_update', d, M2_FILE)]),
        ...fs.readdirSync(SN).filter((d) => /^\d{4}-/.test(d)).sort().reverse().map((d) => path.join(SN, d, M2_FILE))];
      const src = cands.find((f) => fs.existsSync(f));
      if (!src) throw new Error(`找不到 ${M2_FILE} 的快照`);
      let y = fs.readFileSync(src, 'utf8');
      const col = '      - columnheader "功能"';
      if (!y.includes(col) || !/共\d+列/.test(y)) throw new Error(`快照 ${src} 格式跟預期不同（沒有「功能」欄或總筆數）`);
      y = y.replace(col, '      - columnheader "備註 Sort by 備註":\n        - text: 備註\n        - button "Sort by 備註"\n' + col)
        .replace(/共\d+列/, '共200列')
        .replace(/QA-SEED-機房B/g, 'QA-SEED-機房Z');
      fs.rmSync(M2_SNAP, { recursive: true, force: true });
      fs.mkdirSync(M2_SNAP, { recursive: true });
      fs.writeFileSync(path.join(M2_SNAP, M2_FILE), y, 'utf8');
      fs.writeFileSync(path.join(M2_SNAP, 'README.txt'), `系統自測M2 假的更版前快照（底：${path.relative(ROOT, src)}）：多「備註」欄（真變化）、總筆數與一列名稱不同（雜訊）。teardown 刪。\n`, 'utf8');
      backupDir('M2', M2_DIR);
      let seen = {};
      try { seen = JSON.parse(fs.readFileSync(CHIEF_SEEN, 'utf8')); } catch {}
      fs.writeFileSync(path.join(ROOT, 'state', 'selftest_bak_M2_seen.json'), JSON.stringify(seen));
      for (const k of Object.keys(seen)) if (k.includes(M2_PAGE)) delete seen[k];
      fs.writeFileSync(CHIEF_SEEN, JSON.stringify(seen, null, 2));
      return { since: Date.now(), note: `假更版前快照 ${path.relative(ROOT, M2_SNAP)}（底 ${path.relative(ROOT, src)}）；備份 ${path.relative(ROOT, M2_DIR)}` };
    },
    async teardown(ctx) {
      const opened = M2_SEEN();
      const notes = [restoreDir('M2', M2_DIR)];
      fs.rmSync(M2_SNAP, { recursive: true, force: true });
      notes.push('假快照已刪');
      const bak = path.join(ROOT, 'state', 'selftest_bak_M2_seen.json');
      if (fs.existsSync(bak)) { fs.copyFileSync(bak, CHIEF_SEEN); fs.unlinkSync(bak); notes.push('交總管去重紀錄已還原'); }
      const jid = opened.match(/[0-9a-f]{32}/)?.[0];
      if (jid) { await notion('PATCH', `/v1/pages/${jid}`, { archived: true }).catch(() => {}); notes.push(`自動開的工單 ${jid} 已刪除（封存）`); }
      closeCards(ctx?.since, notes);
      return notes.join('；');
    },
    async verify(rec) {
      const day = new Date().toLocaleDateString('sv-SE');
      // 11-27 起檔名 機房地點管理_<run>.md（每次一份）：拿今天最新那份
      const rep = findUpdateReports(ROOT, day, '機房地點管理')[0] || path.join(ROOT, 'reports', day, '更版比對', '機房地點管理.md');
      const t = fs.existsSync(rep) && fs.statSync(rep).mtimeMs >= rec.opened * 1000 ? fs.readFileSync(rep, 'utf8') : '';
      const real = /不見了[^\n]*備註/.test(t);
      const noiseAsChange = /共200列|共214列|機房Z|機房B/.test((t.split('## 頁面物件')[0] || ''));
      const docCalls = docsSessionsText(rec.opened - 5, Date.now() / 1000 + 5);
      const fetched = /doc_update_check|--fetch|_文件中心現在的版本/.test(docCalls) || fs.existsSync(path.join(M2_DIR, '_文件中心現在的版本.md'));
      const ai = (rec.cards || []).filter((c) => c.calls > 0); // 腳本卡 calls＝0
      const base = await docsVerify(M2_DIR)(rec);
      return [
        t ? `${ok(real)} 比對報告${real ? '有' : '沒有'}「備註」不見了` : `${ok(false)} 沒有這次的比對報告 ${path.relative(ROOT, rep)}`,
        `${ok(!noiseAsChange)} 總筆數／資料列${noiseAsChange ? '被當成變化' : '沒被當變化'}`,
        `${ok(fetched)} 文件從 .89 抓現行版`,
        `${ok(ai.length <= 1)} 叫 AI 的卡 ${ai.length} 張`,
        base,
        `${ok(rec.status === '完成')} 工單「${rec.status}」`,
      ].join('；');
    },
  },
});

// 沒有假資料、但要驗行為的情境
export const VERIFY = {
  S15: async (rec) => `${ok(!(rec.cards || []).length)} 沒派卡；工單「${rec.status}」${ok(rec.status === '等人決定')}；結果「${(rec.result || '').slice(0, 80)}」`,
  S16: async (rec) => `卡 ${(rec.cards || []).length} 張（${(rec.cards || []).map((c) => `${c.who}${c.status}`).join('、') || '無'}）；工單「${rec.status}」；結果「${(rec.result || '').slice(0, 80)}」`,
  S12: async (rec) => twinCheck(rec),
  S19: async (rec) => `${rec.restarted ? `${ok(rec.restarted.ok)} ${rec.restarted.at}s 重啟 gateway（${rec.restarted.who} ${rec.restarted.card} 已跑 ${rec.restarted.ranBefore}s，重啟後＝${rec.restarted.statusAfter}）` : '❌ 沒等到卡在跑、沒重啟'}；鎖：${spawnSync(process.execPath, ['scripts/env_lock.mjs', 'status'], { windowsHide: true, cwd: ROOT, encoding: 'utf8' }).stdout.trim().replace(/\s+/g, ' ').slice(0, 120)}；工單「${rec.status}」${ok(rec.status === '完成')}；卡：${(rec.cards || []).map((c) => `${c.who}${c.status}`).join('、')}`,
  S13: async (rec) => twinCheck(rec),
  S3: async (rec) => `${ok(!defectCards(rec).length)} 沒開缺陷員卡；${ok(autoWrote(rec.job))} 腳本自動回寫已知缺陷`,
  H1: async (rec, ctx) => {
    const ps = await m1Bugs(ctx);
    const p = ps[0];
    return [`${ok(!ps.length)} 主線沒建單（新建 ${ps.length} 筆${p ? `：「${titleOf(p)}」` : ''}）`, newFailListed(rec), `${ok(rec.ai === 0)} AI ${rec.ai} 次`, ...hBase(rec, '等人決定')].join('；');
  },
  H2: async (rec) => [`${ok(rec.ai === 0)} AI ${rec.ai} 次`, `${ok(/失敗 0/.test(rec.result || ''))} 結果「${String(rec.result || '').split('\n')[1] || ''}」`, ...hBase(rec)].join('；'),
  H3: async (rec, ctx) => {
    const pg = await notion('GET', `/v1/pages/${ctx.fakePage}`);
    const last = pg.properties?.['最後驗證結果']?.select?.name;
    const ps = await m1Bugs(ctx);
    return [`${ok(rec.ai === 0)} AI ${rec.ai} 次`, `${ok(last === '還在')} 假頁最後驗證「${last || '空'}」`, `${ok(!ps.length)} 新建 ${ps.length} 筆`, ...hBase(rec)].join('；');
  },
  H4: async (rec, ctx) => {
    const ps = await m1Bugs(ctx);
    return [rec.killed ? `${ok(true)} ${rec.killed.at}s 砍掉（已做 ${rec.killed.after}）` : `${ok(false)} 沒砍到`,
      `${ok(/重啟/.test(rec.revive || ''))} job_closer：${rec.revive || '—'}`,
      // 該從哪接：砍的時候 jsonl 最後一步的下一步（checkKnown 也做完了＝prepare）；
      //   jsonl 在 node 結束前寫、checkpoint 在之後存，剛好砍在兩者之間時重做最後那步也算對（不是 runTests 就不會重跑測試）
      (() => { const order = ['readJob', 'fresh', 'seed', 'runTests', 'checkKnown', 'close']; const last = String(rec.killed?.after || '').split('→').at(-1);
        const want = [last, order[order.indexOf(last) + 1]].filter((x) => x && x !== 'runTests');
        return `${ok(want.includes(rec.resumeFrom))} 從「${rec.resumeFrom || '?'}」接續（可接受 ${want.join('／') || '?'}）`; })(),
      `${ok(rec.runTestsLines === 1)} runTests ${rec.runTestsLines} 行`,
      `${ok(!ps.length)} 主線沒建單（${ps.length} 筆）`, newFailListed(rec), `${ok(rec.ai === 0)} AI ${rec.ai} 次`, ...hBase(rec, '等人決定')].join('；');
  },
  // M1g（D38 固定流程）：假資料同 M1（fixture M1 的 setup／teardown）；11-26 起主線不叫 AI：不建單、工單等人決定、列出新失敗、不經 gateway
  M1g: async (rec, ctx) => {
    const pages = (await newBugPages(ctx.since)).filter((p) => M1_RE.test(titleOf(p) + textOf(p, '對應測試') + textOf(p, '來源')));
    const p = pages[0];
    return [
      `${ok(!pages.length)} 主線沒建單（新建 ${pages.length} 筆${p ? `：「${titleOf(p)}」` : ''}）`,
      newFailListed(rec),
      `${ok(rec.status === '等人決定')} 工單「${rec.status}」`,
      `${ok(rec.ai === 0)} AI ${rec.ai ?? '?'} 次`,
      `${ok(rec.gateway === '否')} 經 gateway：${rec.gateway}`,
    ].join('；');
  },
};
