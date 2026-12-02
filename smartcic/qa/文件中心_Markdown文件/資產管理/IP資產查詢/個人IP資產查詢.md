此模組提供 IP 資產管理者常用的外部資料查閱功能，協助管理者彙整多個來源的回報資訊，快速掌握資產狀態與差異。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現 IP 資產，並整合 nmap、Agent、snmp、rapid7、wsus、siem 等外部資料來源的回報狀態；使用者可用 ip、Hostname 等條件快速定位指定 IP，並透過外部資料提示與詳細資料視窗，查看各來源的明細內容與資料差異。

![圖片](/esmanageapi/media/markdown/資產管理/img/W7d1sb2n.png)

## 外部資料

若欄位內出現資訊按鈕，可點選進入該外部資料的明細查看，資訊按鈕顏色代表最後回報時間：**藍色 3 天內、黃色 7 天內、紅色 7 天以上**。

![圖片](/esmanageapi/media/markdown/img/5PsBJ4kg.png)

用於查看指定 IP 的外部資料明細，並以頁籤區分不同資訊面向，方便逐項核對與比對來源差異。

### 基本資料

呈現該 IP 的基本資訊摘要，方便先確認目標資產是否正確（例如 Hostname、系統架構、MacAddress 等）。

![圖片](/esmanageapi/media/markdown/資產管理/img/bytUUwr3.png)

### 詳細資料

提供更細的項目列表，需先在左側選擇項目名稱後，右側才會顯示對應內容，其內容會以表單的方式呈現。

![圖片](/esmanageapi/media/markdown/資產管理/img/EKCKrFI1.png)

### nmap、snmp、rapid7

呈現 nmap、snmp、rapid7 回報的資料明細與紀錄內容，方便查看掃描結果與相關欄位內容。

![圖片](/esmanageapi/media/markdown/資產管理/img/14Hkoong.png)

### 資料來源比較

用於同頁對照不同來源回報的內容差異，協助快速確認各來源資料是否一致，以及最近同步/更新時間。

![圖片](/esmanageapi/media/markdown/資產管理/img/3SXvLoXN.png)

# 按鈕功能

## 分類過濾

用於針對外部資料來源進行快速篩選（nmap 到 siem），勾選後可只顯示具備該來源資料或符合條件的 IP，方便聚焦特定來源的資產清單。

![圖片](/esmanageapi/media/markdown/資產管理/img/W0PMK5JR.png)

## 進階搜尋

用於以多條件縮小清單範圍，常見可依 ip、Hostname、作業系統、使用狀態、一級維運、二級維運等條件篩選；確認後會更新清單結果，方便快速找到要查閱外部資料的目標 IP。

![圖片](/esmanageapi/media/markdown/資產管理/img/yyS19dew.png)