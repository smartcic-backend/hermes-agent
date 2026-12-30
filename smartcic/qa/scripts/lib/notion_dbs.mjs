// QA 用的 Notion 表：程式用「頁名」去找，不寫死 id（12-30 使用者：換工作區、換 token 都不用再去設 id）。
// 表放在普通頁裡（一頁一張表），名字以頁為準：找那個名字的頁，再拿頁裡的那張表；表自己叫什麼不管。
//   const id = await notionDb('BUG_TRACKER_DB');
// 只要 NOTION_TOKEN 的整合連得到那頁就找得到；環境變數有給 id 就用它（測試、要指定別張的時候）。
// 同一個程式只找一次；同名的頁裡有表的有兩頁就報錯，不猜（同名但沒有表的頁不算）。
export const PAGES = {
  BUG_TRACKER_DB: '總表',
  BACKEND_BUG_DB: '後端缺陷',
  FRONTEND_DEPLOY_DB: '前端部屬log',
};

const memo = new Map();
const plain = (rt) => (rt || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('').trim();
const titleOf = (p) => plain(Object.values(p.properties || {}).find((x) => x.type === 'title')?.title);

async function find(name, env, fetchFn) {
  const call = async (method, url, body) => {
    const r = await fetchFn(`${env.NOTION_API_BASE || 'https://api.notion.com'}${url}`, { method, signal: AbortSignal.timeout(15000), body: body && JSON.stringify(body),
      headers: { Authorization: `Bearer ${env.NOTION_TOKEN || ''}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Notion 找「${name}」回 ${r.status}：${j.message || ''}`);
    return j;
  };
  const pages = ((await call('POST', '/v1/search', { query: name, filter: { property: 'object', value: 'page' }, page_size: 100 })).results || [])
    .filter((p) => !p.archived && !p.in_trash && titleOf(p) === name);
  const hit = [];
  for (const p of pages) {
    const kids = (await call('GET', `/v1/blocks/${p.id}/children?page_size=100`)).results || [];
    const dbs = kids.filter((b) => b.type === 'child_database');
    if (dbs.length > 1) throw new Error(`「${name}」那頁有 ${dbs.length} 張表，不知道用哪張（${p.url}）：一頁只放一張`);
    if (dbs.length) hit.push({ id: dbs[0].id.replace(/-/g, ''), page: p.url });
  }
  if (!hit.length) throw new Error(`Notion 找不到「${name}」這頁裡的表：那頁要在「⋯ → Connections」加入 NOTION_TOKEN 那個整合`);
  if (hit.length > 1) throw new Error(`Notion 有 ${hit.length} 頁「${name}」裡面都有表，不知道用哪張：${hit.map((h) => h.page).join('、')}（刪掉多的或改名）`);
  return { id: hit[0].id, url: `https://app.notion.com/p/${hit[0].id}` };
}

/** 回 { id, url } */
export function notionDbInfo(key, { env = process.env, fetchFn = fetch } = {}) {
  if (!PAGES[key]) throw new Error(`沒有這張表：${key}`);
  const given = env[key];
  if (given) return Promise.resolve({ id: given, url: `https://app.notion.com/p/${given.replace(/-/g, '')}` });
  if (env !== process.env) return find(PAGES[key], env, fetchFn);
  if (!memo.has(key)) memo.set(key, find(PAGES[key], env, fetchFn).catch((e) => { memo.delete(key); throw e; }));
  return memo.get(key);
}

export const notionDb = async (key, deps) => (await notionDbInfo(key, deps)).id;
