// ARIA 快照 → 頁面結構（欄位、輸入、按鈕、頁籤…，不含資料）。
// 原本在 diff_pages.mjs，2026-10-22 搬出來給 compare_materials.mjs 共用（diff_pages.mjs 一載入就會開始跑，不能直接 import）。
const norm = (n) => n.replace(/[-]/g, '').replace(/\s*Sort by .*$/, '').replace(/^\*\s*/, '').replace(/\s*[:：]\s*$/, '').replace(/\s+/g, ' ').trim();
// 名字裡有兩位數以上的數字（筆數、日期、單號）多半是資料，不算結構
const isData = (n) => /\d{2,}/.test(n) || /^\d+$/.test(n) || /列\s*\/\s*共\s*\d+\s*列/.test(n);
const KIND = { columnheader: '欄位', textbox: '輸入', combobox: '輸入', spinbutton: '輸入', searchbox: '輸入', checkbox: '勾選', switch: '開關', radio: '選項', button: '按鈕', tab: '頁籤', heading: '標題' };
const SKIP = /^- (cell|gridcell|listbox|option|tooltip|menu|complementary|row "(?![^"]*columnheader))/;
export function structure(yaml) {
  const out = new Map(); // `${kind}:${name}` → { kind, name, required }
  const menu = new Map(); // '#/route' → 名稱
  const lines = yaml.split(/\r?\n/);
  let skipIndent = -1;
  let inMenu = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const indent = line.search(/\S/);
    const t = line.trim();
    if (inMenu >= 0 && indent <= inMenu) inMenu = -1;
    if (inMenu >= 0) {
      const u = t.match(/^- \/url: "?(#\/[^"]*)"?/);
      const name = lines[i - 1]?.trim().match(/^- link "\s*([^"]*)"/)?.[1];
      if (u && name) menu.set(u[1], name.trim());
      continue;
    }
    if (skipIndent >= 0 && indent > skipIndent) continue;
    skipIndent = -1;
    if (/^- complementary/.test(t)) { inMenu = indent; continue; }
    // 資料列：row 底下是 cell 的整段跳過（表頭那列底下是 columnheader，保留）
    if (/^- row /.test(t) && /^- (cell|gridcell)/.test(lines[i + 1]?.trim() ?? '')) { skipIndent = indent; continue; }
    if (SKIP.test(t) && !/^- row /.test(t)) { skipIndent = indent; continue; }
    const m = t.match(/^- (\w+)(?: "((?:[^"\\]|\\.)*)")?/);
    if (!m || !KIND[m[1]]) continue;
    let name = m[2] ?? '';
    if (!name) name = lines[i + 1]?.trim().match(/^- \/placeholder: (.+)/)?.[1] ?? '';
    const required = /^\*/.test(name.trim()) || /^"?\*/.test(name);
    name = norm(name);
    if (!name || isData(name)) continue;
    out.set(`${KIND[m[1]]}:${name}`, { kind: KIND[m[1]], name, required });
  }
  return { items: out, menu };
}

export function diffItems(a, b) {
  const gone = [...a.keys()].filter((k) => !b.has(k)).map((k) => a.get(k));
  const added = [...b.keys()].filter((k) => !a.has(k)).map((k) => b.get(k));
  const req = [...a.keys()].filter((k) => b.has(k) && a.get(k).required !== b.get(k).required)
    .map((k) => `「${b.get(k).name}」${b.get(k).required ? '改成必填' : '改成不必填'}`);
  return { gone, added, req };
}
