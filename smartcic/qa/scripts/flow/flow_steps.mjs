// 固定流程的步驟表（唯一一份在 flow_steps.json；辦公室 plugin_api.py 也直接讀那份 json，11-27 使用者：只留一份）
import fs from 'node:fs';

export const FLOWS = JSON.parse(fs.readFileSync(new URL('./flow_steps.json', import.meta.url), 'utf8'));
// { 節點名: 中文名 }，照 json 的順序
export function stepNames(flow) {
  if (!FLOWS[flow]) throw new Error(`flow_steps.json 沒有「${flow}」`);
  return Object.fromEntries(FLOWS[flow].map(([key, , what]) => [key, what]));
}
