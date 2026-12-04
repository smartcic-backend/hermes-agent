/**
 * 材料包缺陷線索分類（只讀）：把 <包>/_deep/*.json 的 findings 分成三類，同一頁同一支 API 同一狀態碼合併成一筆。
 *   環境限制      符合 config/known_env_limits.txt
 *   已知缺陷      符合 config/known_defects.txt（Notion 已有單，不判失敗）
 *   表單驗證擋下  400／422：後端擋下填的值，擋得對（材料包填值太笨）
 *   要看          其他（5xx 不在清單、404、沒有狀態碼的前端錯誤）→ 要人判斷，先查 Notion Bug Tracker
 * 不刪任何線索：原始檔不動，只產分類結果。契約：專案管理/契約_材料包加速.md
 *
 * 用法（專案根目錄）：node scripts/round/classify_findings.mjs [--out=state/materials/<日期>] [--json]
 *   印出「要看」逐筆、另兩類只給數字；寫 <包>/缺陷線索.json（--save= 換位置；explore.mjs 收尾讀它）
 *
 * 前端 console 的 4xx：10-30 以後的材料包會帶 API 路徑（f.api）；更早的只能看狀態碼和頁。
 */
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../lib/paths.mjs';

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

export function loadLimits(file = paths.config('known_env_limits.txt')) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [page, api, status, why, by] = l.split('|').map((s) => s.trim());
      return { page, api, status, why, by };
    });
}

// 一筆線索 → { method, api, status }；console 錯誤從訊息裡抓狀態碼
const parse = (f) => {
  const m = f.detail.match(/^(GET|POST|PUT|PATCH|DELETE) (\S+) → (\d{3})/);
  if (m) return { method: m[1], api: m[2], status: m[3] };
  const s = f.detail.match(/status(?: of|"\s*:)\s*(\d{3})/);
  // deep_explore 10-30 起：console 錯誤同一步有同狀態碼的 API 會記在 f.api（「POST /x/」）
  const [method = '', api = ''] = (f.api || '').split(' ');
  return { method, api, status: s ? s[1] : '' };
};

export function classify(deepDir, limits = loadLimits(), known = loadLimits(paths.config('known_defects.txt'))) {
  const groups = new Map();
  for (const file of fs.readdirSync(deepDir).filter((f) => f.endsWith('.json'))) {
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(deepDir, file), 'utf8')); } catch { continue; }
    if (!d.findings?.length) continue;
    // api-5xx 和它對應的 console「Failed to load resource」是同一次錯誤：同一條點擊路徑上有 api-5xx 時，那條路徑的 console 同狀態碼錯誤併進去
    const apiByPath = new Map();
    // 系統跳的錯誤訊息（「刪除失敗」，沒有狀態碼）也併進同一條路徑的 api-5xx：11-05 RAS Token 同步排程 刪除跳「刪除失敗」，
    //   其實是已知環境限制 syncidmvpntoken-scheduler 500，卻因為訊息沒帶 API 被算成「要看」、判成失敗
    for (const f of d.findings) if (f.kind === 'api-5xx') {
      apiByPath.set(`${f.path.join('>')}|${parse(f).status}`, parse(f));
      if (!apiByPath.has(`${f.path.join('>')}|`)) apiByPath.set(`${f.path.join('>')}|`, parse(f));
    }
    for (const f of d.findings) {
      let p = parse(f);
      if (f.kind !== 'api-5xx') p = { ...p, ...(apiByPath.get(`${f.path.join('>')}|${p.status}`) || {}) };
      const key = `${d.page}|${p.method} ${p.api}|${p.status}|${p.status ? '' : f.detail.slice(0, 80)}`;
      const g = groups.get(key) || { page: d.page, method: p.method, api: p.api, status: p.status, sample: f.detail.split('\n')[0].slice(0, 160), paths: [], count: 0 };
      g.count++;
      if (g.paths.length < 3) g.paths.push(f.path.join(' > '));
      groups.set(key, g);
    }
  }
  // 狀態碼欄寫「訊息:<字串>」＝比對沒有狀態碼的前端錯誤訊息（11-05 CVE弱點資產查詢 CVE 字典空、前端 TypeError）
  const sameStatus = (l, g) => (l.status.startsWith('訊息:') ? !g.status && g.sample.includes(l.status.slice(3)) : l.status === g.status);
  const hit = (list, g) => list.find((l) => (l.page === '*' || l.page === g.page) && (l.api === '*' || g.api.includes(l.api)) && sameStatus(l, g));
  return [...groups.values()].map((g) => {
    const lim = hit(limits, g);
    if (lim) return { ...g, kind: '環境限制', why: lim.why };
    // Notion 已有單（config/known_defects.txt）：回報過了，不再算要看（使用者 11-05 QC-10）
    const kd = hit(known, g);
    if (kd) return { ...g, kind: '已知缺陷', why: kd.why, link: kd.by };
    if (['400', '422'].includes(g.status)) return { ...g, kind: '表單驗證擋下' };
    // 「[pageerror] Object」＝Element 表單 validate() 沒過丟出的 reject、「[pageerror] cancel」＝確認框按取消丟出的 reject：
    //   都是前端沒接住的正常結果（11-05 資產組態與風險 › 資產組態範本管理、機關總覽管理 複製→儲存，表單沒填對）
    if (!g.status && /^\[pageerror\] (Object|cancel)$/.test(g.sample)) return { ...g, kind: '表單驗證擋下' };
    return { ...g, kind: '要看' };
  });
}

// 直接執行時：印報告、寫 <包>/缺陷線索.json
if (process.argv[1] && path.resolve(process.argv[1]) === paths.scripts('round', 'classify_findings.mjs')) {
  const OUT = path.resolve(getArg('out', paths.state('materials', new Date().toLocaleDateString('sv-SE'))));
  const rows = classify(path.join(OUT, '_deep'));
  const SAVE = path.resolve(getArg('save', path.join(OUT, '缺陷線索.json')));
  fs.writeFileSync(SAVE, JSON.stringify(rows, null, 2));
  const raw = rows.reduce((n, r) => n + r.count, 0);
  const by = (k) => rows.filter((r) => r.kind === k);
  console.log(`缺陷線索：原始 ${raw} 筆 → 合併後 ${rows.length} 筆（環境限制 ${by('環境限制').length}、已知缺陷 ${by('已知缺陷').length}、表單驗證擋下 ${by('表單驗證擋下').length}、要看 ${by('要看').length}）`);
  for (const r of by('要看')) console.log(`  要看：${r.page}　${r.method ? `${r.method} ${r.api} → ` : ''}${r.status || '（沒有狀態碼）'}　×${r.count}　例：${r.paths[0]}${r.status ? '' : `　${r.sample}`}`);
  console.log(`結果：${path.relative(process.cwd(), SAVE)}`); // layout-ok: 印給使用者看，相對他目前的資料夾
}
