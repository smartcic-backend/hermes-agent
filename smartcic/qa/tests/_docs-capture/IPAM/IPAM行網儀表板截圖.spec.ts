// IPAM行動網路管理 › 儀表板 文件截圖（2026-10-16 由固網組接手，行網組 f8 同意）
// 整頁大圖與 IPv6 頁都不框（規範二：整頁不框；kit 的儀表板步驟會依標籤判斷）。只看不改。
import { runDocs, type Doc, type Step, 儀表板步驟, 元件步驟, 懸浮步驟, 能力卡 } from './ipam-doc-kit';

// 可支援配發能力拍 IP v4（2026-10-16 曾改拍 IP v6；使用者確認 IP v4 的 6 vs 剩餘 9 是對的（以大區塊為主的算法）→ 換回 IP v4）
const 能力步驟: Step = 元件步驟('元件-可支援配發能力', '可支援配發能力');

const DOCS: Doc[] = [
  { module: 'IPAM行動網路管理', page: '儀表板', url: '/ipamMobile/#/mobileDashboard', steps: [
    儀表板步驟('儀表板', 'IP v4'),
    元件步驟('元件-總資源', 'Public Pool 總資源'), 元件步驟('元件-YoY', '年度 YoY 變化量'), 元件步驟('元件-配發狀態', '配發狀態'),
    能力步驟,
    // 使用者 2026-10-16 退回：缺可配發數量的滑鼠提示 → 照 IPAM固網管理 › 儀表板「查看可配發網段」，在 IP v4 頁籤停在 /24 那列的數字上
    懸浮步驟('可配發數量提示', (p) => 能力卡(p).locator('td').filter({ hasText: /^\s*[1-9]\d*\s*$/ }).locator('a, span, u, div').last(), '可支援配發能力'),
    元件步驟('元件-Top6', 'Top 6 Pool 高使用率'),
    元件步驟('元件-PrivatePool使用量', 'Private Pool 使用量分析'), 元件步驟('元件-PublicPool使用量', 'Public Pool 使用量分析'),
    儀表板步驟('儀表板IPv6', 'IP v6'),
  ] },
];

runDocs(DOCS);
