// 後端缺陷送到跟後端共用的表（12-30 使用者）：跟發 issue 一樣要人確定——人在辦公室「待處理」看過草稿、按「送給後端」才送。
//   內部缺陷表「QA 缺陷」是我們的，前後端放同一張、用「前後端」欄篩；共用表「後端缺陷（QA 回報）」是給後端看、後端改狀態的（兩張都用所在的頁名找，lib/notion_dbs.mjs）。
//
//   node scripts/notion/backend_send.mjs draft --id=<內部缺陷 id>   一行 JSON：{ title, api, sections: [{ h, lines }], images, 已送 }
//   node scripts/notion/backend_send.mjs send --id=<內部缺陷 id>    共用表建一筆（內文＝問題／重現步驟／預期／實際／原因／截圖）
//                                                                  → 內部那筆狀態「待送後端」換「已送後端」、記「後端編號」
//
// 不重送：內部已有後端編號就回那筆；共用表已有同名稱（去空白標點）就連那筆、不再建。
// 截圖：內部頁的 Notion 圖片網址約 1 小時就過期 → 下載後用 Notion 檔案上傳重傳進共用表那頁。
// 內文格式跟 issue 同一套（bug_issue.mjs parseDetail），不放對應測試、trace、內部 Notion 連結。
// 測試用環境變數：NOTION_API_BASE（假 Notion）、BUG_TRACKER_DB、BACKEND_BUG_DB（直接給 id，不用頁名找）。
// 結束碼：0 成功；2 參數不對、找不到共用表；3 找不到；4 狀態不對（不是後端、不是待送後端）；1 Notion 失敗。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { SENT_BACKEND, TO_BACKEND } from '../lib/known_failures.mjs';
import { bodyOf, parseDetail, sameTitle } from '../github/bug_issue.mjs';
import { notionDb } from '../lib/notion_dbs.mjs';
import { bugTraceFiles } from '../lib/trace_store.mjs';

loadEnv();
const BASE = () => process.env.NOTION_API_BASE || 'https://api.notion.com';
const BUG_DB = () => notionDb('BUG_TRACKER_DB');
const SHARED_DB = () => notionDb('BACKEND_BUG_DB');
export const NO_FIELD = '後端編號';

class Fail extends Error { constructor(msg, code = 1) { super(msg); this.code = code; } }
const H = () => ({ Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' });
async function api(method, url, body) {
  const r = await fetch(`${BASE()}${url}`, { method, headers: H(), body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 404) throw new Fail(`Notion 找不到（${url}）：表沒分享給這個整合、或 id 不對`, 3);
  if (!r.ok) throw new Fail(`Notion ${method} ${url} 回 ${r.status}：${j.message || ''}`);
  return j;
}
const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('');
const tags = (p) => (p?.multi_select || []).map((x) => x.name);
const rich = (s) => ({ rich_text: s ? [{ text: { content: String(s).slice(0, 2000) } }] : [] });

/** 共用表的名稱：「模組 › 頁面：問題」（內部是「模組_頁面_問題」） */
export function sharedTitle(P) {
  const parts = plain(P['名稱']).split('_');
  const problem = (parts.length >= 3 ? parts.slice(2).join('_') : plain(P['名稱'])).trim();
  const where = [P['模組']?.select?.name, plain(P['頁面'])].filter(Boolean).join(' › ') || parts.slice(0, 2).join(' › ');
  return `${where}：${problem}`;
}
/** 核對結果裡第一個 API（「POST /api/…」或「/api/…」） */
export const apiOf = (text) => String(text || '').match(/\b(?:GET|POST|PUT|PATCH|DELETE)\s+\/[^\s，。；、）)]+/)?.[0] || String(text || '').match(/\/api\/[^\s，。；、）)]+/)?.[0] || '';

/** 內文段落（跟 issue 同一套）：[{ h, lines, numbered }] */
// hasTrace：這筆在 QA 這台有 trace（state/traces/<id>，lib/trace_store.mjs）
export function sectionsOf(P, extraText = '', hasTrace = false) {
  const d = parseDetail(plain(P['核對結果']).trim());
  return [
    { h: '問題', lines: [sharedTitle(P)] },
    { h: '重現步驟', lines: d.步驟, numbered: true },
    { h: '預期', lines: [d.預期] },
    { h: '實際', lines: [d.實際, d.對照 && `（對照：${d.對照}）`] },
    { h: '原因', lines: [d.原因 || '未判斷'] },
    { h: '補充', lines: [...d.其他, extraText.trim()] },
    // trace 太大不放 Notion，只存在 QA 那台（12-30 使用者）
    { h: 'Trace', lines: [hasTrace && 'QA 這邊有 Playwright trace（每一步的畫面、網路請求、錯誤），要的話跟 QA 拿'] },
  ].map((s) => ({ ...s, lines: s.lines.filter(Boolean) })).filter((s) => s.lines.length);
}

const pageId = (s) => String(s || '').replace(/-/g, '').match(/[0-9a-f]{32}(?=[^0-9a-f]*$)/i)?.[0] || '';

async function load(id) {
  const p = await api('GET', `/v1/pages/${id}`);
  return { p, P: p.properties || {}, st: tags(p.properties?.['狀態']) };
}

export async function draft(id) {
  const { P } = await load(id);
  const body = await bodyOf(id);
  return { title: sharedTitle(P), api: apiOf(plain(P['核對結果'])), sections: sectionsOf(P, body.text, bugTraceFiles(id).length > 0), images: body.images, 已送: P[NO_FIELD]?.number || 0, 前後端: P['前後端']?.select?.name || '' };
}

// 截圖：下載 Notion 暫時網址 → 檔案上傳 → 回 file_upload id
async function reupload(url, i) {
  const r = await fetch(url);
  if (!r.ok) throw new Fail(`下載第 ${i + 1} 張截圖失敗（${r.status}）`);
  const type = (r.headers.get('content-type') || 'image/png').split(';')[0];
  const name = `截圖${i + 1}.${/jpe?g/.test(type) ? 'jpg' : 'png'}`;
  const up = await api('POST', '/v1/file_uploads', { mode: 'single_part', filename: name, content_type: type });
  const fd = new FormData();
  fd.append('file', new Blob([Buffer.from(await r.arrayBuffer())], { type }), name);
  const { 'Content-Type': _, ...h } = H();
  const s = await fetch(`${BASE()}/v1/file_uploads/${up.id}/send`, { method: 'POST', headers: h, body: fd });
  if (!s.ok) throw new Fail(`上傳第 ${i + 1} 張截圖回 ${s.status}`);
  return up.id;
}

const blocksOf = (sections) => sections.flatMap((s) => [
  { type: 'heading_2', heading_2: rich(s.h) },
  ...s.lines.map((t) => (s.numbered ? { type: 'numbered_list_item', numbered_list_item: rich(t) } : { type: 'paragraph', paragraph: rich(t) })),
]);
// 共用表的「編號」是數字欄、這裡給號（org_setup：Notion API 建不了自動編號）；手建的表若是自動編號也讀得到
const numOf = (page) => page?.properties?.['編號']?.number || page?.properties?.['編號']?.unique_id?.number || 0;
async function nextNo() {
  const r = await api('POST', `/v1/databases/${await SHARED_DB()}/query`, { sorts: [{ property: '編號', direction: 'descending' }], page_size: 1 });
  return (numOf(r.results?.[0]) || 0) + 1;
}

async function findSame(title) {
  const r = await api('POST', `/v1/databases/${await SHARED_DB()}/query`, { sorts: [{ timestamp: 'created_time', direction: 'descending' }], page_size: 100 });
  return (r.results || []).find((x) => !x.archived && sameTitle(plain(x.properties?.['名稱']), title));
}

export async function send(id) {
  await SHARED_DB().catch((e) => { throw new Fail(`${e.message}，不送`, 2); });
  const { P, st } = await load(id);
  if (P['前後端']?.select?.name !== '後端') throw new Fail('這筆「前後端」不是後端，不送共用表（前端走 GitHub issue）', 4);
  const had = P[NO_FIELD]?.number;
  if (had) return { id, no: had, how: '已經送過' };
  if (!st.includes(TO_BACKEND)) throw new Fail(`這筆不是「${TO_BACKEND}」（現在：${st.join('、') || '空'}）`, 4);
  const title = sharedTitle(P);
  let page = await findSame(title), how = '共用表已有同名稱，連那筆';
  if (!page) {
    const body = await bodyOf(id);
    const shots = [];
    for (const [i, u] of body.images.entries()) shots.push(await reupload(u, i));
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
    const api_ = apiOf(plain(P['核對結果']));
    const no = await nextNo();
    page = await api('POST', '/v1/pages', {
      parent: { database_id: await SHARED_DB() },
      properties: {
        名稱: { title: [{ text: { content: title.slice(0, 2000) } }] },
        編號: { number: no },
        狀態: { select: { name: '待處理' } },
        ...(P['模組']?.select?.name ? { 模組: { select: { name: P['模組'].select.name } } } : {}),
        頁面: rich(plain(P['頁面'])),
        ...(api_ ? { API: rich(api_) } : {}),
        回報日期: { date: { start: today } },
      },
      children: [...blocksOf(sectionsOf(P, body.text, bugTraceFiles(id).length > 0)), { type: 'heading_2', heading_2: rich('截圖') },
        ...(shots.length ? shots.map((u) => ({ type: 'image', image: { type: 'file_upload', file_upload: { id: u } } })) : [{ type: 'paragraph', paragraph: rich('無') }])],
    });
    how = `已送（截圖 ${shots.length} 張）`;
    page = { ...page, properties: { ...page.properties, 編號: { number: no } } };
  }
  const no = numOf(page);
  const next = [...st.filter((x) => x !== TO_BACKEND), ...(st.includes(SENT_BACKEND) ? [] : [SENT_BACKEND])];
  await api('PATCH', `/v1/pages/${id}`, { properties: { 狀態: { multi_select: next.map((name) => ({ name })) }, ...(no ? { [NO_FIELD]: { number: no } } : {}) } });
  return { id, no, url: page.url, how };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const id = pageId(rest.find((a) => a.startsWith('--id='))?.slice(5));
  const out = (o) => console.log(JSON.stringify(o));
  (async () => {
    if (!['draft', 'send'].includes(cmd) || !id) throw new Fail('用法：node scripts/notion/backend_send.mjs draft|send --id=<內部缺陷 id>', 2);
    if (!process.env.NOTION_TOKEN) throw new Fail('.env 沒有 NOTION_TOKEN', 2);
    out({ ok: true, ...(cmd === 'draft' ? await draft(id) : await send(id)) });
  })().catch((e) => { out({ ok: false, error: String(e.message || e).split('\n')[0] }); process.exitCode = e.code || 1; });
}
