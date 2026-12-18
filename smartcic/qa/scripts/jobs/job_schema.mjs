// 工單 JSON 的格式（job.mjs 加 --json 時印出來的每一筆）。
// job.mjs 被十幾支程式（含 Python 的 qa-map plugin_api.py）用 spawn 叫、直接讀這些欄位；
// 改欄位名稱或型別＝所有呼叫端一起壞。要改先改這裡，job.test.mjs 會檢查 job.mjs 的輸出符合這份格式。
//
// 呼叫端開單、拿 id 一律：node scripts/jobs/job.mjs open ... --json → jobFromStdout(r.stdout).id
// 不要再從文字輸出裡用正規表示式抓 id／網址（12-01 依賴圖整理：文字格式一改就默默開不成單）。

// 欄位 → 型別（'string' | 'number|null' | 'string[]'）
export const JOB_FIELDS = Object.freeze({
  id: 'string', // 32 碼 hex，不帶連字號
  url: 'string',
  工單: 'string',
  狀態: 'string',
  要做什麼: 'string',
  模組: 'string[]',
  頁面: 'string',
  負責員工: 'string',
  進度: 'string',
  還要幾分鐘: 'number|null',
  背景: 'string',
  結果: 'string',
  派工來源: 'string',
  派工者: 'string',
  建立: 'string',
  更新: 'string',
});

// 選填：有就要對型別，沒有也行。card＝看板版工單（QA_QUEUE=kanban，12-01 另一個 session 做）的看板卡 id
// 開始＝這一次開始跑的時間（看板版才有；重跑會更新，建立是第一次開單，12-18）
export const OPTIONAL_FIELDS = Object.freeze({ card: 'string', 開始: 'string' });

const typeOk = (v, t) => {
  if (t === 'string') return typeof v === 'string';
  if (t === 'number|null') return v === null || typeof v === 'number';
  if (t === 'string[]') return Array.isArray(v) && v.every((x) => typeof x === 'string');
  return false;
};

// 回傳不符合的地方（空陣列＝符合）
export function checkJob(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return ['不是物件'];
  const bad = [];
  for (const [k, t] of Object.entries(JOB_FIELDS)) {
    if (!(k in j)) bad.push(`少了 ${k}`);
    else if (!typeOk(j[k], t)) bad.push(`${k} 應該是 ${t}，實際是 ${JSON.stringify(j[k])}`);
  }
  for (const [k, t] of Object.entries(OPTIONAL_FIELDS)) if (k in j && !typeOk(j[k], t)) bad.push(`${k} 應該是 ${t}，實際是 ${JSON.stringify(j[k])}`);
  for (const k of Object.keys(j)) if (!(k in JOB_FIELDS) && !(k in OPTIONAL_FIELDS)) bad.push(`多了沒登記的欄位 ${k}（要用請先加進 job_schema.mjs）`);
  if (typeof j.id === 'string' && !/^[0-9a-f]{32}$/.test(j.id)) bad.push(`id 要是 32 碼 hex：${j.id}`);
  return bad;
}

// 把 job.mjs --json 的 stdout 轉成工單物件；格式不對就丟錯（寧可在這裡紅，不要往下傳一個缺欄位的物件）
export function jobFromStdout(stdout) {
  let j;
  try { j = JSON.parse(String(stdout || '')); } catch { throw new Error(`job.mjs 的輸出不是 JSON：${String(stdout || '').trim().slice(0, 200)}`); }
  const bad = checkJob(j);
  if (bad.length) throw new Error(`job.mjs 的輸出不符合工單格式：${bad.join('；')}`);
  return j;
}
