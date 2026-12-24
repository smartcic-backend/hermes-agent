// 探索不動的資料列（12-11 使用者：系統設定的其他頁要探索，只是不要刪到 admin）。
// config/explore_protect.txt 一行一條：<頁網址前綴> <列上出現這個字就不動>。這幾頁的列上按鈕（編輯、刪除、停用…）、
// 勾這一列的框、表頭全選、批次按鈕（會先勾第一列）都不點；探索自己登入的帳號（TEST_USERNAME）一律也算。
// 回 null＝這一頁沒有要保護的。字要整個詞：admin 擋 admin、admin(姓名)，不擋 sysadmin、qa_admin。
export const protectWords = (text, pagePath) => String(text).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  .map((l) => l.split(/\s+/)).filter(([page, word]) => word && pagePath.startsWith(page)).map(([, word]) => word);

export function protectPattern(text, pagePath, username = '') {
  const words = protectWords(text, pagePath);
  if (!words.length) return null;
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^A-Za-z0-9_])(${[...new Set([...words, username].filter(Boolean))].map(esc).join('|')})(?![A-Za-z0-9_])`, 'i');
}
