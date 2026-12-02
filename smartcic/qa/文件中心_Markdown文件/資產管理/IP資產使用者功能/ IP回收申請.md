此模組提供 IP 資產管理者的維運申請功能，協助管理者針對未使用或需回收的 IP 提出回收申請，並可追蹤申請進度與處理結果。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁用於建立與管理 IP 回收申請，支援立即回收或設定「預回收」時間，讓管理者可先規劃回收時程再由流程處理；送出後可透過頁籤查看申請狀態，包含申請中、已核可、已抽單、已退回，並可針對不同狀態執行檢視、編輯、重新申請或下載申請文件等後續操作。

![圖片](/esmanageapi/media/markdown/資產管理/img/lvcTSnP8.png)

## 新增

用於新增一筆 IP 回收申請，選定要回收的 IP 後填寫申請內容並送出。

![圖片](/esmanageapi/media/markdown/資產管理/img/jMas8hU9.png)

新增表單可用網段/關鍵字方式挑選回收 IP，並可設定是否啟用預回收；啟用預回收時，可指定預回收時間，讓系統在指定時間點依流程進行回收處理。

![圖片](/esmanageapi/media/markdown/資產管理/img/wyMexP0Q.png)

## 申請中

用於查看已送出且尚在處理中的回收申請，方便掌握每筆申請的內容、回收數量與目前進度。

![圖片](/esmanageapi/media/markdown/資產管理/img/OIIsgfax.png)

### 編輯

用於調整該筆申請內容（例如申請說明、預回收設定或回收清單等），更新後仍會以申請中狀態持續流轉。

![圖片](/esmanageapi/media/markdown/資產管理/img/uOBmRx4p.png)

### 抽單

用於撤回該筆申請，讓申請停止處理並轉為已抽單狀態保留紀錄。

![圖片](/esmanageapi/media/markdown/資產管理/img/9Jx6z4cn.png)

點擊後會有彈跳視窗警告使用者是否確定抽單。

![圖片](/esmanageapi/media/markdown/資產管理/img/c1yTcsKk.png)

### 下載PDF

用於下載該筆申請的 PDF 文件，便於留存或提供外部簽核/稽核使用。

![圖片](/esmanageapi/media/markdown/資產管理/img/xxadZz1J.png)

## 已核可

用於查看已核可並完成處理的回收申請結果，方便後續追溯申請內容與回收紀錄。

![圖片](/esmanageapi/media/markdown/資產管理/img/yfGaFiWi.png)

### 檢視

用於查看該筆申請的內容與處理結果明細，包含本次回收的 IP 清單與相關資訊。

![圖片](/esmanageapi/media/markdown/資產管理/img/Ypirj7vf.png)

## 已抽單

用於查看已撤回的申請紀錄，方便確認哪些申請已取消且不再處理。

![圖片](/esmanageapi/media/markdown/資產管理/img/qaig6zJu.png)

### 重新申請

用於將已抽單的申請重新開啟，可重新調整回收 IP 與預回收設定後再次送出。

![圖片](/esmanageapi/media/markdown/資產管理/img/4ldIkH3X.png)

### 檢視

用於查看該筆申請撤回前的原內容與原回收清單，便於重新申請時比對與調整。

![圖片](/esmanageapi/media/markdown/資產管理/img/Ypirj7vf.png)

## 已退回

用於查看被退回的申請，並保留退回原因供申請人補正。

![圖片](/esmanageapi/media/markdown/資產管理/img/dbX6OU4P.png)

### 重新申請

用於依退回原因補正內容，可重新調整回收 IP、申請說明與預回收設定後再次送出。

![圖片](/esmanageapi/media/markdown/資產管理/img/4ldIkH3X.png)

### 檢視

用於查看原申請內容、原回收清單與退回原因，方便釐清問題並完成補正。

![圖片](/esmanageapi/media/markdown/資產管理/img/Ypirj7vf.png)

# 按鈕功能

## 進階搜尋

用於在各頁籤清單中快速定位特定申請，可依申請序號、申請人員、申請說明、申請時間區間、預回收時間區間、是否預回收、核準人員、退回原因等條件篩選，確認後會更新清單結果。

![圖片](/esmanageapi/media/markdown/資產管理/img/VS4d8S9H.png)

## 匯出 Excel

用於將目前清單結果匯出為 Excel 檔案，方便離線保存或後續彙整。匯出內容會以**目前清單顯示的結果**為準。

![圖片](/esmanageapi/media/markdown/資產管理/img/AMyqPRy1.png)