// AI 自動修測試的護欄（12-29 使用者：AI 可以直接改測試）：只准改「怎麼操作」，不准改「怎樣算對」。
//   changedStandard(before, after)  驗收標準有沒有被動到 → 回問題清單（空＝沒動）
//   diffLines(before, after)        改了哪幾行（給人看）
// 比文字不比語意：斷言裡的定位方式改了也算動到，寧可交給人看。

// 一段程式裡的每個 expect(…)….toXxx(…)，照出現的順序，空白收成一格
export function expects(src) {
  const out = [];
  for (const m of src.matchAll(/\bexpect\b(?=\s*[.(])/g)) {
    let i = m.index + 6;
    for (;;) {
      const link = src.slice(i).match(/^\s*(\.\s*[\w$]+\s*)*(?=\()/);
      if (!link) break;
      i = closing(src, i + link[0].length);
    }
    out.push(src.slice(m.index, i).replace(/\s+/g, ' '));
  }
  return out;
}
// 拿掉註解（把斷言註解掉＝刪掉）；字串裡的 // 不算註解
export function noComments(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') { const a = i; for (i++; i < s.length && s[i] !== c; i++) if (s[i] === '\\') i++; out += s.slice(a, i + 1); }
    else if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; out += '\n'; }
    else if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i + 2) + 1 || s.length; }
    else out += c;
  }
  return out;
}
// 從左括號走到配對的右括號後面；字串、樣板裡的括號不算
function closing(s, i) {
  let depth = 0;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') { for (i++; i < s.length && s[i] !== c; i++) if (s[i] === '\\') i++; }
    else if (c === '(') depth++;
    else if (c === ')' && !--depth) return i + 1;
  }
  return i;
}

const count = (s, re) => (s.match(re) || []).length;
// 讓測試「看起來過」的寫法：變多就擋
const DODGE = [[/\btest\s*\.\s*(skip|fixme|only|fail)\b/g, 'test.skip／fixme／only／fail'], [/\.catch\s*\(|\bcatch\s*[({]/g, '把錯誤吃掉的 catch'], [/\bif\s*\(|\?\s*await\b/g, '條件判斷'], [/\breturn\b/g, '提早 return']];

export function changedStandard(rawBefore, rawAfter) {
  const before = noComments(rawBefore), after = noComments(rawAfter);
  const bad = [];
  const a = expects(before), b = expects(after);
  const gone = minus(a, b), added = minus(b, a);
  if (gone.length || added.length) bad.push(`驗收標準（expect）被改了：${[...gone.map((x) => `少了 ${x.slice(0, 80)}`), ...added.map((x) => `多了 ${x.slice(0, 80)}`)].slice(0, 4).join('；')}`);
  for (const [re, what] of DODGE) if (count(after, re) > count(before, re)) bad.push(`多了${what}`);
  if (count(after, /\btest\s*\(/g) < count(before, /\btest\s*\(/g)) bad.push('測試變少了');
  return bad;
}
function minus(a, b) { const left = [...b]; return a.filter((x) => { const i = left.indexOf(x); if (i < 0) return true; left.splice(i, 1); return false; }); }

export function diffLines(before, after, max = 12) {
  const L = (s) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const a = L(before), b = L(after);
  const d = [...minus(a, b).map((x) => `- ${x.slice(0, 160)}`), ...minus(b, a).map((x) => `+ ${x.slice(0, 160)}`)];
  return d.length > max ? [...d.slice(0, max), `…還有 ${d.length - max} 行`] : d;
}
