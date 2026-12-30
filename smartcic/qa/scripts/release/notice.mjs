// 「有新版」亮燈（12-29 使用者：最簡單就是等前端那份 Notion）：「前端部屬log」最新的打包時間，比上次按「這版測過了」晚就亮，按了就熄。
import { notionDb } from '../lib/notion_dbs.mjs';

/** packedAt＝Notion 最新的打包時間；since＝上次測過的時間 */
export const lit = (packedAt, since) => !!packedAt && packedAt > (since || '');

export async function latestPack({ env = process.env, fetchFn = fetch } = {}) {
  const r = await fetchFn(`${env.NOTION_API_BASE || 'https://api.notion.com'}/v1/databases/${await notionDb('FRONTEND_DEPLOY_DB', { env, fetchFn })}/query`, { method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${env.NOTION_TOKEN || ''}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
    body: JSON.stringify({ filter: { property: '打包時間', date: { is_not_empty: true } }, sorts: [{ property: '打包時間', direction: 'descending' }], page_size: 1 }) });
  if (r.status === 404) throw new Error('Notion「前端部屬log」還沒分享給這台用的連線');
  if (!r.ok) throw new Error(`Notion 回 ${r.status}`);
  const p = (await r.json()).results[0]?.properties;
  return p ? { 版本: (p.版本?.title || []).map((t) => t.plain_text).join(''), 時間: new Date(p.打包時間.date.start).toISOString() } : null;
}

export async function notice(since, deps) {
  try { const n = await latestPack(deps); return { ...n, 亮: lit(n?.時間, since) }; } catch (e) { return { 亮: false, error: e.message }; }
}
