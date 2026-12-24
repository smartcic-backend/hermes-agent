// 工單說明裡的「哪幾頁」：寫（開單）和讀（各流程）只有這一份，格式要改改這裡（12-24：以前開單各寫各的、四個流程各抄一份正規式）。
//   pageRef('弱點管理', { name: '弱點查詢', url: '/vms/#/weaknessQuery' }) → 弱點管理 › 弱點查詢（/vms/#/weaknessQuery）
//   pageUrls(text) → ['/vms/#/weaknessQuery']（照出現順序、不重複）
export const pageRef = (module, { name, url }) => `${module} › ${name}（${url}）`;
export const pageUrls = (text) => [...new Set(String(text || '').match(/\/[A-Za-z]+\/#\/[A-Za-z0-9_/]+/g) || [])];
