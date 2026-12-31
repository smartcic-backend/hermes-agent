// 重測完一筆缺陷，回寫 Notion Bug Tracker 的「最後驗證日期／最後驗證結果」（還在時 trace 存這台 state/traces/<id>/，不寫 Notion）。不碰「狀態」，除了回歸重開（--if-open）和 --done。
// 11-11 自測 B1：重測完只寫在卡片 summary、沒回寫 Notion（沒有現成工具，要自己摸 API）。
//
//   node.exe scripts/notion/bug_verify.mjs --id=<缺陷頁面 id 或網址> --result=已修好|還在|這輪沒測到|優化 [--trace=<那條失敗的 trace.zip>] [--test="<卡片上那行失敗>"]
//   --sig：失敗特徵（固定流程帶；沒帶就從 state/flows/*_run.json 找）。--test：這個失敗對到這筆缺陷，記進這筆缺陷的「對應測試」「失敗特徵」；之後同一個失敗直接回寫「還在」、不再問人（11-11 自測S3）。
//   --retest=tests/...：手動重測其實是用這支測試驗的 → 寫進 Notion「重測方式」，下次這筆改「已修」就走 retest 腳本卡、不叫 AI（11-11 自測S5）。
//   --if-open：Notion 那筆「狀態」已是已修／關閉／結案＝回歸。--result=還在 時直接重開（11-12 使用者決定）：狀態拿掉已修／結案、加「已核對」（其他標籤保留；12-30 前是待核對），
//              最後驗證＝還在，印出「回歸：<日期> <測試>又失敗」（不寫「下一步」，12-30 起沒人維護），結束碼 4；不開 AI 卡、不開問題卡。其他 --result 遇到回歸不寫、結束碼 4。
//   --no-close：已修好也不關 GitHub issue（Issue 重測用）。
//   --done：只配 --result=已修好。狀態改成「結案」（Issue 重測驗到修好、看板改成 QC完成時用；12-30 使用者：改好就是 QC完成，Notion 跟著結案）。
//   --failed="<卡片上那行失敗>"：只用在回歸的那行說明（不記已知對照表；要記用 --test）。
//   印出 Notion 真正的標題，summary 照抄（11-11：AI 憑印象改寫頁名）。
//
// 需要 .env 的 NOTION_TOKEN。結束碼：0 成功；2 參數不對；1 Notion 寫入失敗；4 回歸（還在＝已重開；其他結果＝沒寫）。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { failureKey, findSig, knownFields, pageKnown, recordKnown, REGRESSION_STATUS } from '../lib/known_failures.mjs';
import { storeTrace, systemBin } from '../lib/trace_store.mjs';
import { ROOT as REPO, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';
import { issueNo, issueUrl } from '../github/issue_link.mjs';
import { patchWatch } from '../github/issue_watch.mjs';

// 路徑一律以 repo 根目錄為準（11-12 Critic：pathname 沒轉碼，中文路徑下 --retest 檢查永遠失敗；state/ 用相對路徑，從別的目錄跑會寫錯位置）
loadEnv();
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const RESULTS = ['已修好', '還在', '這輪沒測到', '優化'];
// 回歸重開用的狀態：12-30 起改「已核對」（使用者：待核對只留給 AI 懷疑、等人確認的；回歸是確認過的缺陷又壞，交給「要我處理」的要重開）。
// Notion 沒有「重開」選項，不自己新增（11-12）
const REOPEN_STATUS = '已核對';
const DONE_STATUS = '結案';
const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
// fetch 之後不能直接 process.exit：Windows 上 undici keep-alive handle 還在關，會崩成結束碼 127（11-12 自測S10：回歸該回 4 卻變 127）
// → 丟 Bail、最外層設 process.exitCode，讓事件迴圈自己收完
class Bail extends Error { constructor(code) { super(`exit ${code}`); this.code = code; } }
// 參數錯（結束碼 2）一併印完整用法：11-12 自測S9 AI 只看到第一個錯，又試 --help、ls、讀檔才下對
const USAGE = `用法：node.exe scripts/notion/bug_verify.mjs --id=<缺陷頁面 id 或網址> --result=已修好|還在|這輪沒測到|優化 [--trace=<那條失敗的 trace.zip>] [--test="<卡片上那行失敗>"] [--retest=tests/...] [--if-open] [--failed="<失敗那行>"] [--no-close] [--done]
卡片上有寫好的 bug_verify 指令就整行照抄。`;
const fail = (msg, code = 2) => { console.error(`[bug_verify] ${msg}${code === 2 ? `\n${USAGE}` : ''}`); throw new Bail(code); };

async function main() {
  const id = (arg('id') || '').replace(/-/g, '').match(/[0-9a-f]{32}(?=[^0-9a-f]*$)/)?.[0];
  const result = arg('result');
  if (!id) fail('要帶 --id=<缺陷頁面 id 或網址>');
  if (!RESULTS.includes(result)) fail(`--result 只能是：${RESULTS.join('、')}`);
  if (!process.env.NOTION_TOKEN) fail('.env 沒有 NOTION_TOKEN');
  if (arg('retest') && (!arg('retest').startsWith('tests/') || !fs.existsSync(path.join(REPO, arg('retest').split(' ')[0])))) fail(`--retest 要是存在的測試路徑（tests/ 開頭）：${arg('retest')}`);

  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  const properties = {
    最後驗證日期: { date: { start: today } },
    最後驗證結果: { select: { name: result } },
  };
  // trace 存 state/traces/<id>/（12-30 使用者）：只有「還在」才換——這輪沒測到／已修好那次不是這筆的證據；位置看 id 就知道，不寫 Notion
  if (arg('trace') && result === '還在') storeTrace(arg('trace'), id);
  const H = { Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' };
  let page = null;
  let regression = null;
  if (process.argv.includes('--if-open') || arg('retest')) {
    const g = await fetch(`${BASE}/v1/pages/${id}`, { headers: H });
    page = await g.json().catch(() => ({}));
    if (!g.ok) fail(`讀不到 Notion 那筆（${g.status}）`, 1);
    // 重測方式：測試路徑接在最前面、保留人寫的原文（「tests/…｜手動：原文」）；測試被刪／改名時還有手動步驟可退（11-11 監督）
    if (arg('retest')) {
      const old = (page.properties?.['重測方式']?.rich_text || []).map((t) => t.plain_text).join('').trim();
      const keep = old.replace(/^tests\/\S+?(｜|$)/, '').trim();
      properties['重測方式'] = { rich_text: [{ text: { content: keep ? `${arg('retest')}｜${keep}` : arg('retest') } }] };
    }
  }
  if (process.argv.includes('--done')) {
    if (result !== '已修好') fail('--done 只能配 --result=已修好');
    properties['狀態'] = { multi_select: [{ name: DONE_STATUS }] };
  }
  if (process.argv.includes('--if-open')) {
    const st = (page.properties?.['狀態']?.multi_select || []).map((x) => x.name);
    if (st.some((x) => REGRESSION_STATUS.test(x))) {
      if (result !== '還在') { console.log(`沒回寫：這筆狀態是「${st.join('、')}」，又失敗＝回歸`); throw new Bail(4); }
      const next = st.filter((x) => !REGRESSION_STATUS.test(x));
      if (!next.includes(REOPEN_STATUS)) next.push(REOPEN_STATUS);
      const what = arg('failed') || arg('test');
      const note = `回歸：${today} ${what ? failureKey(what) : '重測'}又失敗`;
      properties['狀態'] = { multi_select: next.map((name) => ({ name })) };
      regression = { from: st, to: next, note };
    }
  }
  const res = await fetch(`${BASE}/v1/pages/${id}`, {
    method: 'PATCH',
    headers: H,
    body: JSON.stringify({ properties }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) fail(`Notion 回 ${res.status}：${json.message || ''}`, 1);
  patchWatch({ bugId: id, bug: { 驗證: result, 驗證日期: today } }); // 辦公室 Issue 追蹤的快照跟著改（issue_watch.mjs）
  const title = Object.values(json.properties || {}).find((p) => p.type === 'title')?.title?.map((t) => t.plain_text).join('') || '';
  console.log(`已回寫：「${title}」最後驗證 ${today}＝${result}${process.argv.includes('--done') ? `；狀態＝${DONE_STATUS}` : ''}${arg('trace') ? `；trace ${arg('trace')}` : ''}（${json.url || id}）`);
  console.log(`summary 寫頁名照抄這個：「${title}」`);
  // --no-close：Issue 重測（看板 Done 後自動驗）只回寫 Notion、不動 GitHub（11-24 使用者：Issue 重測不關 issue，狀態由人改）
  if (result === '已修好' && !process.argv.includes('--no-close')) closeIssue(json, today, id);
  // 記進已知對照表：--test＝新增／更新這筆；只有 --failed（固定流程 checkKnown）＝只替表上特徵空的那筆補特徵、不新增（11-27 F23：特徵空，重跑一直算新失敗）
  const line = arg('test') || arg('failed');
  if (line && result === '還在') {
    // 對照只存在這筆缺陷的「對應測試」「失敗特徵」（12-11）：讀回寫後的這筆 → 改 → 有變才再寫一次
    const text = (k) => (json.properties?.[k]?.rich_text || []).map((t) => t.plain_text).join('');
    const known = pageKnown({ tests: text('對應測試'), sigs: text('失敗特徵'), id, title, url: json.url || '' });
    // 錯誤特徵：--sig 優先；沒給就從最近的固定流程結果（state/flows/*_run.json）找同一行失敗
    const sig = arg('sig') || findSig(paths.state(), line);
    const r = recordKnown(known, { line, sig, id, title, url: json.url || '', backfillOnly: !arg('test') });
    if (r.changed) {
      const { tests, sigs } = knownFields(r.known);
      const rich = (v) => ({ rich_text: (v.match(/[\s\S]{1,2000}/g) || []).map((c) => ({ text: { content: c } })) });
      const w = await fetch(`${BASE}/v1/pages/${id}`, { method: 'PATCH', headers: H, body: JSON.stringify({ properties: { 對應測試: rich(tests), 失敗特徵: rich(sigs) } }) });
      if (!w.ok) console.warn(`對應測試／失敗特徵沒寫進 Notion（${w.status}）：下次同一個失敗不會自動認成這筆`);
      else console.log(arg('test') ? `已記：「${r.key}」＝這筆已知缺陷${r.sig ? `（失敗特徵：${r.sig}）` : '（沒找到失敗特徵：下次測試名對上＋斷言不符才算已知）'}`
        : `已補失敗特徵：「${r.key}」（${r.sig}）`);
    }
  }
  if (regression) {
    console.log(`回歸→已重開：狀態「${regression.from.join('、')}」→「${regression.to.join('、')}」；${regression.note}`);
    throw new Bail(4);
  }
}

// 重測通過（已修好）→ 關掉這筆發過的 GitHub issue（號碼怎麼找：github/issue_link.mjs）。
// 跟發 issue 同一個開關：.env GITHUB_ISSUE_ENABLED=true 才真的關，沒開只印「會關」（11-13 使用者：改好要測、對就 close）。
// 關不掉（已經關了、沒權限、gh 沒登入）只印出來，不影響 Notion 回寫的結果。GH_BIN 可換假 gh（測試用）。
function closeIssue(page, today, id) {
  const repo = process.env.GITHUB_ISSUE_REPO || '';
  const url = issueUrl(issueNo(page.properties, repo), repo);
  if (!url) return;
  const comment = `重測通過，關閉（${today}${arg('trace') ? `，trace：${arg('trace')}` : ''}）。`;
  if (!/^(1|true|yes)$/i.test(process.env.GITHUB_ISSUE_ENABLED || '')) { console.log(`會關 issue（GITHUB_ISSUE_ENABLED 沒開，沒關）：${url}`); return; }
  const GH = process.env.GH_BIN || systemBin('gh');
  const args = ['issue', 'close', url, '--comment', comment];
  const r = GH.endsWith('.mjs') ? spawnSync(process.execPath, [GH, ...args], { encoding: 'utf8', windowsHide: true, timeout: 120000 }) : spawnSync(GH, args, { encoding: 'utf8', windowsHide: true, timeout: 120000 });
  if (r.status === 0) patchWatch({ number: issueNo(page.properties, repo), issue: { state: 'CLOSED', closedAt: new Date().toISOString() } });
  console.log(r.status === 0 ? `已關 issue：${url}` : `issue 沒關成（${url}）：${(r.stderr || r.stdout || r.error?.message || '').trim().split('\n')[0]}`);
}

main().catch((e) => {
  if (e instanceof Bail) { process.exitCode = e.code; return; }
  console.error(`[bug_verify] ${e?.stack || e}`);
  process.exitCode = 1;
});
