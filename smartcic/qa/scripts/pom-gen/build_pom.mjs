#!/usr/bin/env node
// 頁面 metadata → 全部產出物（不開瀏覽器；兩台機器產出一樣）。每頁跑 scripts/page_blocks/ 每個外掛的「產出」：
//   頁面物件 → pom/models、pom/pages、pom/review、tests/specs/_pom_smoke；畫面篩選 → tests/specs/_data/篩選畫面。
// 期望狀態：產出跟 metadata 對齊——這次沒產、上次有產的（頁面或區塊從 metadata 拿掉了）刪掉。
//   上次產了哪些記在 pom/.產出清單.json；手寫的檔（儀表板頁面物件、試點 spec）從來不在清單裡，不會刪。
//   node scripts/pom-gen/build_pom.mjs [--check]   --check：產到暫存資料夾跟現有比，不一樣就列出、結束碼 1（不寫檔）
import fs from 'node:fs';
import { forget } from '../lib/read_cache.mjs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../lib/paths.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { 外掛們 } from '../page_blocks/index.mjs';

export const POM_DIRS = (root = ROOT) => ({ models: path.join(root, 'pom', 'models'), pages: path.join(root, 'pom', 'pages'), review: path.join(root, 'pom', 'review'), smoke: path.join(root, 'tests', 'specs', '_pom_smoke'), filter: path.join(root, 'tests', 'specs', '_data', '篩選畫面') });
const 清單檔 = (dirs) => path.join(path.dirname(dirs.models), '.產出清單.json');

/** 回 [{ name, files }]（有頁面物件的頁）；順便刪掉上次有產、這次沒產的檔 */
export function buildPom({ root = ROOT, dirs = POM_DIRS(root) } = {}) {
  const out = [];
  const 這次 = new Set();
  for (const page of metaPages({ root })) {
    let meta;
    try { meta = JSON.parse(fs.readFileSync(page.file, 'utf8')); } catch { continue; }
    const files = {};
    for (const x of 外掛們) if (x.產出) Object.assign(files, x.產出(meta, { root, dirs, page, files }));
    for (const f of Object.values(files)) 這次.add(path.relative(root, f).split(path.sep).join('/'));
    if (meta.頁面物件?.name) out.push({ name: meta.頁面物件.name, files });
  }
  const 上次 = fs.existsSync(清單檔(dirs)) ? JSON.parse(fs.readFileSync(清單檔(dirs), 'utf8')) : [];
  for (const f of 上次) if (!這次.has(f)) fs.rmSync(path.join(root, f), { force: true });
  fs.writeFileSync(清單檔(dirs), JSON.stringify([...這次].sort(), null, 1));
  forget('pomModels', 'catalog'); // 頁面物件換了：這個程序之後讀到新的
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (process.argv.includes('--check')) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'build_pom-'));
    const norm = (s) => s.replace(/\r/g, '').split('\n').filter((l) => !/^import .* from '/.test(l)).join('\n'); // import 路徑不同不算
    const diff = [];
    for (const { name, files } of buildPom({ dirs: POM_DIRS(tmp) })) {
      for (const [k, f] of Object.entries(files)) {
        const cur = path.join(ROOT, path.relative(tmp, f));
        const a = fs.existsSync(cur) ? fs.readFileSync(cur, 'utf8') : null;
        const b = fs.readFileSync(f, 'utf8');
        if (a == null || (k === 'model' ? JSON.stringify(JSON.parse(a)) !== JSON.stringify(JSON.parse(b)) : norm(a) !== norm(b))) diff.push(`${name}：${k}${a == null ? '（現在沒有）' : ''}`);
      }
    }
    console.log(diff.length ? `跟 metadata 產的不一樣 ${diff.length} 個：\n${diff.join('\n')}` : '一樣');
    process.exit(diff.length ? 1 : 0);
  }
  console.log(`從 metadata 產了 ${buildPom().length} 頁`);
}
