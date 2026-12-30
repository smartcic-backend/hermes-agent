// 在組織的 Notion 建 QA 用的兩張表（12-30 使用者：私人的 Notion 換成組織的；表在組織建空白頁、整合連到那頁後由這支建）。
//   node scripts/notion/org_setup.mjs --parent=<組織空白頁的網址或 id> [--only=BUG_TRACKER_DB,BACKEND_BUG_DB,FRONTEND_DEPLOY_DB]
//   → 那頁底下建「QA 缺陷」（內部，前後端同一張、用「前後端」欄篩）、「後端缺陷（QA 回報）」（跟後端共用）、「前端部屬log」（前端開發填）；
//   已經有同名的表就不重建。--only 只建列出的（一張表一頁時用）。
//   建好不用設 id：程式用表所在的「頁名」找（lib/notion_dbs.mjs：總表、後端缺陷、前端部屬log），一頁放一張。
// 只建程式有在用的欄位（12-30 使用者：優先、來源、環境、提出角色、下一步沒人維護，不要）。
// 共用表的「狀態」用單選、「編號」用數字（backend_send 送的時候給號）：Notion API 建不了狀態欄的選項、也建不了自動編號。
// 用 .env 的 NOTION_TOKEN（組織的整合）；NOTION_API_BASE 換 API 位址（測試用）。
// 結束碼：0 成功；2 參數不對；3 讀不到那頁（整合沒連到）；1 Notion 失敗。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { SIDES, TO_BACKEND, SENT_BACKEND, TO_ISSUE, NOT_BUG, IMPROVE } from '../lib/known_failures.mjs';

loadEnv();
const BASE = () => process.env.NOTION_API_BASE || 'https://api.notion.com';
const MODULES = ['資產管理', 'IPAM固網管理', 'IPAM行動網路管理', 'IPAM共通', '資產組態與風險', '弱點管理', 'FW規則檢視', 'RAS連線查閱', '系統設定'];
const TYPES = ['功能邏輯', '輸入驗證', '資安', '權限', '顯示/文字', '匯入匯出', '效能', '優化', '畫面'];
const opts = (names) => ({ options: names.map((name) => ({ name })) });
const text = { rich_text: {} };
export const BOARD = ['待處理', '處理中', 'Done(Testing)', '問題修正', 'QC完成', '不修'];

export const TABLES = {
  BUG_TRACKER_DB: { title: 'QA 缺陷', description: 'QA 的缺陷（前端、後端同一張，用「前後端」篩）。前端走 GitHub issue；後端按「送給後端」才寫進「後端缺陷（QA 回報）」。欄位多半是程式寫的。', properties: {
    名稱: { title: {} },
    狀態: { multi_select: opts(['待核對', '已核對', IMPROVE, NOT_BUG, TO_ISSUE, '已發 issue', TO_BACKEND, SENT_BACKEND, '結案']) },
    前後端: { select: opts(SIDES) },
    模組: { select: opts(MODULES) },
    頁面: text, 類型: { multi_select: opts(TYPES) }, 核對結果: text, 發現日期: { date: {} },
    對應測試: text, 失敗特徵: text, 重測方式: text, 'trace 資料夾': text,
    最後驗證結果: { select: opts(['還在', '已修好', '這輪沒測到', '優化']) }, 最後驗證日期: { date: {} },
    'issue 號碼': { number: {} }, 後端編號: { number: {} },
  } },
  BACKEND_BUG_DB: { title: '後端缺陷（QA 回報）', description: 'QA 確認過的後端問題，跟後端共用。內文寫問題、重現步驟、預期、實際、原因、截圖。後端修好部署後把狀態改成 Done(Testing)，QA 重測：還在改問題修正、修好改 QC完成。', properties: {
    名稱: { title: {} }, 編號: { number: {} }, 狀態: { select: opts(BOARD) },
    模組: { select: opts(MODULES) }, 頁面: text, API: text, 負責人: { people: {} }, 回報日期: { date: {} },
  } },
  // release/notice.mjs 讀「版本」「打包時間」；欄位照私人那張搬
  FRONTEND_DEPLOY_DB: { title: '前端部屬log', description: '開發每次部署完，只要新增一列並填「打包時間」。變更內容與影響頁面從上一次打包時間之後的 commit 自動填入。', properties: {
    版本: { title: {} }, 打包時間: { date: {} }, 變更內容: text, 影響頁面: text,
  } },
};

class Fail extends Error { constructor(msg, code = 1) { super(msg); this.code = code; } }
async function api(method, url, body) {
  const r = await fetch(`${BASE()}${url}`, { method, body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' } });
  const j = await r.json().catch(() => ({}));
  if (r.status === 404) throw new Fail(`讀不到（${url}）：這頁要在「⋯ → Connections」加入組織的整合`, 3);
  if (!r.ok) throw new Fail(`Notion ${method} ${url} 回 ${r.status}：${j.message || ''}`);
  return j;
}
const hex = (s) => String(s || '').replace(/-/g, '').match(/[0-9a-f]{32}(?=[^0-9a-f]*$)/i)?.[0] || '';

export async function setup(parent, only = Object.keys(TABLES)) {
  await api('GET', `/v1/pages/${parent}`); // 先確定整合連到這頁
  const have = new Map();
  let cursor;
  do {
    const r = await api('GET', `/v1/blocks/${parent}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
    for (const b of r.results || []) if (b.type === 'child_database') have.set(b.child_database.title, b.id.replace(/-/g, ''));
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  const out = {};
  for (const [env, t] of Object.entries(TABLES).filter(([k]) => only.includes(k))) {
    if (have.has(t.title)) { out[env] = { id: have.get(t.title), made: false }; continue; }
    const db = await api('POST', '/v1/databases', { parent: { type: 'page_id', page_id: parent }, title: [{ text: { content: t.title } }],
      description: [{ text: { content: t.description } }], properties: t.properties });
    out[env] = { id: db.id.replace(/-/g, ''), made: true, url: db.url };
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argOf = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const parent = hex(argOf('parent'));
  const only = argOf('only')?.split(',').map((x) => x.trim()).filter(Boolean) || Object.keys(TABLES);
  (async () => {
    if (!parent) throw new Fail('用法：node scripts/notion/org_setup.mjs --parent=<組織空白頁的網址或 id>', 2);
    const bad = only.filter((k) => !TABLES[k]);
    if (bad.length) throw new Fail(`--only 不認得：${bad.join(', ')}（可用 ${Object.keys(TABLES).join(', ')}）`, 2);
    if (!process.env.NOTION_TOKEN) throw new Fail('.env 沒有 NOTION_TOKEN（組織的整合）', 2);
    const r = await setup(parent, only);
    for (const [env, x] of Object.entries(r)) console.log(`${x.made ? '建好' : '已經有'}「${TABLES[env].title}」${x.url || ''}`);
    console.log('\n不用設 id：程式用頁名找（總表、後端缺陷、前端部屬log）。頁名別改、一頁只放一張表。');
  })().catch((e) => { console.error(`[org_setup] ${e.message}`); process.exitCode = e.code || 1; });
}
