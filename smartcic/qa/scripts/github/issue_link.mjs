// 缺陷（Notion）↔ issue（GitHub）怎麼對、現在走到哪一步。只在這裡（12-29）。
// 三個事實各有一個地方知道：還壞不壞＝測試（Notion「最後驗證結果」，程式寫的）；開發處理到哪＝GitHub；算不算缺陷＝人。
// 兩邊只靠一個號碼連（Notion「issue 號碼」）；走到哪一步一律用算的，不存、不用人選——存了、選了就會跟事實不一樣。
export const FIELD = 'issue 號碼';
// 看板（前端專案進度管理）Status 欄（12-30 使用者）：開發放到 Done(Testing)＝部署好等我們測；測了還壞 → 問題修正；修好 → QC完成
export const BOARD = { testing: 'Done(Testing)', reopen: '問題修正', fixed: 'QC完成' };

const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** 這筆缺陷的 issue 號碼；沒有回 0。欄位空的才看「下一步」裡的連結：12-29 前都寫在那裡，人也會把網址貼在那裡 */
export function issueNo(props, repo) {
  if (props?.[FIELD]?.number) return props[FIELD].number;
  const text = plain(props?.['下一步']).split('｜').filter((s) => !/^疑似重複/.test(s)).join('｜'); // 程式寫的「疑似重複：<網址>」不是連結
  return Number(repo && text.match(new RegExp(`github\\.com/${esc(repo)}/issues/(\\d+)`, 'i'))?.[1]) || 0;
}
export const issueUrl = (n, repo) => (n && repo ? `https://github.com/${repo}/issues/${n}` : '');
export const issueProp = (n) => ({ [FIELD]: { number: Number(n) } });

/**
 * 走到哪一步。issue：{ state, closedAt, board, boardSince }；bug：{ 驗證, 驗證日期 }（沒連到＝null）
 * 開發說修好＝issue 關了、或看板放到 Done(Testing)。最後一次測是好的就是好的（常常先驗過才關）；
 * 最後一次是壞的，要看是不是在開發說修好「之後」測的（只記到日期，同一天算之後）
 */
export function stageOf(issue, bug) {
  if (!bug) return '沒連到';
  if (!issue) return '沒有號碼';
  const saidFixed = issue.state === 'CLOSED' ? issue.closedAt || '' : issue.board === BOARD.testing ? issue.boardSince || '' : null;
  const good = bug.驗證 === '已修好', bad = bug.驗證 === '還在';
  if (saidFixed === null) return good ? '可以關' : '等開發修';
  const day = saidFixed && new Date(saidFixed).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  if (good) return issue.state === 'CLOSED' ? '結案' : '可以關';
  return bad && (bug.驗證日期 || '').slice(0, 10) >= (day || '9') ? '要重開' : '要重測';
}

// 兩個字一組，比重疊多少（中文不用斷詞）
const NOISE = /^\s*(fix|refactor|feat)\s*[:：]\s*|bug\s*修正|UI版面重構|https?:\/\/\S+|頁面\s*[:：]/gi;
const pairs = (s) => { const t = String(s).replace(NOISE, '').toLowerCase().replace(/[^\p{L}\p{N}%]/gu, ''); const m = new Map(); for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };

/** 沒連到的 issue → 最像的幾筆缺陷，給人選（不自動連：像不等於是） */
export function similar(title, bugs, { max = 3, min = 0.1 } = {}) {
  // 每筆都有的字（模組名、「管理」）不算數：越少筆出現的越重要
  const sets = bugs.map((b) => pairs(b.標題));
  const df = new Map();
  for (const s of sets) for (const k of s.keys()) df.set(k, (df.get(k) || 0) + 1);
  const w = (k) => Math.log(1 + bugs.length / (df.get(k) || 1));
  const a = pairs(title);
  const sum = (m) => [...m.keys()].reduce((n, k) => n + w(k), 0);
  return bugs.map((b, i) => ({ b, score: [...sets[i].keys()].filter((k) => a.has(k)).reduce((n, k) => n + w(k), 0) / Math.min(sum(a), sum(sets[i]) || 1) }))
    .filter((x) => x.score >= min).sort((x, y) => y.score - x.score).slice(0, max).map((x) => ({ ...x.b, score: Math.round(x.score * 100) / 100 }));
}
