// 把 QA 的 Hermes 設定套用到這台：qa profile 的 SOUL.md、設定、外掛都由這支寫（看板描述 12-03 拿掉：卡片都由程式直接指定給誰，用不到 Hermes 自動派工），不手改（契約_Hermes設定產生.md）。
// 12-02 起沒有「員工」：AI 只在固定流程（LangGraph）的幾個節點被叫，規則在各節點的 skill（skills/），
// SOUL.md 只寫這個 profile 的用途、照問題附的 skill 做。可重複跑。
//
//   node hermes/setup.mjs            套用
//   node hermes/setup.mjs --dry-run  只印要做什麼，不改任何東西
//
// Hermes 執行檔：HERMES_BIN → %LOCALAPPDATA%\hermes\bin\hermes.exe → PATH 上的 hermes。
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesBin, hermesHome } from '../scripts/lib/hermes_paths.mjs';
import { ROOT as REPO_ROOT } from '../scripts/lib/paths.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// 磁碟機代號統一大寫：從 VS Code 終端機跑時是 c:\，別處是 C:\，寫進 plugin_api.py 的路徑不同 → 健康檢查一直報「跟 repo 不一致」（11-13）
const ROOT = REPO_ROOT.replace(/^[a-z]:/, (d) => d.toUpperCase());
const ROOT_FWD = ROOT.replace(/\\/g, '/');
const DRY = process.argv.includes('--dry-run');
const { profiles: STAFF, 模型: MODEL } = JSON.parse(fs.readFileSync(path.join(HERE, 'profile.json'), 'utf8'));

const HERMES = hermesBin();

// 回傳 { ok, out }；Hermes 的錯誤訊息寫在 stderr，失敗時一起帶出來
function hermes(args) {
  try {
    return { ok: true, out: execFileSync(HERMES, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
  } catch (e) {
    return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}`.trim() };
  }
}

function profileHome(p) {
  const r = hermes(['profile', 'show', p]);
  return r.ok ? (r.out.match(/^Path:\s*(.+)$/m) || [])[1]?.trim() : null;
}

function soul(s) {
  return `# QA 固定流程的 AI（${s.profile}）

<!-- 由 hermes/setup.mjs 產生，不要手改。規則不寫在這裡：每一步的做法在 skills/<skill>/SKILL.md -->

你是 QA 平台固定流程（LangGraph）裡會用到 AI 的那幾步；這個 profile 負責：${s.用途}。

工作資料夾：${ROOT_FWD}

- 流程叫你時，問題開頭會附「這一步的做法（skill：…）」：照那份做，只回問題要的格式。不用另外讀 CLAUDE.md 或其他規則檔。
- 看板卡上寫了 skill（例如 analyze-failure）：用 skills 工具載入那份照做。
- 問題沒給的資料不要猜；拿不定就照 skill 寫的保守做法回，或在看板卡上 block、寫清楚要人決定什麼。
- 不要開新看板卡、不要改工單或缺陷狀態：下一步做什麼由流程程式決定。
- - 有人直接在對話裡要你做事（重測、測某頁、比對文件…）：用 skills 工具載入 open-job 照做——確認後用 scripts/flow/open_job.mjs 開成工單，不自己跑。例外：使用者明確說「直接測」「不要開單」時，才照 open-job 的「直接測」那一節自己跑。問問題就直接回答。
- 一律繁體中文。
`;
}

const settings = (s) => [
  // 模型只看 profile.json「模型」（D30）；profile create --clone 會沿用建立當下的模型，不可靠
  ...(MODEL ? [['model.default', MODEL.default], ['model.provider', MODEL.provider], ['auxiliary.approval.provider', MODEL.approval.provider], ['auxiliary.approval.model', MODEL.approval.model]] : []),
  ['memory.memory_enabled', 'false'],
  ['memory.user_profile_enabled', 'false'],
  ['skills.creation_nudge_interval', '0'],
  ['skills.external_dirs', JSON.stringify([`${ROOT_FWD}/skills`])],
  // 「工具」：看板員工能用的工具集（Hermes 看板員工吃 platform_toolsets.cli）。沒寫＝不動。
  // 11-12 D37：缺陷員只判斷、回一行 JSON，拿掉 terminal／file（M1b 讀原始碼、試錯建單 22 次）
  ...(s.工具 ? [['platform_toolsets.cli', JSON.stringify(s.工具)]] : []),
  // 12-03：寫測試直接用 Playwright MCP 探路（跟測試同一套定位／等待），不用 Hermes 的 browser 工具。
  // Hermes 只啟動 -t 點名的 MCP（看板派的 AI 照 profile 的「工具」），所以只有 write_test.mjs 帶 playwright-test 時才開，判斷類節點不會多等
  ...(s.playwrightMcp ? [['mcp_servers.playwright-test', JSON.stringify({
    // Windows 的 npx 是 .cmd，要經過 cmd；容器（Linux）直接跑 npx
    ...(process.platform === 'win32'
      ? { command: 'cmd', args: ['/c', 'npx', 'playwright', 'run-test-mcp-server'] }
      : { command: 'npx', args: ['playwright', 'run-test-mcp-server'] }),
    cwd: ROOT_FWD,
    // 跟 playwright.config.ts 一樣先載入 fixtures 攔截邏輯（CLAUDE.md 已知的坑 3）
    // PLAYWRIGHT_BROWSERS_PATH 要寫進來：Hermes 開 MCP 只傳 PATH／HOME 等白名單環境變數，不寫的話容器裡找不到 setup.sh 裝的 Chromium
    env: {
      NODE_OPTIONS: '--require ./scripts/lib/alias-fixtures.cjs', PW_MCP_SESSION: '1',
      ...(process.env.PLAYWRIGHT_BROWSERS_PATH ? { PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH } : {}),
    },
    timeout: 900,
    connect_timeout: 120,
  })]] : []),
];

let failed = 0;
// 改完 Hermes 一律跑健康檢查（11-13 使用者：外掛卡住要等人用到才發現）；--no-health 給 hermes_health.mjs 自己比對外掛時用，免得繞回來
const health = (args) => {
  if (DRY || process.argv.includes('--no-health')) return 0;
  console.log('\n── 健康檢查');
  return spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'office', 'hermes_health.mjs'), ...args], { stdio: 'inherit', windowsHide: true }).status || 0;
};
if (process.argv.includes('--plugins-only')) {
  console.log('\n── 外掛');
  syncPlugins();
  console.log(`\n完成${DRY ? '（--dry-run，沒改任何東西）' : ''}；桌面版要重開才會載入新外掛`);
  process.exit(failed ? 1 : health(['--quick']));
}
for (const s of STAFF) {
  console.log(`\n── ${s.profile}`);

  let home = profileHome(s.profile);
  if (!home) {
    console.log(`  建立 profile（複製目前 profile 的模型設定）`);
    if (!DRY) {
      const r = hermes(['profile', 'create', s.profile, '--clone', '--no-alias', '--description', s.用途]);
      if (!r.ok) { console.log(`  ✗ 建不起來：${r.out}`); failed++; continue; }
      home = profileHome(s.profile);
    }
  }

  // 12-04：Claude 訂閱外掛（模型 provider 靠它）只裝在 QA 的 profile；要先裝好，下面設 model.provider 才找得到。
  // 目錄名是外掛 manifest 的名字 claude-subscription-directsdk-experimental（目錄上的名字沒有 -experimental）；
  // 它是 model-provider，Hermes 直接載入，不用加進 plugins.enabled。登入：qa profile .env 的 CLAUDE_CODE_OAUTH_TOKEN（setup.sh 第 5 步檢查）
  if (MODEL?.provider?.startsWith('claude-subscription-directsdk')) {
    const sdk = 'claude-subscription-directsdk';
    const have = home && ['claude-subscription-directsdk-experimental', sdk].some((d) => fs.existsSync(path.join(home, 'plugins', d)));
    console.log(`  外掛 ${sdk} ${have ? '已裝' : '安裝'}`);
    if (!have && !DRY) {
      const r = hermes(['-p', s.profile, 'plugins', 'install', sdk, '--enable']);
      if (!r.ok) { console.log(`  ✗ 裝不起來 ${sdk}：${r.out}`); failed++; }
    }
  }

  const soulPath = home && path.join(home, 'SOUL.md');
  const text = soul(s);
  const same = soulPath && fs.existsSync(soulPath) && fs.readFileSync(soulPath, 'utf8') === text;
  console.log(`  SOUL.md ${same ? '不用改' : '改寫'}`);
  if (!DRY && !same) fs.writeFileSync(soulPath, text, 'utf8');

  for (const [k, v] of settings(s)) {
    console.log(`  設定 ${k}`);
    if (DRY) continue;
    const r = hermes(['-p', s.profile, 'config', 'set', k, v]);
    if (!r.ok) { console.log(`  ✗ ${k}：${r.out}`); failed++; }
  }
  // playwrightMcp=false 要真的拿掉：只「不設」的話舊的 mcp_servers 還留在 profile，開機照樣等 MCP（11-12 業務流程員卡開機 45 秒）
  if (!s.playwrightMcp) {
    const cur = DRY ? { ok: false } : hermes(['-p', s.profile, 'config', 'get', 'mcp_servers.playwright-test']);
    if (DRY || (cur.ok && cur.out && !/not set|None|null/i.test(cur.out))) {
      console.log('  拿掉 mcp_servers.playwright-test');
      if (!DRY) {
        const r = hermes(['-p', s.profile, 'config', 'unset', 'mcp_servers.playwright-test']);
        if (!r.ok) { console.log(`  ✗ unset mcp_servers.playwright-test：${r.out}`); failed++; }
      }
    }
  }
}

// profile 都建好才裝外掛：外掛只裝進 QA 的 profile（12-03 做法 A）
console.log('\n── 外掛');
syncPlugins();

// 外掛（辦公室畫面等）：原始檔在 hermes/plugins/<名稱>/，複製到 Hermes 的外掛資料夾（11-13 使用者：外掛要進版控，以後只改 repo 這份）。
// plugin_api.py 的佔位字串 __QA_PROJECT_ROOT__ 換成這台的 ROOT（12-04 以前是寫死一串 Windows 路徑再用 regex 換）。Hermes 那邊被人直接改過（跟上次同步的不一樣）→ 先存 .bak-<日期> 再覆蓋。桌面版要重開才載入。
// .js 裡單獨一行「// @@include <相對路徑>」換成那支檔的全文（qa-map：桌面版、網頁版共用 ui.js；兩邊都不能 import 同資料夾的檔）；
// 被 include 的檔（ui.js）本身不複製過去。不加打包工具（11-13）。
// function 宣告（會 hoist）：syncPlugins() 在檔案前段就被呼叫，const 還沒初始化
function includeRe() { return /^([ \t]*)\/\/ @@include (\S+)[ \t]*$/gm; }
function expandIncludes(file, text) {
  return text.replace(includeRe(), (_, indent, rel) => {
    const inc = path.resolve(path.dirname(file), rel);
    if (!fs.existsSync(inc)) throw new Error(`${path.relative(HERE, file)} 要 include 的 ${rel} 不存在`);
    // 用函式 replacer：ui.js 裡的 `$$`、`$&` 不能被 String.replace 當特殊符號吃掉
    return fs.readFileSync(inc, 'utf8').replace(/\r\n/g, '\n').trimEnd().split('\n').map((l) => (l ? indent + l : l)).join('\n');
  });
}
function includedFiles(root) {
  const out = new Set();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (e.name.endsWith('.js')) for (const m of fs.readFileSync(f, 'utf8').matchAll(includeRe())) out.add(path.resolve(d, m[2]));
    }
  };
  walk(root);
  return out;
}
function syncPlugins() {
  const src = path.join(HERE, 'plugins');
  if (!fs.existsSync(src)) return;
  const hhome = hermesHome();
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  // 12-03 做法 A：只裝進 profile.json 的 QA profile，不放根目錄 <HERMES_HOME>/plugins/——
  // 根目錄的外掛每個 profile 都看得到（儀表板找不到 profile 自己的就退回根目錄），共用 Hermes 時別的專案會多一個「自動化測試」分頁。
  // 使用者外掛還要在該 profile 的 plugins.enabled 才會出現（Hermes：不在 enabled 的使用者外掛不載入）。
  const homes = [];
  for (const s of STAFF) {
    const home = profileHome(s.profile);
    if (home) homes.push({ profile: s.profile, root: path.join(home, 'plugins') });
    else console.log(`  外掛 沒裝：profile ${s.profile} 還沒建（跑完整 setup.mjs 會先建）`);
  }
  for (const name of fs.readdirSync(src)) {
    const skip = includedFiles(path.join(src, name));
    // 根目錄的舊副本移到 plugin-backups/（不能留在 plugins/ 底下改名：manifest 名稱還是 qa-map，照樣會被掃到）
    const legacy = path.join(hhome, 'plugins', name);
    if (fs.existsSync(legacy)) {
      const bak = path.join(hhome, 'plugin-backups', `${name}-${stamp}`);
      console.log(`  外掛 ${name}：根目錄的舊副本移到 ${path.relative(hhome, bak).split(path.sep).join('/')}（改成只裝在 QA 的 profile）`);
      if (!DRY) { fs.mkdirSync(path.dirname(bak), { recursive: true }); fs.renameSync(legacy, fs.existsSync(bak) ? `${bak}-${Date.now()}` : bak); }
    }
    for (const { profile, root: dstRoot } of homes) {
    const where = `（profile ${profile}）`;
    const walk = (rel) => {
      for (const e of fs.readdirSync(path.join(src, name, rel), { withFileTypes: true })) {
        const r = path.join(rel, e.name);
        if (e.isDirectory()) { if (e.name !== '__pycache__') walk(r); continue; }
        const full = path.join(src, name, r);
        if (skip.has(path.resolve(full))) continue;
        let text = fs.readFileSync(full);
        if (e.name.endsWith('.js') && /^[ \t]*\/\/ @@include /m.test(text.toString('utf8'))) text = Buffer.from(expandIncludes(full, text.toString('utf8')), 'utf8');
        if (e.name === 'plugin_api.py') text = Buffer.from(text.toString('utf8').replace('r"__QA_PROJECT_ROOT__"', () => `r"${ROOT}"`), 'utf8');
        const dst = path.join(dstRoot, name, r);
        const old = fs.existsSync(dst) ? fs.readFileSync(dst) : null;
        if (old && old.equals(text)) continue;
        console.log(`  外掛 ${name}/${r.split(path.sep).join('/')}${where}${old ? '（更新）' : '（新增）'}`);
        if (DRY) continue;
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        if (old) fs.copyFileSync(dst, `${dst}.bak-${stamp}`);
        fs.writeFileSync(dst, text);
      }
    };
    walk('');
    const enabled = hermes(['-p', profile, 'config', 'get', 'plugins.enabled']);
    if (!(enabled.ok && new RegExp(`(^|[^\\w-])${name}([^\\w-]|$)`).test(enabled.out))) {
      console.log(`  外掛 ${name} 啟用${where}`);
      if (!DRY) {
        const r = hermes(['-p', profile, 'plugins', 'enable', name]);
        if (!r.ok) { console.log(`  ✗ 啟用 ${name}${where}：${r.out}`); failed++; }
      }
    }
    }
  }
  // 外掛程式只在 gateway 重啟時載入外掛；改了後端（plugin_api.py）不重啟就還是舊的（11-13：/pet 404）
  if (!DRY) console.log('  ⚠ 改到 plugin_api.py 要重啟 gateway 才生效（先確認看板沒卡在跑、問使用者）；畫面（.js）重開桌面版就好');
}

// 看板叫起來的員工跑在 gateway 底下，gateway 不重啟就還在用舊設定（11-10：重開桌面版不會重啟 gateway）。
// 有卡在跑就不重啟（會把員工砍掉），只提醒。
function restartGateway() {
  const list = hermes(['kanban', 'list', '--json']);
  let running = [];
  try { running = JSON.parse(list.out || '[]').filter((c) => c.status === 'running'); } catch { /* 讀不到當作沒在跑 */ }
  if (running.length) {
    console.log(`\n⚠ 有 ${running.length} 張卡在跑（${running.map((c) => `${c.assignee} ${c.id}`).join('、')}），沒重啟 gateway；做完後手動跑 hermes gateway restart`);
    return;
  }
  console.log('\n重啟 gateway（看板員工才會用到新設定）');
  const r = hermes(['gateway', 'restart']);
  if (!r.ok) { console.log(`  ✗ ${r.out}`); failed++; }
}
// --no-restart：只改 profile、gateway 由別人重啟（維護 session 不重啟 gateway，11-12 分工）
if (!DRY && !failed && !process.argv.includes('--no-restart')) restartGateway();
else if (!DRY && !failed) console.log('\n--no-restart：沒重啟 gateway；要生效請跑 hermes gateway restart');

console.log(failed ? `\n有 ${failed} 項失敗` : `\n完成${DRY ? '（--dry-run，沒改任何東西）' : ''}`);
process.exit(failed ? 1 : health([]));
