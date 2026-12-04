// Hermes 健康檢查：改完 Hermes 相關的東西（外掛、profile、gateway）一律跑這支，壞了當場知道，不要等使用者用到才發現。
// 11-13 使用者：外掛整個卡住（plugin 'qa-map' did not answer within 60s）是 a9 截圖時才發現；之前只用另開的 9137 儀表板驗，沒驗桌面版走的 gateway。
//
//   node scripts/hermes_health.mjs            全部（含叫 QA 的 AI 一次，約 30～60 秒）
//   node scripts/hermes_health.mjs --quick    不叫 AI（setup.mjs --plugins-only 後自動跑這個）
//
// 結束碼：0 全部正常；1 有項目不正常（逐項印出原因與建議）。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesBin, hermesHome } from './hermes_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERMES_HOME = hermesHome();
const HERMES = hermesBin();
const GATEWAY = process.env.HERMES_GATEWAY_URL || 'http://127.0.0.1:9120';
const quick = process.argv.includes('--quick');
const run = (cmd, args, timeout = 60000) => spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout });
const results = [];
const check = async (name, fn) => {
  const t0 = Date.now();
  try { const r = await fn(); results.push({ name, ok: r.ok, note: r.note, fix: r.fix, ms: Date.now() - t0 }); } catch (e) { results.push({ name, ok: false, note: e.message, ms: Date.now() - t0 }); }
};

await check('gateway 在跑', () => {
  const r = run(HERMES, ['gateway', 'status']);
  const ok = /process running/i.test(r.stdout || '');
  return { ok, note: (r.stdout || r.stderr || '').trim().split('\n').find((l) => /running|stopped|not/i.test(l)) || '讀不到狀態', fix: ok ? '' : '問使用者後跑 hermes gateway restart（先確認看板沒有卡在跑）' };
});

await check('gateway API 有回應', async () => {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 10000);
  try { const r = await fetch(`${GATEWAY}/api/health`, { signal: c.signal }); const j = await r.json(); return { ok: !!j.ok, note: `${r.status} v${j.version || '?'}` }; } finally { clearTimeout(t); }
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
  return { ok: !diff.length, note: diff.length ? diff.map((l) => l.trim()).join('；') : '一致', fix: diff.length ? '從原資料夾跑 node hermes/setup.mjs --plugins-only，再重開桌面版' : '' };
});

await check('定時工作在跑（notion_watch、job_closer…）', () => {
  if (process.platform !== 'win32') {
    // Linux（共用 Hermes，12-02）：改用 Hermes cron no-agent 排程（setup.sh 建）：qa-runner、qa-notion、qa-chores、qa-backup
    // 12-04 起排程建在 qa profile，要用 -p qa 才列得到
    const prof = process.env.QA_PROFILE || 'qa';
    const r = run(HERMES.endsWith('.mjs') ? process.execPath : HERMES, [...(HERMES.endsWith('.mjs') ? [HERMES] : []), '-p', prof, 'cron', 'list']);
    const out = `${r.stdout || ''}`;
    const s = ['qa-runner', 'qa-notion', 'qa-chores', 'qa-backup'].map((n) => `${n}=${out.includes(n) ? '有' : '沒有'}`);
    const ok = r.status === 0 && s.every((x) => x.endsWith('=有'));
    return { ok, note: r.status === 0 ? s.join('、') : `hermes cron list 失敗：${(r.stderr || '').trim().slice(0, 120)}`, fix: ok ? '' : '在容器裡重跑 bash /opt/data/qa/setup.sh（會補建缺的排程）；暫停的用 hermes -p qa cron resume' };
  }
  const r = run('powershell', ['-NoProfile', '-Command', "Get-ScheduledTask -TaskName QA_NotionWatch,QA_JobCloser -ErrorAction SilentlyContinue | ForEach-Object { $_.TaskName + '=' + $_.State }"]);
  const s = (r.stdout || '').trim().split(/\r?\n/).filter(Boolean);
  const ok = s.length === 2 && s.every((x) => /=Running$/.test(x));
  return { ok, note: s.join('、') || '找不到排程', fix: ok ? '' : '本機常駐：node scripts/daemons.mjs（12-03 起不提供排程安裝腳本）' };
});

// ④ 各模組缺陷、③ 輪次的資料（11-27 起 scripts/dashboard_data.mjs 直接讀 results/rounds＋Notion，不再靠 5180 平台服務）
await check('儀表板資料讀得到（④ 各模組缺陷、③ 輪次）', async () => {
  const r = spawnSync(process.execPath, ['scripts/dashboard_data.mjs', 'dashboard'], { cwd: ROOT, encoding: 'utf8', timeout: 90000, windowsHide: true });
  let d = null;
  try { d = JSON.parse(r.stdout); } catch { /* 下面當錯誤 */ }
  const err = !d ? (r.stderr || '沒有輸出').trim().split('\n').pop() : d.known?.error || d.map?.error || '';
  const rounds = d?.map?.rounds?.length ?? 0;
  return { ok: !err && rounds > 0, note: err || `${rounds} 輪（results/rounds）`, fix: err ? '看錯誤：多半是 .env 的 NOTION_TOKEN' : rounds ? '' : 'node scripts/round_summary.mjs --all --commit' };
});

// 看板模式（QA_QUEUE=kanban，契約_只用Hermes看板.md）：工單靠 qa_runner 認領，它沒在跑＝工單永遠排隊；
// Hermes 自動更新可能改掉看板內部函式 → 接口對不上時 runner 會拒絕開跑，這裡先抓出來
const { queueMode, kanban } = await import('./runner/kanban.mjs');
if (queueMode() === 'kanban') {
  await check('看板接口跟這版 Hermes 對得上', () => {
    const r = kanban('check');
    return { ok: r.ok === true, note: r.ok ? `看板 ${r.board}、工單卡指派 ${r.lane}` : (r.missing || []).join('、') || r.why || JSON.stringify(r),
      fix: r.ok ? '' : 'Hermes 更新改了內部函式：跑 scripts/runner/test_kanban_adapter.py，照失敗的地方改 scripts/runner/kanban_adapter.py' };
  });
  await check('qa_runner 在跑（認領工單卡）', () => {
    const lock = path.join(process.env.FLOW_STATE_DIR || path.join(ROOT, 'state', 'flows'), 'qa_runner.lock');
    const pid = fs.existsSync(lock) ? Number(String(fs.readFileSync(lock, 'utf8')).match(/\d+/)?.[0]) : 0;
    let alive = false;
    try { if (pid) { process.kill(pid, 0); alive = true; } } catch { /* 沒在跑 */ }
    return { ok: alive, note: alive ? `pid ${pid}` : pid ? `lock 檔的 pid ${pid} 已經不在` : '沒有 lock 檔（從沒開過）',
      fix: alive ? '' : process.platform === 'win32' ? '本機：node scripts/daemons.mjs（看板模式會一起顧 qa_runner）' : '看 docker compose ps／logs' };
  });
}

if (!quick) {
  const QA_PROFILE = process.env.QA_PROFILE || 'qa';
  await check(`AI 叫得醒（${QA_PROFILE} 單次對話）`, () => {
    const r = run(HERMES, ['-p', QA_PROFILE, 'chat', '-Q', '--oneshot', '--max-turns', '1', '-q', '健康檢查：只回一個字「好」，不要用任何工具'], 120000);
    const out = (r.stdout || '').split('\n').filter((l) => l.trim() && !/^session_id:/.test(l.trim())).join(' ').trim();
    const ok = r.status === 0 && out.length > 0;
    return { ok, note: ok ? `回了「${out.slice(0, 20)}」` : `結束碼 ${r.status}：${(r.stderr || out).replace(/\x1b\[[0-9;]*m/g, '').trim().slice(0, 160)}`, fix: ok ? '' : '看 Hermes 模型設定（hermes/profile.json）或 hermes doctor' };
  });
}

for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.name}｜${r.note}${r.ok ? '' : r.fix ? `\n   → ${r.fix}` : ''}（${Math.round(r.ms / 100) / 10} 秒）`);
const bad = results.filter((r) => !r.ok).length;
console.log(bad ? `\n${bad} 項不正常` : '\nHermes 正常');
process.exitCode = bad ? 1 : 0;
