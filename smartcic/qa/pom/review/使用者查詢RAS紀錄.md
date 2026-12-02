# 使用者查詢RAS紀錄 Page Object 審核單

產生時間：2026-10-07T10:51:56.757Z　頁面：`/vpnaudit/#/apiaudit`

來源：錄製腳本 （無）；探索 `state\deep-explore\vpnaudit___apiaudit.json`；實測 有

## ⚠️ 產生時的問題

- 錄製推不出列表 API，開頁時自己看到的：GET /fwauditapi/vpntoken/apiaudit/
- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

- 「建立時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 篩選欄位「使用者部門」→ API 參數 `user_department_display__icontains`
- 篩選欄位「使用者帳號」→ API 參數 `username__icontains`
- 篩選欄位「使用者名稱」→ API 參數 `user_display_name__icontains`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/使用者查詢RAS紀錄.smoke.spec.ts --workers=1
```
