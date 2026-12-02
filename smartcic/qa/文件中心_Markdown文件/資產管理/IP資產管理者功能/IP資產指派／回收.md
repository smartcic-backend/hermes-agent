此頁以清單方式呈現 IP 資產資料，提供管理者針對單筆或多筆 IP 執行指派/維運調整/回收等作業，並可查看外部資料來源（nmap、Agent、snmp、rapid7、wsus、siem）回報狀態。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現 IP 資產的主要資訊（例如 IP、Hostname、一級維運），並顯示各外部資料來源的回報狀態（nmap、Agent、snmp、rapid7、wsus、siem），方便管理者快速判斷該 IP 目前的資料完整度與資產狀態，並可直接在表單中針對**單一**或**多個** IP 進行 **清除使用**、**變更負責人** 或 **回收** 等管理操作。

![圖片](/esmanageapi/media/markdown/img/YycHwMK1.png)

## 清除使用

清除外部資料（Agent、Rapid7、WSUS、SIEM、NMap），並將 IP 變更為「**未使用**」狀態。

![圖片](/esmanageapi/media/markdown/img/hSymOwrK.png)

按下後會有彈跳視窗 **警告使用者** 使否確認操作。

![圖片](/esmanageapi/media/markdown/img/qZJfNTkg.png)

## 指派

![圖片](/esmanageapi/media/markdown/img/DYnaX9Ae.png)

按下後會有彈跳視窗可以對指定 IP 指派一級維運、Hostname、二級維運及其指派原因。

![圖片](/esmanageapi/media/markdown/img/nRVS7XGf.png)

## 變更負責人

變更該此 IP 的負責人。

![圖片](/esmanageapi/media/markdown/img/ixkeGDKE.png)

按下後會有彈跳視窗，讓使用者可以更改此 IP 的一級或二級維運及其更改原因。

![圖片](/esmanageapi/media/markdown/img/LJwR1w7F.png)

## 回收

清除一級維運/二級維運與相關資料，並將 IP 回復為「未配發 / 未使用」狀態。

![圖片](/esmanageapi/media/markdown/img/MKhEGJXk.png)

按下後會有彈跳視窗 **警告使用者** 使否確認操作，並提供回收原因。

![圖片](/esmanageapi/media/markdown/img/wFZSYjrN.png)

## 多選未指派的 IP

若 IP 尚未指派一級維運，選擇多個 IP 後可以在右上的 **批量指派** 進行多個 IP 指派。

![圖片](/esmanageapi/media/markdown/img/nOcIfyTQ.png)

## 多選已指派的 IP

若 IP 已指派一級維運，選擇多個 IP 後可以在右上的 **清除使用**、**變更負責人**、**回收** 進行多個 IP 操作。

![圖片](/esmanageapi/media/markdown/img/DqsI0Ou3.png)

# 按鈕功能

## 外部資料

若欄位內出現資訊按鈕，可點選進入該外部資料的明細查看，資訊按鈕顏色代表最後回報時間：**藍色 3 天內、黃色 7 天內、紅色 7 天以上**。

![圖片](/esmanageapi/media/markdown/img/5PsBJ4kg.png)

在這邊可以看到 nmap、snmp、rapid7 的比較視窗，上面的標籤可以選查看哪一個外部資料。

![圖片](/esmanageapi/media/markdown/img/1vfshoP2.png)

Agent 資訊和其他的外部資料不一樣，進入此頁面可以查看該 Agent 的詳細資料。

### 基本資料

顯示該主機的基本硬體/系統資訊與 Agent 版本資訊（例如 Hostname、CPU、記憶體、廠牌/型號、系統類型/架構、作業系統版本、開機時間等）。

![圖片](/esmanageapi/media/markdown/img/eyqZA1HG.png)

### 資安查核

顯示資安檢查項目的結果（例如 NTP、網路分享、密碼原則等），並提供每個檢查項目的輸出內容與狀態，方便確認是否符合要求。

![圖片](/esmanageapi/media/markdown/img/Rx3aS8CH.png)

### 詳細資料

以「項目名稱」分類呈現 Agent 回報的詳細資料。左側清單中 **沒有反灰** 的項目可點擊切換，右側會顯示該項目的明細表格內容，方便逐項查看細節。

![圖片](/esmanageapi/media/markdown/img/wTsDm0rk.png)

## 分類過濾

表頭提供 nmap、Agent、snmp、rapid7、wsus、siem 等勾選欄位。勾選後，清單會只保留「該欄位有資料」的項目。

![圖片](/esmanageapi/media/markdown/img/9ekk6Jg8.png)

## 進階搜尋

用於選擇條件（例如 IP、Hostname、作業系統、標籤等）快速篩選清單資料，協助你縮小查詢範圍、只保留符合條件的結果。

![圖片](/esmanageapi/media/markdown/資產管理/img/zkPs77Me.png)