// 問題卡：平台要人回答的事統一開成一張卡，放在 Notion「問題卡」表（決策 D26、契約 專案管理/契約_問題卡.md）。
// 人在 Notion 填「答案」、把狀態改「已回答」；AI 用 list 讀回來。同一件事還在等回覆時不重複開卡。
//
//   node scripts/jobs/question_card.mjs open --type=判斷 --question="..." --why="..." --blocks="..." \
//        --options="確認是缺陷|測試寫錯|待問開發" --fallback="..." --who=使用者 --module=資產管理 --page=IP配發申請 [--key=...] [--role=業務流程員]
//   node scripts/jobs/question_card.mjs list [--status=等回覆|已回答|不用了|all] [--who=開發] [--json]
//   node scripts/jobs/question_card.mjs answer --id=QC-3 --choice="確認是缺陷" [--note="..."]
//   node scripts/jobs/question_card.mjs close --id=QC-3[,QC-4]        不用回答了（不重跑工單；一次可以關好幾張）
//   node scripts/jobs/question_card.mjs close --key-prefix=選單沒有: --note="功能拆掉了"   關掉某個功能開的全部等回覆卡（看板版）
//     拆掉一個會開卡的功能時用：它開出去的卡要一起收，不能留給使用者一張張回答（12-18 #13：拆了「選單沒有」留下 18 張）
//
// 需要 .env 的 NOTION_TOKEN（Notion 整合金鑰，整合要先加進「問題卡」表的連線）。
// QUESTION_CARD_DB 換資料表、NOTION_API_BASE 換 API 位址（測試用）。
// 結束碼：0 成功；2 欄位不合格；3 找不到卡；1 其他錯誤（含 Notion 寫入失敗，卡沒開成功一定是非 0）。
import crypto from 'node:crypto';
import { loadEnv } from '../lib/env.mjs';
loadEnv();

const TOKEN = process.env.NOTION_TOKEN;
const DB = process.env.QUESTION_CARD_DB || '3c91a32d25ac462ca72960ed967cc0fa';
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const TYPES = ['判斷', '規則', '環境', '回填'];
const WHO = ['使用者', '開發', 'QA'];
const STATUS = ['等回覆', '已回答', '不用了'];

const RETRY_MS = Number(process.env.NOTION_RETRY_MS || 1000);

const [cmd, ...rest] = process.argv.slice(2);
// 只寫 --json 這種開關才是 true；要值的參數沒寫「=值」當成沒填（不然內容會變成字串 "true"）
const flag = (k) => rest.includes(`--${k}`);
const arg = (k, d) => {
  const hit = rest.find((a) => a.startsWith(`--${k}=`));
  return hit ? hit.slice(k.length + 3) : d;
};

class UserError extends Error { constructor(msg, code = 2) { super(msg); this.code = code; } }

// 429（限速，請求沒被處理）一律重試；5xx 只重試查詢，建頁／改頁重送可能重複寫入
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

// Notion 一段文字最多 2000 字，切開送
const rich = (s) => ({ rich_text: (String(s || '').match(/[\s\S]{1,2000}/g) || []).map((c) => ({ text: { content: c } })) });
const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('');

function toCard(page) {
  const p = page.properties;
  return {
    id: `QC-${p['編號']?.unique_id?.number}`,
    pageId: page.id,
    url: page.url,
    type: p['類型']?.select?.name,
    status: p['狀態']?.status?.name,
    who: p['問誰']?.select?.name,
    module: p['模組']?.select?.name,
    page: plain(p['頁面']),
    question: plain(p['問題']),
    why: plain(p['為什麼問']),
    blocks: plain(p['卡住哪件事']),
    options: plain(p['選項']).split('\n').filter(Boolean),
    fallback: plain(p['不回答時先怎麼做']),
    answer: plain(p['答案']),
    key: plain(p['查重鍵']),
  };
}

async function query(filter) {
  const out = [];
  let cursor;
  do {
    const r = await api('POST', `/v1/databases/${DB}/query`, { filter, start_cursor: cursor, page_size: 100 });
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out.map(toCard);
}

// 查重鍵：類型＋模組＋頁面＋問題（去掉空白差異）；判斷類可用 --key 帶缺陷查重鍵（架構 §9）。
// 存 sha1 前 16 碼：長度固定，問題再長也不會超過 Notion 篩選值的長度，也不會因為「|」串接撞鍵。
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const dedupKey = (o) => {
  const raw = o.key ? `key\n${norm(o.key)}` : [o.type, o.module, o.page, o.question].map(norm).join('\n');
  return crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16);
};
const waiting = (key) => query({ and: [{ property: '查重鍵', rich_text: { equals: key } }, { property: '狀態', status: { equals: '等回覆' } }] });
const num = (c) => Number(c.id.slice(3));

async function open() {
  const c = {
    type: arg('type'), question: arg('question'), why: arg('why'), blocks: arg('blocks'),
    options: String(arg('options', '')).split('|').map(norm).filter(Boolean),
    fallback: arg('fallback'), who: arg('who', '使用者'), module: arg('module', '全部'), page: arg('page', ''), key: arg('key'), role: arg('role'),
  };
  const missing = [];
  if (!TYPES.includes(c.type)) missing.push(`--type 要是 ${TYPES.join('／')}`);
  if (!WHO.includes(c.who)) missing.push(`--who 要是 ${WHO.join('／')}`);
  if (!norm(c.question)) missing.push('--question');
  if (!norm(c.why)) missing.push('--why（為什麼問）');
  if (!norm(c.blocks)) missing.push('--blocks（卡住哪件事）');
  if (!norm(c.fallback)) missing.push('--fallback（不回答時先怎麼做）');
  if (c.options.length < 2) missing.push('--options 至少兩個，用 | 分開，第一個是建議');
  if (missing.length) throw new UserError(`[問題卡] 欄位不合格：${missing.join('、')}`);

  const key = dedupKey(c);
  const dup = await waiting(key);
  if (dup.length) return { created: false, card: dup.sort((a, b) => num(a) - num(b))[0] };

  const page = await api('POST', '/v1/pages', {
    parent: { database_id: DB },
    properties: {
      '問題': { title: rich(c.question).rich_text },
      '類型': { select: { name: c.type } },
      '狀態': { status: { name: '等回覆' } },
      '問誰': { select: { name: c.who } },
      '模組': { select: { name: c.module } },
      '頁面': rich(c.page),
      '為什麼問': rich(c.why),
      '卡住哪件事': rich(c.blocks),
      '選項': rich(c.options.join('\n')),
      '不回答時先怎麼做': rich(c.fallback),
      '查重鍵': rich(key),
      // 提出角色：人回答後 notion_watch 把「照答案繼續」交回這位員工；沒填交總管（11-11 自測 C6）
      ...(c.role ? { '提出角色': { select: { name: c.role } } } : {}),
    },
  });
  // 兩個程序同時開同一件事會各建一張：建完再查一次，留編號最小的，其他標「不用了」
  const mine = toCard(page);
  const same = await waiting(key);
  if (!same.some((x) => x.pageId === mine.pageId)) same.push(mine);
  same.sort((a, b) => num(a) - num(b));
  const keep = same[0];
  for (const extra of same.slice(1)) await setStatus(extra, '不用了', { '答案': rich(`重複開卡，見 ${keep.id}`) });
  return { created: keep.pageId === mine.pageId, card: keep };
}

async function find(id) {
  if (!id) throw new UserError('[問題卡] 要帶 --id=QC-<編號>');
  const n = Number(String(id).replace(/^QC-/i, ''));
  if (!Number.isInteger(n)) throw new UserError(`[問題卡] --id 看不懂：${id}`);
  const [card] = await query({ property: '編號', unique_id: { equals: n } });
  if (!card) throw new UserError(`[問題卡] 找不到 ${id}`, 3);
  return card;
}

async function setStatus(card, status, extra = {}) {
  const page = await api('PATCH', `/v1/pages/${card.pageId}`, { properties: { '狀態': { status: { name: status } }, ...extra } });
  return toCard(page);
}

async function list() {
  const status = arg('status', '等回覆');
  const who = arg('who');
  if (status !== 'all' && !STATUS.includes(status)) throw new UserError(`[問題卡] --status 要是 ${STATUS.join('／')}／all`);
  const filters = [];
  if (status !== 'all') filters.push({ property: '狀態', status: { equals: status } });
  if (who) filters.push({ property: '問誰', select: { equals: who } });
  return query(filters.length ? { and: filters } : undefined);
}

const show = (c) => `${c.id}［${c.type}・問${c.who}・${c.status}］${c.module} › ${c.page || '—'}：${c.question}${c.answer ? `\n    答：${c.answer}` : ''}`;

async function main() {
  if (!['open', 'list', 'answer', 'close'].includes(cmd)) throw new UserError(`[問題卡] 用法（照抄改內容）：
node.exe scripts/jobs/question_card.mjs open --type=判斷|規則|環境|回填 --who=使用者 --module=<模組> --question="<問什麼>" --why="<為什麼問>" --blocks="<卡住哪件事，例：工單 id>" --fallback="<不回答時先怎麼做>" --options="<建議>|<其他選項>"
node.exe scripts/jobs/question_card.mjs list [--status=等回覆|已回答|all]`, 1);
  const json = flag('json');
  // QA_QUEUE=kanban（契約_只用Hermes看板.md）：問題＝工單卡上的留言、卡停住；人在看板留言＋unblock＝回答。參數、輸出格式不變
  const { queueMode, kanban } = await import('../runner/kanban.mjs');
  if (queueMode() === 'kanban') {
    const must = (r) => { if (r && r.ok === false) throw new UserError(`[問題卡] ${r.why}`, /找不到/.test(r.why || '') ? 3 : 1); return r; };
    if (cmd === 'open') {
      const options = String(arg('options', '')).split('|').map(norm).filter(Boolean);
      const missing = [];
      if (!TYPES.includes(arg('type'))) missing.push(`--type 要是 ${TYPES.join('／')}`);
      if (!WHO.includes(arg('who', '使用者'))) missing.push(`--who 要是 ${WHO.join('／')}`);
      for (const [k, name] of [['question', '--question'], ['why', '--why（為什麼問）'], ['blocks', '--blocks（卡住哪件事）'], ['fallback', '--fallback（不回答時先怎麼做）']]) if (!norm(arg(k))) missing.push(name);
      if (options.length < 2) missing.push('--options 至少兩個，用 | 分開，第一個是建議');
      if (missing.length) throw new UserError(`[問題卡] 欄位不合格：${missing.join('、')}`);
      // 沒帶 --key：照 Notion 版算查重鍵（類型＋模組＋頁面＋問題的 sha1），同一件事不重開（12-01 沒算 → 同一題開了 15 張）。
      // 有帶 --key 照原樣存：看板版靠 key 找工單（doc-draft-<id>、flow-stuck:<id>），不能 hash 掉
      const key = arg('key') || dedupKey({ type: arg('type'), module: arg('module', '全部'), page: arg('page', ''), question: arg('question') });
      const r = must(kanban('q-open', { type: arg('type'), question: arg('question'), why: arg('why'), blocks: arg('blocks'), options: options.join('|'), fallback: arg('fallback'), who: arg('who', '使用者'), module: arg('module', '全部'), page: arg('page'), key, role: arg('role') }));
      console.log(json ? JSON.stringify(r) : `${r.created ? '開了新的問題（在看板工單卡上）' : '已有同一件事的問題，沒有重開'}：${show(r.card)}`);
    } else if (cmd === 'list') {
      const status = arg('status', '等回覆');
      if (status !== 'all' && !STATUS.includes(status)) throw new UserError(`[問題卡] --status 要是 ${STATUS.join('／')}／all`);
      const cards = must(kanban('q-list', { status })).filter((c) => !arg('who') || c.who === arg('who'));
      console.log(json ? JSON.stringify(cards) : cards.map(show).join('\n') || '（沒有卡）');
    } else if (cmd === 'close' && arg('key-prefix')) {
      const prefix = arg('key-prefix');
      const cards = must(kanban('q-list', { status: '等回覆' })).filter((c) => String(c.key || '').startsWith(prefix));
      const done = cards.map((c) => must(kanban('q-close', { id: c.id, note: arg('note') })));
      console.log(json ? JSON.stringify(done) : `關掉 ${done.length} 張（查重鍵開頭「${prefix}」）${done.length ? `：${done.map(show).join('、')}` : ''}`);
    } else if (cmd === 'close' && String(arg('id')).includes(',')) {
      const done = arg('id').split(',').filter(Boolean).map((id) => must(kanban('q-close', { id, note: arg('note') })));
      console.log(json ? JSON.stringify(done) : `關掉 ${done.length} 張：${done.map(show).join('、')}`);
    } else {
      if (cmd === 'answer' && !arg('choice')) throw new UserError('[問題卡] 要帶 --choice');
      const card = must(kanban(cmd === 'answer' ? 'q-answer' : 'q-close', { id: arg('id'), choice: arg('choice'), note: arg('note') }));
      console.log(json ? JSON.stringify(card) : `${cmd === 'answer' ? '已回答' : '已關閉'}：${show(card)}`);
    }
    return 0;
  }
  if (cmd === 'close' && arg('key-prefix')) throw new UserError('[問題卡] --key-prefix 只有看板版能用（Notion 版的查重鍵存的是雜湊）', 2);
  if (!TOKEN) throw new UserError('[問題卡] .env 沒有 NOTION_TOKEN，連不到 Notion', 1);
  if (cmd === 'open') {
    const r = await open();
    console.log(json ? JSON.stringify(r) : `${r.created ? '開了新卡' : '已有同一件事的卡，沒有重開'}：${show(r.card)}`);
  } else if (cmd === 'list') {
    const cards = await list();
    console.log(json ? JSON.stringify(cards) : cards.map(show).join('\n') || '（沒有卡）');
  } else if (cmd === 'answer') {
    const choice = arg('choice');
    if (!choice) throw new UserError('[問題卡] 要帶 --choice');
    const note = arg('note');
    const answer = note ? `${choice}；${note}` : choice;
    const card = await setStatus(await find(arg('id')), '已回答', { '答案': rich(answer), '回答時間': { date: { start: new Date().toISOString() } } });
    console.log(json ? JSON.stringify(card) : `已回答：${show(card)}`);
  } else {
    const card = await setStatus(await find(arg('id')), '不用了');
    console.log(json ? JSON.stringify(card) : `已關閉：${show(card)}`);
  }
  return 0;
}

// 不呼叫 process.exit()：fetch 剛用完就強制結束，Windows 上的 Node 24 會當掉（libuv UV_HANDLE_CLOSING）
main().then((c) => { process.exitCode = c; }, (e) => {
  console.error(e instanceof UserError ? e.message : `[問題卡] ${e.message}`);
  process.exitCode = typeof e.code === 'number' ? e.code : 1;
});
