// 工單：讀、改工單（QA_QUEUE=kanban 時在 Hermes 看板，否則 Notion「工單」表）。派工、進度、結果一律以工單為準。
// 總管接單、回寫進度與結果用這支；外部 AI 也可以用 open 開單。
//
//   node scripts/jobs/job.mjs list [--status=待接單|處理中|等人決定|完成|失敗|退回|all] [--json]
//   node scripts/jobs/job.mjs show --id=<頁面 id 或網址> [--json]
//   node scripts/jobs/job.mjs open --title="..." --kind=跑完整一輪 --module=資產管理 [--page=...] [--background=...] [--source=人工點測試] [--by=...] [--json]
//   node scripts/jobs/job.mjs update --id=<頁面 id 或網址> [--status=處理中] [--owner=探索員] [--progress="..."] [--eta=分鐘] [--result="..."] [--link=URL] [--json]
//
// --json：印工單 JSON（list 是陣列，其他是一筆），格式見 scripts/jobs/job_schema.mjs。程式呼叫一律加 --json，
// 不要從文字輸出抓 id／網址；文字輸出是給人看的，隨時可能改。
//
// 狀態改「完成」「失敗」會自動填完成時間。需要 .env 的 NOTION_TOKEN。JOB_DB 換資料表、NOTION_API_BASE 換 API 位址（測試用）。
// 結束碼：0 成功；2 參數不合格；1 其他錯誤（含 Notion 寫入失敗）。
import { loadEnv } from '../lib/env.mjs';

loadEnv();

const TOKEN = process.env.NOTION_TOKEN;
const DB = process.env.JOB_DB || 'eabc7f55e45948c2861d2d35c09735ab';
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const RETRY_MS = Number(process.env.NOTION_RETRY_MS || 1000);
const STATUS = ['待接單', '處理中', '等人決定', '完成', '失敗', '退回'];
// 固定流程：batch2／update_doc 開跑時寫的負責員工（12-03 起），不在清單裡 run_job 會一開跑就掛
const OWNER = ['固定流程', '總管', '探索員', '業務流程員', '缺陷員', '文件員'];
const KIND = ['跑完整一輪', '已更版', '重測缺陷', '寫重現測試', '補頁面物件', '探索', '寫文件', '其他'];

const [cmd, ...rest] = process.argv.slice(2);
const flag = (k) => rest.includes(`--${k}`);
const arg = (k, d) => {
  const hit = rest.find((a) => a.startsWith(`--${k}=`));
  return hit ? hit.slice(k.length + 3) : d;
};

class UserError extends Error { constructor(msg) { super(msg); this.code = 2; } }

// 429 一律重試；5xx 只重試查詢（改頁重送可能重複寫入）
async function api(method, p, body) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + p, {
      method,
      headers: { Authorization: `Bearer ${TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return json;
    const retry = res.status === 429 || (res.status >= 500 && method === 'GET') || (res.status >= 500 && p.endsWith('/query'));
    if (!retry || attempt >= 3) throw new Error(`Notion ${method} ${p} 回 ${res.status}：${json.message || ''}`);
    const wait = Number(res.headers.get('retry-after')) * 1000 || RETRY_MS * 2 ** attempt;
    await new Promise((r) => setTimeout(r, wait));
  }
}

const text = (s) => [{ type: 'text', text: { content: String(s).slice(0, 2000) } }];
const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text).join('');
// 網址或帶連字號的 id 都收：取最後 32 個 hex
const pageId = (s) => {
  const hex = String(s || '').replace(/-/g, '').match(/[0-9a-f]{32}(?=[^0-9a-f]*$)/i);
  if (!hex) throw new UserError('--id 要是工單的頁面 id 或網址。例：node.exe scripts/jobs/job.mjs update --id=<工單 id> --status=等人決定|完成 --result="<結果>"');
  return hex[0];
};
const oneOf = (v, list, name) => {
  if (v !== undefined && !list.includes(v)) throw new UserError(`--${name} 只能是：${list.join('、')}`);
  return v;
};

function summary(page) {
  const p = page.properties;
  return {
    id: page.id.replace(/-/g, ''),
    url: page.url,
    工單: plain(p['工單']),
    狀態: p['狀態']?.status?.name || '',
    要做什麼: p['要做什麼']?.select?.name || '',
    模組: (p['模組']?.multi_select || []).map((o) => o.name),
    頁面: plain(p['頁面']),
    負責員工: p['負責員工']?.select?.name || '',
    進度: plain(p['進度']),
    還要幾分鐘: p['還要幾分鐘']?.number ?? null,
    背景: plain(p['背景']),
    結果: plain(p['結果']),
    派工來源: p['派工來源']?.select?.name || '',
    派工者: plain(p['派工者']),
    // 辦公室「最近結果」分新開／剛跑完用（11-18）
    建立: page.created_time || '',
    更新: page.last_edited_time || '',
  };
}

function print(j) {
  console.log(`${j.工單}［${j.狀態}］${j.要做什麼}｜${j.模組.join('、')}${j.頁面 ? ` › ${j.頁面}` : ''}${j.負責員工 ? `｜${j.負責員工}` : ''}`);
  console.log(`  ${j.url}`);
  if (j.背景) console.log(`  背景：${j.背景}`);
  if (j.進度) console.log(`  進度：${j.進度}${j.還要幾分鐘 != null ? `（還要 ${j.還要幾分鐘} 分鐘）` : ''}`);
  if (j.結果) console.log(`  結果：${j.結果}`);
}

const out = (j) => (flag('json') ? console.log(JSON.stringify(j, null, 2)) : print(j));

// QA_QUEUE=kanban（契約_只用Hermes看板.md）：工單＝Hermes「qa」看板的卡，Notion 工單表不再寫入。指令、參數、輸出格式都不變，呼叫的地方不用改。
async function kanbanMain() {
  const { kanban } = await import('../runner/kanban.mjs');
  const must = (r) => { if (r && r.ok === false) throw Object.assign(new Error(r.why || '看板操作失敗'), { code: /只能是|要 --/.test(r.why || '') ? 2 : 1 }); return r; };
  const jobArg = () => { const id = pageId(arg('id')); return id; };
  if (cmd === 'list') {
    const rows = must(kanban('job-list', { status: oneOf(arg('status', '待接單'), [...STATUS, 'all'], 'status') }));
    if (flag('json')) return console.log(JSON.stringify(rows, null, 2));
    if (!rows.length) return console.log(`沒有「${arg('status', '待接單')}」的工單`);
    return rows.forEach(print);
  }
  if (cmd === 'show') {
    const j = must(kanban('job-show', { job: jobArg() }));
    return out(j);
  }
  if (cmd === 'open') {
    if (!arg('title')) throw new UserError('open 要 --title');
    oneOf(arg('kind'), KIND, 'kind');
    const j = must(kanban('job-open', { title: arg('title'), kind: arg('kind'), module: arg('module'), page: arg('page'), background: arg('background'), source: arg('source'), by: arg('by'), status: oneOf(arg('status'), STATUS, 'status') }));
    return out(j);
  }
  if (cmd === 'update') {
    const id = jobArg();
    oneOf(arg('status'), STATUS, 'status');
    oneOf(arg('owner'), OWNER, 'owner');
    if (!['status', 'owner', 'progress', 'result', 'link', 'eta'].some((k) => arg(k) !== undefined)) throw new UserError('update 至少要改一欄（--status、--owner、--progress、--eta、--result、--link）');
    must(kanban('job-update', { job: id, status: arg('status'), owner: arg('owner'), progress: arg('progress'), result: [arg('result'), arg('link')].filter(Boolean).join('　') }));
    return out(must(kanban('job-show', { job: id })));
  }
  throw new UserError('用法：node scripts/jobs/job.mjs list|show|open|update（說明見檔頭）');
}

async function main() {
  const { queueMode } = await import('../runner/kanban.mjs');
  if (queueMode() === 'kanban') return kanbanMain();
  if (!TOKEN) throw new Error('.env 沒有 NOTION_TOKEN');

  if (cmd === 'list') {
    const status = oneOf(arg('status', '待接單'), [...STATUS, 'all'], 'status');
    const body = { page_size: 100, sorts: [{ timestamp: 'created_time', direction: 'descending' }] };
    if (status !== 'all') body.filter = { property: '狀態', status: { equals: status } };
    const rows = (await api('POST', `/v1/databases/${DB}/query`, body)).results.map(summary);
    if (flag('json')) return console.log(JSON.stringify(rows, null, 2));
    if (!rows.length) return console.log(`沒有「${status}」的工單`);
    rows.forEach(print);
    return;
  }

  if (cmd === 'show') {
    const j = summary(await api('GET', `/v1/pages/${pageId(arg('id'))}`));
    return out(j);
  }

  if (cmd === 'open') {
    const title = arg('title');
    if (!title) throw new UserError('open 要 --title');
    const props = {
      工單: { title: text(title) },
      狀態: { status: { name: oneOf(arg('status', '待接單'), STATUS, 'status') } }, // 寫測試單開成「等人決定」，notion_watch 不會叫總管（11-20）
      要做什麼: { select: { name: oneOf(arg('kind', '其他'), KIND, 'kind') } },
    };
    if (arg('module')) props['模組'] = { multi_select: arg('module').split(',').map((name) => ({ name })) };
    for (const [k, prop] of [['page', '頁面'], ['background', '背景'], ['by', '派工者']]) if (arg(k)) props[prop] = { rich_text: text(arg(k)) };
    if (arg('source')) props['派工來源'] = { select: { name: arg('source') } };
    if (arg('link')) props['相關連結'] = { url: arg('link') };
    const page = await api('POST', '/v1/pages', { parent: { database_id: DB }, properties: props });
    return out(summary(page));
  }

  if (cmd === 'update') {
    const id = pageId(arg('id'));
    const props = {};
    const status = oneOf(arg('status'), STATUS, 'status');
    if (status) props['狀態'] = { status: { name: status } };
    if (oneOf(arg('owner'), OWNER, 'owner')) props['負責員工'] = { select: { name: arg('owner') } };
    if (arg('progress')) props['進度'] = { rich_text: text(arg('progress')) };
    if (arg('result')) props['結果'] = { rich_text: text(arg('result')) };
    if (arg('link')) props['相關連結'] = { url: arg('link') };
    if (arg('eta') !== undefined) {
      const n = Number(arg('eta'));
      if (!Number.isFinite(n)) throw new UserError('--eta 要是分鐘數');
      props['還要幾分鐘'] = { number: n };
    }
    if (status === '完成' || status === '失敗') props['完成時間'] = { date: { start: new Date().toISOString() } };
    if (!Object.keys(props).length) throw new UserError('update 至少要改一欄（--status、--owner、--progress、--eta、--result、--link）');
    return out(summary(await api('PATCH', `/v1/pages/${id}`, { properties: props })));
  }

  throw new UserError('用法：node scripts/jobs/job.mjs list|show|open|update（說明見檔頭）');
}

// 不用 process.exit：fetch 剛用完就強制結束，Windows 上 Node 會崩成結束碼 127（11-12 自測S10）
main().catch((e) => { console.error(`[工單] ${e.message}`); process.exitCode = e.code || 1; });
