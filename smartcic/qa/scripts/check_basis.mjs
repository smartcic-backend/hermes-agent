// 業務測試要寫斷言的依據（12-11，tests/basis.ts）：tests/specs/_api、_flow 底下每支 .spec.ts 都要有
//   依據('…')（整支檔）或 annotation { type: '依據', description: '…' }（單條），而且開頭只能是
//   「操作說明 <模組>：」「使用者 YYYY-MM-DD 回答：」「推測：」。
// 還沒補的舊檔記在 check_basis.baseline.json（只能變少）；新寫或從 baseline 拿掉的檔沒寫 → check_basis.test.mjs 失敗。
//
//   node scripts/check_basis.mjs            列出沒寫依據、寫錯格式的檔
//   node scripts/check_basis.mjs --update   補完一批後，把 baseline 更新成現況（只會刪，不該變多）
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/paths.mjs';

export const BASELINE = path.join(ROOT, 'scripts', 'check_basis.baseline.json');
// 同 tests/basis.ts 的 BASIS_RE（那邊是 TS，這裡不 import）
export const BASIS_RE = /^(操作說明 \S+：|使用者 \d{4}-\d{2}-\d{2} 回答：|推測：)\S/;

const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);

export function specFiles(root = ROOT) {
  return ['_api', '_flow'].flatMap((k) => walk(path.join(root, 'tests', 'specs', k)))
    .filter((f) => f.endsWith('.spec.ts')).map((f) => path.relative(root, f).replace(/\\/g, '/')).sort();
}

/** 一支檔的原始碼 → { ok, bad: [格式不對的依據文字] }；ok＝至少一個依據、而且每個都合格式 */
export function checkSource(src) {
  const found = [
    ...[...src.matchAll(/依據\(\s*(['"`])([\s\S]*?)\1\s*\)/g)].map((m) => m[2]),
    ...[...src.matchAll(/type:\s*['"]依據['"]\s*,\s*description:\s*(['"`])([\s\S]*?)\1/g)].map((m) => m[2]),
  ];
  const bad = found.filter((d) => !BASIS_RE.test(d));
  return { ok: found.length > 0 && !bad.length, found: found.length, bad };
}

export function scan(root = ROOT) {
  return specFiles(root).map((f) => ({ file: f, ...checkSource(fs.readFileSync(path.join(root, f), 'utf8')) })).filter((r) => !r.ok);
}

export const loadBaseline = (file = BASELINE) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return []; } };

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const miss = scan();
  if (process.argv.includes('--update')) {
    const before = loadBaseline();
    const now = miss.filter((r) => !r.bad.length).map((r) => r.file);
    const added = now.filter((f) => !before.includes(f));
    if (added.length) { console.error(`baseline 只能變少，這些是新的（補上依據，不要加進 baseline）：\n  ${added.join('\n  ')}`); process.exit(1); }
    fs.writeFileSync(BASELINE, `${JSON.stringify(now, null, 1)}\n`);
    console.log(`baseline：${before.length} → ${now.length} 支`);
  } else {
    for (const r of miss) console.log(`${r.bad.length ? `格式不對（${r.bad.join('｜')}）` : '沒寫依據'}：${r.file}`);
    console.log(`共 ${miss.length} 支（baseline ${loadBaseline().length} 支）`);
  }
}
