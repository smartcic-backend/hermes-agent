// 舊的私人 Bug Tracker → 組織的「總表」（12-30 使用者：Notion 換到組織；整張照搬，只拿掉沒人維護的欄位）。
//   node scripts/notion/migrate_bugs.mjs plan --from=<舊表網址或 id>   → 列出要搬的，寫進 state/migrate_bugs_plan.json，不寫 Notion
//   node scripts/notion/migrate_bugs.mjs run                           → 照那份清單搬
// 讀舊表用 OLD_NOTION_TOKEN／OLD_NOTION（私人工作區的整合），寫新表用 NOTION_TOKEN；新表用頁名找（lib/notion_dbs.mjs）。
// 舊表不改不刪。新表已有同名稱的那筆就跳過，所以中斷了可以再跑。
// 沒人維護的欄位不帶（優先、來源、環境、提出角色、下一步、影響操作說明、相關工單）；內文照搬、截圖重新上傳。
// 測試用：NOTION_API_BASE（假 Notion，舊新同一個）、BUG_TRACKER_DB、MIGRATE_PLAN（清單放哪）。
// 結束碼：0 成功；2 參數不對／沒清單；1 Notion 失敗。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { paths } from '../lib/paths.mjs';
import { notionDb } from '../lib/notion_dbs.mjs';

loadEnv();
// 舊 token 的名字：OLD_NOTION_TOKEN 或 OLD_NOTION（12-30 使用者在 Keys 頁設的是後者）
process.env.OLD_NOTION_TOKEN ||= process.env.OLD_NOTION || '';
const BASE = () => process.env.NOTION_API_BASE || 'https://api.notion.com';
const PLAN = () => process.env.MIGRATE_PLAN || path.join(paths.state(), 'migrate_bugs_plan.json');
class Fail extends Error { constructor(msg, code = 1) { super(msg); this.code = code; } }

const client = (tokenName) => {
  const H = () => ({ Authorization: `Bearer ${process.env[tokenName] || ''}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' });
  const api = async (method, url, body) => {
    const r = await fetch(`${BASE()}${url}`, { method, headers: H(), body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Fail(`Notion（${tokenName}）${method} ${url} 回 ${r.status}：${j.message || ''}`);
    return j;
  };
  return { api, H };
};
const OLD = client('OLD_NOTION_TOKEN');
const NEW = client('NOTION_TOKEN');

const plain = (v) => (v?.title || v?.rich_text || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('');
const names = (v) => (v?.multi_select || []).map((x) => x.name);
const hex = (s) => String(s || '').replace(/-/g, '').match(/[0-9a-f]{32}(?=[^0-9a-f]*$)/i)?.[0] || '';

const rt = (s) => ({ rich_text: (String(s || '').match(/[\s\S]{1,2000}/g) || []).map((c) => ({ text: { content: c } })) });
/** 舊表的欄位 → 新表的欄位（空的不帶） */
export function propsOf(P) {
  const out = { 名稱: { title: [{ text: { content: plain(P['名稱']).slice(0, 2000) } }] } };
  const sel = (k) => P[k]?.select?.name && (out[k] = { select: { name: P[k].select.name } });
  const multi = (k) => names(P[k]).length && (out[k] = { multi_select: names(P[k]).map((name) => ({ name })) });
  const text = (k) => plain(P[k]).trim() && (out[k] = rt(plain(P[k])));
  const date = (k) => P[k]?.date?.start && (out[k] = { date: { start: P[k].date.start } });
  const num = (k) => typeof P[k]?.number === 'number' && (out[k] = { number: P[k].number });
  multi('狀態'); sel('前後端'); sel('模組'); text('頁面'); multi('類型'); text('核對結果'); date('發現日期');
  text('對應測試'); text('失敗特徵'); text('重測方式'); text('trace 資料夾');
  sel('最後驗證結果'); date('最後驗證日期'); num('issue 號碼'); num('後端編號');
  return out;
}

async function allRows(api, db) {
  const out = [];
  let cursor;
  do {
    const r = await api('POST', `/v1/databases/${db}/query`, { start_cursor: cursor, page_size: 100 });
    out.push(...(r.results || []));
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out.filter((p) => !p.archived && !p.in_trash);
}

export async function plan(from) {
  const rows = await allRows(OLD.api, from);
  const move = rows.map((p) => ({ id: hex(p.id), 名稱: plain(p.properties?.['名稱']), 狀態: names(p.properties?.['狀態']), 前後端: p.properties?.['前後端']?.select?.name || '', issue: p.properties?.['issue 號碼']?.number || 0 }));
  const out = { from, at: new Date().toISOString(), move };
  fs.mkdirSync(path.dirname(PLAN()), { recursive: true });
  fs.writeFileSync(PLAN(), JSON.stringify(out, null, 2));
  return out;
}

// 內文：文字類區塊照搬（只留文字），截圖下載再上傳；其他區塊（表格、嵌入…）變一行說明
const TEXT_BLOCKS = ['paragraph', 'heading_1', 'heading_2', 'heading_3', 'bulleted_list_item', 'numbered_list_item', 'quote', 'callout', 'to_do', 'code'];
async function reupload(url, i) {
  const r = await fetch(url);
  if (!r.ok) throw new Fail(`下載第 ${i + 1} 張截圖失敗（${r.status}）`);
  const type = (r.headers.get('content-type') || 'image/png').split(';')[0];
  const name = `截圖${i + 1}.${/jpe?g/.test(type) ? 'jpg' : 'png'}`;
  const up = await NEW.api('POST', '/v1/file_uploads', { mode: 'single_part', filename: name, content_type: type });
  const fd = new FormData();
  fd.append('file', new Blob([Buffer.from(await r.arrayBuffer())], { type }), name);
  const { 'Content-Type': _, ...h } = NEW.H();
  const s = await fetch(`${BASE()}/v1/file_uploads/${up.id}/send`, { method: 'POST', headers: h, body: fd });
  if (!s.ok) throw new Fail(`上傳第 ${i + 1} 張截圖回 ${s.status}`);
  return up.id;
}
async function bodyBlocks(id) {
  const out = [];
  let cursor, shot = 0;
  do {
    const r = await OLD.api('GET', `/v1/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
    for (const b of r.results || []) {
      const v = b[b.type] || {};
      if (b.type === 'image') {
        const url = v.type === 'external' ? v.external?.url : v.file?.url;
        if (!url) continue;
        out.push(v.type === 'external' ? { type: 'image', image: { type: 'external', external: { url } } }
          : { type: 'image', image: { type: 'file_upload', file_upload: { id: await reupload(url, shot++) } } });
      } else if (b.type === 'divider') out.push({ type: 'divider', divider: {} });
      else if (TEXT_BLOCKS.includes(b.type)) {
        const t = (v.rich_text || []).map((x) => x.plain_text).join('');
        if (!t.trim()) continue;
        out.push(b.type === 'code' ? { type: 'code', code: { ...rt(t), language: v.language || 'plain text' } }
          : b.type === 'to_do' ? { type: 'to_do', to_do: { ...rt(t), checked: !!v.checked } } : { type: b.type, [b.type]: rt(t) });
      } else out.push({ type: 'paragraph', paragraph: rt(`（舊表這裡有一個「${b.type}」區塊沒搬，要看去舊表）`) });
    }
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out;
}

export async function run() {
  if (!fs.existsSync(PLAN())) throw new Fail('還沒有清單：先跑 plan --from=<舊表>，看過再 run', 2);
  const { move } = JSON.parse(fs.readFileSync(PLAN(), 'utf8'));
  const db = await notionDb('BUG_TRACKER_DB');
  const have = new Set((await allRows(NEW.api, db)).map((p) => plain(p.properties?.['名稱'])));
  const done = [], skipped = [];
  for (const m of move) {
    if (have.has(m.名稱)) { skipped.push(m.名稱); continue; }
    const p = await OLD.api('GET', `/v1/pages/${m.id}`);
    const children = await bodyBlocks(m.id);
    await NEW.api('POST', '/v1/pages', { parent: { database_id: db }, properties: propsOf(p.properties || {}), children: children.slice(0, 100) });
    have.add(m.名稱);
    done.push(m.名稱);
    console.log(`搬好：${m.名稱}`);
  }
  return { done, skipped };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const from = hex(rest.find((a) => a.startsWith('--from='))?.slice(7));
  (async () => {
    if (cmd === 'plan') {
      if (!from) throw new Fail('用法：node scripts/notion/migrate_bugs.mjs plan --from=<舊表網址或 id>', 2);
      if (!process.env.OLD_NOTION_TOKEN) throw new Fail('沒有 OLD_NOTION_TOKEN（私人工作區的整合，讀舊表用）', 2);
      const r = await plan(from);
      console.log(`要搬 ${r.move.length} 筆（清單：${PLAN()}）\n`);
      for (const m of r.move) console.log(`搬　${m.名稱}　［${m.狀態.join('、') || '空'}］${m.前後端 ? `　${m.前後端}` : ''}${m.issue ? `　#${m.issue}` : ''}`);
    } else if (cmd === 'run') {
      if (!process.env.OLD_NOTION_TOKEN || !process.env.NOTION_TOKEN) throw new Fail('OLD_NOTION_TOKEN（讀舊表）和 NOTION_TOKEN（寫總表）都要有', 2);
      const r = await run();
      console.log(`\n完成：搬了 ${r.done.length} 筆${r.skipped.length ? `，總表已有同名稱跳過 ${r.skipped.length} 筆` : ''}`);
    } else throw new Fail('用法：plan --from=<舊表> ｜ run', 2);
  })().catch((e) => { console.error(`[migrate_bugs] ${e.message}`); process.exitCode = e.code || 1; });
}
