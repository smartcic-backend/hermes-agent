#!/usr/bin/env node
// 本機開發用：從 .112 把頁面知識（系統知識/頁面/）scp 下來，再照它重產頁面物件（12-11 第一件）。
// 知識正本只在 .112（scripts/lib/knowledge_store.mjs），本機這份是唯讀副本：不要在本機改，要改在 .112 開材料更新。
//   node scripts/knowledge/sync.mjs            拉下來、換掉本機那份、重產頁面物件
//   node scripts/knowledge/sync.mjs --check    只看本機的跟 .112 差幾天（不拉）
// 設定（.env）：KNOWLEDGE_REMOTE＝<帳號>@<.112 位址>:<專案在 .112 的路徑>/系統知識/頁面
//   例：KNOWLEDGE_REMOTE=user@10.x.x.112:/srv/hermes/data/qa/系統知識/頁面（要能用 ssh key 登入，不問密碼）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { ROOT } from '../lib/paths.mjs';
import { KNOWLEDGE_DIR, isStore } from '../lib/knowledge_store.mjs';
import { buildPom } from '../pom-gen/build_pom.mjs';
loadEnv();

const STAMP = () => path.join(KNOWLEDGE_DIR(), '.同步時間');

export function sync({ remote = process.env.KNOWLEDGE_REMOTE, run = spawnSync, root = ROOT } = {}) {
  if (!remote) throw new Error('.env 沒有 KNOWLEDGE_REMOTE（<帳號>@<.112>:<路徑>/系統知識/頁面），不知道去哪拉');
  if (isStore(root)) throw new Error('這台的 系統知識/頁面 是知識庫正本（有 .git），不能用同步蓋掉');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'knowledge-'));
  // scp -r <remote>/. 不是每個版本都認；拉整個資料夾再換
  const r = run('scp', ['-q', '-r', '-o', 'BatchMode=yes', remote, tmp], { encoding: 'utf8', windowsHide: true, timeout: 600_000 });
  if (r.status) throw new Error(`scp 失敗：${(r.stderr || '').trim() || `結束碼 ${r.status}`}`);
  const got = path.join(tmp, path.basename(remote.replace(/\/+$/, '')));
  if (!fs.existsSync(got) || !fs.readdirSync(got).some((m) => fs.statSync(path.join(got, m)).isDirectory())) throw new Error(`拉下來是空的：${got}`);
  fs.rmSync(path.join(got, '.git'), { recursive: true, force: true }); // 版本紀錄留在 .112
  const dir = KNOWLEDGE_DIR(root);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  fs.renameSync(got, dir);
  fs.writeFileSync(path.join(dir, '.同步時間'), new Date().toISOString());
  const n = fs.readdirSync(dir).filter((m) => fs.statSync(path.join(dir, m)).isDirectory()).reduce((s, m) => s + fs.readdirSync(path.join(dir, m)).filter((f) => f.endsWith('.json')).length, 0);
  const built = buildPom({ root });
  return { pages: n, pom: built.length };
}

/** 本機的副本多久沒同步（天）；沒同步過回 null */
export function staleDays(root = ROOT) {
  try { return (Date.now() - Date.parse(fs.readFileSync(path.join(KNOWLEDGE_DIR(root), '.同步時間'), 'utf8'))) / 86_400_000; } catch { return null; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    if (process.argv.includes('--check')) {
      const d = staleDays();
      console.log(isStore() ? '這台是知識庫正本（.112），不用同步' : d == null ? '本機的頁面知識沒同步過：跑 node scripts/knowledge/sync.mjs' : `本機的頁面知識 ${d.toFixed(1)} 天前同步`);
    } else {
      const r = sync();
      console.log(`同步好了：${r.pages} 頁的知識，重產 ${r.pom} 頁的頁面物件`);
    }
  } catch (e) { console.error(`[知識同步] ${e.message}`); process.exit(1); }
}
