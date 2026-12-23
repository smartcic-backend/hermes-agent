/**
 * 同一個欄位，兩個版本叫法不同（2026-12-22 使用者：「一級維運」「負責人」都會用到，因為有兩個版本）。
 * 頁面物件、測試只記一種叫法；找畫面上的標題、欄位、表頭、標籤、選項時，同一組裡的叫法都算對。
 * 只放確定是「同一個東西換名字」的；長的寫前面（「第二負責人」要先於「負責人」被認出來）。
 */
const 同名組: string[][] = [
  ['二級維運', '第二負責人'],
  ['一級維運', '負責人'],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const 全部叫法 = 同名組.flat().sort((a, b) => b.length - a.length);
const 找叫法 = new RegExp(全部叫法.map(escape).join('|'), 'g');
const 所屬組 = new Map(同名組.flatMap((組, i) => 組.map((名) => [名, i] as const)));

/** 叫法本身：是別的叫法的結尾時，前面不能接那一段（「負責人」不能比中「第二負責人」，12-22 篩選面板實測兩格都中） */
const 單一叫法 = (名: string) => {
  const 前綴 = 全部叫法.filter((長) => 長 !== 名 && 長.endsWith(名)).map((長) => 長.slice(0, -名.length));
  return 前綴.map((p) => `(?<!${escape(p)})`).join('') + escape(名);
};

/** 文字 → 正規式片段：特殊字元跳脫，裡面出現的叫法換成「同組任一個」 */
export function 名稱樣式(文字: string): string {
  let out = '';
  let last = 0;
  for (const m of 文字.matchAll(找叫法)) {
    out += escape(文字.slice(last, m.index));
    out += `(?:${同名組[所屬組.get(m[0])!]!.map(單一叫法).join('|')})`;
    last = m.index! + m[0].length;
  }
  return out + escape(文字.slice(last));
}

/** 給 hasText 用：含這段文字（叫法不同也算） */
export function 名稱(文字: string): RegExp {
  return new RegExp(名稱樣式(文字));
}

/** 整段文字相同（叫法不同也算） */
export function 同名(a: string, b: string): boolean {
  return new RegExp(`^${名稱樣式(a)}$`).test(b);
}

/**
 * 只是剛好含「負責人」、不是一級維運另一種叫法的詞（協辨單的「目前負責人」「申請者/負責人類型」）：檢查混用前先拿掉
 */
const 不算 = ['目前負責人', '負責人類型'];

export type 混用 = { 舊叫法: string[]; 新叫法: string[] };

/**
 * 同一個範圍（一個視窗、一頁的列表＋篩選）裡兩個版本的叫法有沒有混在一起：
 * 每組第一個是舊版叫法（一級維運），其餘是新版（負責人）。兩邊都出現＝混用，回出現的字；沒混用回 null。
 * 範圍要小：選單名稱「資產負責人變更」兩版都叫這個，跟舊版視窗裡的「一級維運」放一起比會誤報。
 */
export function 叫法混用(文字們: string[]): 混用 | null {
  const 舊 = new Set<string>();
  const 新 = new Set<string>();
  for (const 原文 of 文字們) {
    const t = 不算.reduce((s, w) => s.split(w).join(' '), 原文);
    for (const [舊名, ...新名] of 同名組) {
      if (new RegExp(單一叫法(舊名!)).test(t)) 舊.add(原文.trim());
      if (新名.some((n) => new RegExp(單一叫法(n)).test(t))) 新.add(原文.trim());
    }
  }
  return 舊.size && 新.size ? { 舊叫法: [...舊], 新叫法: [...新] } : null;
}
