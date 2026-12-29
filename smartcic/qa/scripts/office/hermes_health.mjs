// Hermes 健康檢查：改完 Hermes 相關的東西（外掛、profile、gateway）一律跑這支，壞了當場知道，不要等使用者用到才發現。
// 11-13 使用者：外掛整個卡住（plugin 'qa-map' did not answer within 60s）是 a9 截圖時才發現；之前只用另開的 9137 儀表板驗，沒驗桌面版走的 gateway。
//
//   node scripts/office/hermes_health.mjs            全部（含叫 QA 的 AI 一次，約 30～60 秒）
//   node scripts/office/hermes_health.mjs --quick    不叫 AI，看最近一次叫 AI 的結果（setup.mjs --plugins-only 後、畫面「檢查」跑這個）
//   --json  印一行 {ok, items:[{name, ok, note, fix, sec}]} 給畫面讀（office.mjs health）。
//           給人看的文字不要拿去解析：12-17 ❌ 項秒數換行後對不到正規式，失敗項整條被丟、畫面只剩 ✓
//
// 結束碼：0 全部正常；1 有項目不正常（逐項印出原因與建議）。
import { spawnSync } from 'node:child_process';
import { stamp } from '../lib/clock.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { hermesBin, hermesHome } from '../lib/hermes_paths.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { lastRun } from './cron_log.mjs';
import { AI_LAST_CALL, QA_PROFILE, askOnce } from '../flow/ask_ai.mjs';

const HERMES_HOME = hermesHome();
const HERMES = hermesBin();
const GATEWAY = process.env.HERMES_GATEWAY_URL || 'http://127.0.0.1:9120';
const quick = process.argv.includes('--quick');
const asJson = process.argv.includes('--json');
const run = (cmd, args, timeout = 60000) => spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout });
const results = [];
const check = async (name, fn) => {
  const t0 = Date.now();
  try { const r = await fn(); results.push({ name, ok: r.ok, unknown: !!r.unknown, note: r.note, fix: r.fix, ms: Date.now() - t0 }); } catch (e) { results.push({ name, ok: false, note: e.message, ms: Date.now() - t0 }); }
};

await check('gateway 在跑', () => {
  const r = run(HERMES, ['gateway', 'status']);
  const ok = /process running|gateway is running/i.test(r.stdout || ''); // 新版 Hermes 印「Gateway is running (PID …)」（12-15）
  return { ok, note: ok ? '在跑' : (r.stdout || r.stderr || '').trim().split('\n').find((l) => /running|stopped|not/i.test(l))?.replace(/^[✓✗]\s*/, '') || '讀不到狀態', fix: ok ? '' : '問使用者後跑 hermes gateway restart（先確認看板沒有卡在跑）' };
});

await check('gateway API 有回應', async () => {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 10000);
  try { const r = await fetch(`${GATEWAY}/api/health`, { signal: c.signal }); const j = await r.json(); return { ok: !!j.ok, note: j.ok ? `有回應${j.version && j.version !== 'unknown' ? `（版本 ${j.version}）` : ''}` : `回 ${r.status}，狀態不正常` }; } finally { clearTimeout(t); }
});

// 桌面版走 gateway 底下的外掛程式；它卡住時 desktop.log 會有「plugin 'xxx' did not answer」。只看最近 10 分鐘
await check('桌面版外掛沒有逾時（最近 10 分鐘）', () => {
  const f = path.join(HERMES_HOME, 'logs', 'desktop.log');
  if (!fs.existsSync(f)) return { ok: true, note: '沒有 desktop.log（桌面版沒開過）' };
  const since = Date.now() - 10 * 60e3;
  const bad = fs.readFileSync(f, 'utf8').split('\n').slice(-3000).filter((l) => {
    const m = l.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/);
    return m && Date.parse(m[1].replace(' ', 'T')) >= since && /did not answer within/.test(l);
  });
  return { ok: !bad.length, note: bad.length ? `${bad.length} 次逾時，最後：${bad.at(-1).slice(0, 160)}` : '沒有', fix: bad.length ? '外掛程式卡住：問使用者後重啟 gateway；之後重開桌面版' : '' };
});

await check('Hermes 裝的外掛跟 repo 一致', () => {
  const r = run(process.execPath, [path.join(ROOT, 'hermes', 'setup.mjs'), '--plugins-only', '--dry-run', '--no-health']);
  const diff = (r.stdout || '').split('\n').filter((l) => /^\s+外掛 /.test(l));
  return { ok: !diff.length, note: diff.length ? `不一致，同步時會做：${diff.map((l) => l.trim()).join('；')}` : '一致', fix: diff.length ? '從原資料夾跑 node hermes/setup.mjs --plugins-only，再重開桌面版' : '' };
});

await check('定時工作在跑（notion_watch、job_closer…）', () => {
  if (process.platform !== 'win32') {
    // Linux（共用 Hermes，12-02）：改用 Hermes cron no-agent 排程（setup.sh 建）：qa-runner、qa-notion、qa-chores、qa-backup
    // 12-04 起排程建在 qa profile，要用 -p qa 才列得到
    const prof = process.env.QA_PROFILE || 'qa';
    const r = run(HERMES.endsWith('.mjs') ? process.execPath : HERMES, [...(HERMES.endsWith('.mjs') ? [HERMES] : []), '-p', prof, 'cron', 'list']);
    // 一個排程一段（空行隔開），段落第一行有 [paused] 就是暫停。12-17：四個從 12-09 起全是暫停，以前只看名字在不在 → 判 ✓
    const blocks = `${r.stdout || ''}`.split(/\n\s*\n/);
    const s = ['qa-runner', 'qa-notion', 'qa-chores', 'qa-backup'].map((n) => {
      const b = blocks.find((x) => new RegExp(`Name:\\s+${n}\\s*$`, 'm').test(x));
      return `${n}=${!b ? '沒有' : /\[paused\]/.test(b) ? '暫停' : '有'}`;
    });
    const ok = r.status === 0 && s.every((x) => x.endsWith('=有'));
    return { ok, note: r.status === 0 ? s.join('、') : `hermes cron list 失敗：${(r.stderr || '').trim().slice(0, 120)}`, fix: ok ? '' : '在容器裡重跑 bash /opt/data/qa/setup.sh（會補建缺的排程）；暫停的用 hermes -p qa cron resume' };
  }
  const r = run('powershell', ['-NoProfile', '-Command', "Get-ScheduledTask -TaskName QA_NotionWatch,QA_JobCloser -ErrorAction SilentlyContinue | ForEach-Object { $_.TaskName + '=' + $_.State }"]);
  const s = (r.stdout || '').trim().split(/\r?\n/).filter(Boolean);
  const ok = s.length === 2 && s.every((x) => /=Running$/.test(x));
  return { ok, note: s.join('、') || '找不到排程', fix: ok ? '' : '本機常駐：node scripts/jobs/daemons.mjs（12-03 起不提供排程安裝腳本）' };
});

// 排程有在跑不等於有做成：看每個排程最近一次跑完的結束碼（12-29：發 issue、追 issue 失敗上百次，畫面都是 ✓）
await check('定時工作上次有做成', () => {
  const NAME = { runner: '認領工單', notion: '看 Notion 缺陷', chores: '發 issue、追 issue、整理每輪結果', backup: '備份看板' };
  const bad = Object.keys(NAME).flatMap((n) => {
    const f = paths.state(`cron-${n}.log`);
    const r = fs.existsSync(f) ? lastRun(fs.readFileSync(f, 'utf8')) : null;
    return r?.code ? [{ n, ...r }] : [];
  });
  return { ok: !bad.length, note: bad.map((b) => `「${NAME[b.n]}」${b.at} 失敗：${b.why.slice(0, 160)}`).join('；') || '都有做成',
    fix: bad.length ? `看 ${bad.map((b) => paths.state(`cron-${b.n}.log`)).join('、')}${bad.some((b) => /\bgh\b.*ENOENT/.test(b.why)) ? '；這台沒有裝 gh（GitHub 命令列）' : ''}` : '' };
});

// ④ 各模組缺陷、③ 輪次的資料（11-27 起 scripts/office/dashboard_data.mjs 直接讀 results/rounds＋Notion，不再靠 5180 平台服務）
await check('Notion 缺陷表的欄位都在', () => {
  const r = spawnSync(process.execPath, ['scripts/notion/bug_tracker.mjs', 'check-schema'], { cwd: ROOT, encoding: 'utf8', timeout: 60000, windowsHide: true });
  return { ok: r.status === 0, note: (r.stdout + r.stderr).trim().split('\n').pop(), fix: 'node scripts/notion/bug_tracker.mjs ensure-schema（只加欄位，不動資料）' };
});
await check('儀表板資料讀得到（④ 各模組缺陷、③ 輪次）', async () => {
  const r = spawnSync(process.execPath, ['scripts/office/dashboard_data.mjs', 'dashboard'], { cwd: ROOT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  let d = null;
  try { d = JSON.parse(r.stdout); } catch { /* 下面當錯誤 */ }
  const err = !d ? (r.stderr || '沒有輸出').trim().split('\n').pop() : d.known?.error || d.map?.error || '';
  const rounds = d?.map?.rounds?.length ?? 0;
  return { ok: !err && rounds > 0, note: err || `${rounds} 輪（results/rounds）`, fix: err ? '看錯誤：多半是 .env 的 NOTION_TOKEN' : rounds ? '' : 'node scripts/round/round_summary.mjs --all --commit' };
});

// 看板模式（QA_QUEUE=kanban，契約_只用Hermes看板.md）：工單靠 qa_runner 認領，它沒在跑＝工單永遠排隊；
// Hermes 自動更新可能改掉看板內部函式 → 接口對不上時 runner 會拒絕開跑，這裡先抓出來
const { queueMode, kanban } = await import('../runner/kanban.mjs');
if (queueMode() === 'kanban') {
  await check('看板接口跟這版 Hermes 對得上', () => {
    const r = kanban('check');
    return { ok: r.ok === true, note: r.ok ? `看板 ${r.board}、工單卡指派 ${r.lane}` : (r.missing || []).join('、') || r.why || JSON.stringify(r),
      fix: r.ok ? '' : 'Hermes 更新改了內部函式：跑 scripts/runner/test_kanban_adapter.py，照失敗的地方改 scripts/runner/kanban_adapter.py' };
  });
  await check('qa_runner 在跑（認領工單卡）', () => {
    const lock = paths.flows('qa_runner.lock');
    const pid = fs.existsSync(lock) ? Number(String(fs.readFileSync(lock, 'utf8')).match(/\d+/)?.[0]) : 0;
    if (process.platform !== 'win32') {
      // Linux：qa-runner 排程每分鐘跑一次 --once、跑完就結束，pid 本來就不在；看 lock 檔有沒有在 3 分鐘內被重寫
      const min = fs.existsSync(lock) ? (Date.now() - fs.statSync(lock).mtimeMs) / 60e3 : Infinity;
      const ok = min <= 3;
      return { ok, note: ok ? `${Math.round(min * 60)} 秒前認領過一輪` : min === Infinity ? '從沒跑過' : `${Math.round(min)} 分鐘沒跑（排程應該每分鐘一次）`,
        fix: ok ? '' : '看上面「定時工作在跑」的 qa-runner 是不是暫停：hermes -p qa cron resume <id>' };
    }
    let alive = false;
    try { if (pid) { process.kill(pid, 0); alive = true; } } catch { /* 沒在跑 */ }
    return { ok: alive, note: alive ? `pid ${pid}` : pid ? `lock 檔的 pid ${pid} 已經不在` : '沒有 lock 檔（從沒開過）',
      fix: alive ? '' : '本機：node scripts/jobs/daemons.mjs（看板模式會一起顧 qa_runner）' };
  });
}

// AI 有沒有回答，跟流程裡的 AI 步驟用同一套判斷（ask_ai.mjs oneshotOutcome）：12-17 Hermes 印「Your message was not sent」
// 結束碼卻是 0，這裡以前只看結束碼＋有輸出 → 誤判 ✅
const AI_FIX = '到容器跑 hermes doctor；看 Hermes 模型設定（hermes/profile.json）';
if (!quick) {
  await check(`AI 叫得醒（${QA_PROFILE} 單次對話）`, async () => {
    const r = await askOnce(QA_PROFILE, '健康檢查：只回一個字「好」，不要用任何工具', { timeoutMs: 120000, maxTurns: 1 });
    return { ok: true, note: `回了「${r.text.slice(0, 20)}」` };
  });
} else {
  // 畫面的「檢查」不叫 AI（要 30～60 秒），改看最近一次流程叫 AI 的結果
  await check('最近一次叫 AI 有回答', () => {
    const last = fs.existsSync(AI_LAST_CALL()) ? JSON.parse(fs.readFileSync(AI_LAST_CALL(), 'utf8')) : null;
    if (!last) return { ok: true, unknown: true, note: '還沒有紀錄（流程叫過一次 AI 後才看得到）' };
    const when = stamp(last.at);
    return { ok: last.ok, note: last.ok ? `${when} 有回答` : `${when} 沒回答：${last.why.slice(0, 140)}`, fix: last.ok ? '' : AI_FIX };
  });
}

const bad = results.filter((r) => !r.ok).length;
const sec = (ms) => Math.round(ms / 100) / 10;
if (asJson) console.log(JSON.stringify({ ok: !bad, items: results.map((r) => ({ name: r.name, ok: r.ok, unknown: r.unknown, note: r.note || '', fix: r.ok ? '' : r.fix || '', sec: sec(r.ms) })) }));
else {
  for (const r of results) console.log(`${r.unknown ? '➖' : r.ok ? '✅' : '❌'} ${r.name}｜${r.note}（${sec(r.ms)} 秒）${!r.ok && r.fix ? `\n   → ${r.fix}` : ''}`);
  console.log(bad ? `\n${bad} 項不正常` : '\nHermes 正常');
}
process.exitCode = bad ? 1 : 0;
