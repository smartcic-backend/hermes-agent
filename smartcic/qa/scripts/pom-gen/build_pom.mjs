#!/usr/bin/env node
// 從頁面 metadata 產全部的頁面物件（12-11 第一件：頁面物件只從知識產，不開瀏覽器；兩台機器產出一樣）。
//   metadata（系統知識/頁面/<模組>/<頁名>.json）的「頁面物件」＝模型（實測的篩選參數、列操作提示文字、視窗欄位…），
//   這支把它展開成 pom/models/<名>.json、pom/pages/<名>頁.ts、pom/review/<名>.md、tests/specs/_pom_smoke/<名>.smoke.spec.ts。
//   這四種都是產出物、不進 git；手寫的頁面物件（儀表板、卡片頁那類，metadata 沒有「頁面物件」）不動。
//   node scripts/pom-gen/build_pom.mjs [--check]   --check：只比，產出跟現有不一樣就列出、結束碼 1（不寫檔）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../lib/paths.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { renderPom } from './render_pom.mjs';

export const POM_DIRS = (root = ROOT) => ({ models: path.join(root, 'pom', 'models'), pages: path.join(root, 'pom', 'pages'), review: path.join(root, 'pom', 'review'), smoke: path.join(root, 'tests', 'specs', '_pom_smoke') });

/** 全部有「頁面物件」的 metadata → 產出。回 [{ name, files }] */
export function buildPom({ root = ROOT, dirs = POM_DIRS(root) } = {}) {
  const out = [];
  for (const p of metaPages({ root })) {
    let meta;
    try { meta = JSON.parse(fs.readFileSync(p.file, 'utf8')); } catch { continue; }
    const model = meta.頁面物件;
    if (!model?.name) continue;
    // 錄影沒錄到查詢條件（listBody）→ 用探索開頁時記的（metadata API.列表查詢條件，同一支 API 才用；12-15）
    const q = meta.API?.列表查詢條件;
    if (!model.listBody && q?.內容 && model.listApi && q.API === model.listApi) model.listBody = (({ path: _p, ...rest }) => rest)(q.內容);
    const r = renderPom(model, dirs, { root });
    fs.writeFileSync(r.files.model, JSON.stringify(model, null, 2), 'utf8');
    out.push({ name: model.name, files: r.files });
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (process.argv.includes('--check')) {
    // 產到暫存資料夾、跟現有比（import 路徑不同不算）
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'build_pom-'));
    const sub = { models: path.join(tmp, 'pom', 'models'), pages: path.join(tmp, 'pom', 'pages'), review: path.join(tmp, 'pom', 'review'), smoke: path.join(tmp, 'tests', 'specs', '_pom_smoke') };
    const real = POM_DIRS();
    const norm = (s) => s.replace(/\r/g, '').split('\n').filter((l) => !/^import .* from '/.test(l)).join('\n');
    const diff = [];
    for (const { name, files } of buildPom({ dirs: sub })) {
      for (const [k, f] of Object.entries(files)) {
        const cur = path.join(real[k === 'page' ? 'pages' : k === 'model' ? 'models' : k], path.basename(f));
        const a = fs.existsSync(cur) ? fs.readFileSync(cur, 'utf8') : null;
        const b = fs.readFileSync(f, 'utf8');
        if (a == null || (k === 'model' ? JSON.stringify(JSON.parse(a)) !== JSON.stringify(JSON.parse(b)) : norm(a) !== norm(b))) diff.push(`${name}：${k}${a == null ? '（現在沒有）' : ''}`);
      }
    }
    console.log(diff.length ? `跟 metadata 產的不一樣 ${diff.length} 個：\n${diff.join('\n')}` : '一樣');
    process.exit(diff.length ? 1 : 0);
  }
  const r = buildPom();
  console.log(`從 metadata 產了 ${r.length} 頁的頁面物件（pom/models、pom/pages、pom/review、tests/specs/_pom_smoke）`);
}
