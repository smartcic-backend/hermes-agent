# IPAM固網變更歷程 Page Object 審核單

產生時間：2026-11-12T05:26:33.635Z　頁面：`/ipamFixed/#/fixedHistory`

來源：錄製腳本 `tests/_docs-capture/IPAM/_histprobe2.spec.ts`；探索 `state\materials\2026-11-05\_deep\ipamFixed___fixedHistory.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

- 「操作時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 篩選欄位「操作對象」→ API 參數 `target_display__icontains`
- 篩選欄位「操作者」→ API 參數 `operator_display_name`
- 列表上方切換「網段配發／Pool管理」→ API 參數 `domain_type`（網段配發=public_ip_allocation、Pool管理=public_ip_pool）
- 列表上方下拉「全部操作類型」→ API 參數 `action_type`

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

（探索沒走到任何有標題的視窗）

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IPAM固網變更歷程.smoke.spec.ts --workers=1
```
