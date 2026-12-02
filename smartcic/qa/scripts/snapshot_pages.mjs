// 拍畫面（page_snapshot.mjs）要拍哪些頁。11-24 使用者：拍畫面只開頁不點，不該跟著探索排除危險頁，
// 否則「比對文件」選到上傳類、系統設定那幾頁會「沒東西可比」。
//   來源＝頁面目錄（scripts/flow/catalog.mjs，辦公室選頁用的那份）∪ scripts/explore_pages.txt（含註解行）
//   扣掉＝scripts/explore_exclude.txt 裡「整個模組」的 exclude（範圍外：tgipwebui、dataplatform…）；單頁的 exclude 照拍
// 探索不碰哪些頁只看 explore_exclude.txt，這裡不管。
import fs from 'node:fs';

/** 純函式（單元測試用）：listText＝explore_pages.txt 內容、catalogUrls＝目錄的網址、excludeText＝explore_exclude.txt 內容 */
export function pickPages(listText, catalogUrls, excludeText, only = '') {
  const fromList = listText.split(/\r?\n/).map((l) => l.replace(/^#\s*/, '').split(/\s/)[0]).filter((l) => l.startsWith('/') && l.includes('#'));
  const outMods = excludeText.split(/\r?\n/).map((l) => l.trim().split(/\s+/)).filter(([k, p]) => k === 'exclude' && p && !p.includes('/')).map(([, p]) => p.toLowerCase());
  const modOf = (u) => (u.split('/').filter(Boolean)[0] || '').toLowerCase();
  // only：逗號分隔；含 # 的是完整網址＝只拍那一頁（比對文件指定頁用，11-24），不含 # 的＝網址含這段字
  const o = only.toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
  const hit = (u) => o.some((x) => (x.includes('#') ? u === x : u.includes(x)));
  return [...new Set([...catalogUrls, ...fromList])]
    .filter((u) => u.startsWith('/') && u.includes('#') && !outMods.includes(modOf(u)))
    .filter((u) => !o.length || hit(u.toLowerCase()));
}

export async function snapshotPages(only = '') {
  const { catalog } = await import('./flow/catalog.mjs');
  const urls = catalog().flatMap((m) => (m.pages || []).map((p) => p.url));
  return pickPages(fs.readFileSync('scripts/explore_pages.txt', 'utf8'), urls, fs.readFileSync('scripts/explore_exclude.txt', 'utf8'), only);
}
