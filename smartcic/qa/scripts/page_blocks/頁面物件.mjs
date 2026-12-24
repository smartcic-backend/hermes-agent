// 頁面物件模型（實測篩選參數、列操作、視窗欄位…；gen_pom／pom_mismatch／batch2 寫）
// → pom/models/<名>.json、pom/pages/<名>頁.ts、pom/review/<名>.md、tests/specs/_pom_smoke/<名>.smoke.spec.ts（產出物，不進 git）
import fs from 'node:fs';
import { renderPom } from '../pom-gen/render_pom.mjs';

export default {
  區塊: ['頁面物件'],
  順序: 1,
  產出(meta, { root, dirs }) {
    const model = meta.頁面物件;
    if (!model?.name) return {};
    // 錄影沒錄到查詢條件（listBody）→ 用探索開頁時記的（metadata API.列表查詢條件，同一支 API 才用；12-15）
    const q = meta.API?.列表查詢條件;
    if (!model.listBody && q?.內容 && model.listApi && q.API === model.listApi) { model.listBody = (({ path: _p, ...rest }) => rest)(q.內容); model.listMethod = 'POST'; } // 沒標 POST，測試會用 GET 問（405）
    // 錄影、實測都沒記到方法 → 看探索記的「開頁打的」：這支 API 只用 POST 就是 POST。沒標會等 GET 等到逾時（弱點查詢 V03，12-24）
    const 方法 = new Set((meta.API?.開頁打的 || []).map((x) => x.split(' ')).filter(([, u]) => model.listApi && u?.split('?')[0] === model.listApi).map(([m]) => m));
    if (!model.listMethod && 方法.size === 1 && 方法.has('POST')) model.listMethod = 'POST';
    const r = renderPom(model, dirs, { root });
    fs.writeFileSync(r.files.model, JSON.stringify(model, null, 2), 'utf8');
    return r.files;
  },
};
