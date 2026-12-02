此模組提供使用者進行 IP 配發流程的申請審核與結果查閱功能，協助使用者針對申請中的項目完成配發作業，並追蹤配發完成或退回的處理結果。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現 IP 配發案件，並依狀態分為 **配發申請 / 配發完成 / 配發退回** 三個頁籤。  

![圖片](/esmanageapi/media/markdown/img/fkWODGhu.png)

## 配發申請

此頁用來處理 IP 配發申請的「審核許可」作業。你可以在清單中查看待處理的申請案件，並依申請內容進行審核與後續處理。

![圖片](/esmanageapi/media/markdown/img/WuCeneYb.png)

### 審核

按下 **審核** 後會進入案件的基本資訊畫面。

![圖片](/esmanageapi/media/markdown/資產管理/img/6DvJYR5A.png)

確認本次配發申請的 **申請人員** 與 **申請說明**，並可視需要上傳/查看 **檔案** 與 **圖片** 作為佐證資料。確認內容無誤後按下 **下一步**，才會進入後續的配發項目清單與配發操作。

![圖片](/esmanageapi/media/markdown/img/xWWo3sLA.png)

顯示目前待處理的配發案件。你可以進入案件明細，對申請中的 IP 進行 **單筆配發** 或 **整批配發**。

![圖片](/esmanageapi/media/markdown/img/fvWyE739.png)

#### 單筆配發

用於針對案件中的某一筆項目進行配發。通常流程為：選取/確認該筆項目後執行配發，系統會依你操作結果更新該筆項目的配發狀態。

![圖片](/esmanageapi/media/markdown/img/excE9zYb.png)

點選左邊網段之後可以對選擇裝置配發可用的IP：

::: align-center 
![圖片](/esmanageapi/media/markdown/img/EKGidoU9.png)
![圖片](/esmanageapi/media/markdown/img/9NqqFHXQ.png)
![圖片](/esmanageapi/media/markdown/img/0dRtEzlZ.png)
:::

左上的搜尋欄也提供搜尋網段的功能：

![圖片](/esmanageapi/media/markdown/img/aT5aMkxr.png)

畫面右下角可勾選 **顯示配發/使用狀態**。啟用後，系統會依每個 IP 的配發與使用狀態自動上色標示，讓你在瀏覽網段時可以更直覺地辨識哪些 IP 已配發、哪些可用或屬於其他狀態：

![圖片](/esmanageapi/media/markdown/img/iSpjOXCk.png)

#### 整批配發

用於一次對案件中的多筆項目進行配發，適合需要同時處理多筆 IP 的情境。進入整批配發後，依畫面選取要配發的範圍/項目並確認，系統會一次完成本次選取的配發處理。

![圖片](/esmanageapi/media/markdown/img/g4YgMHS0.png)

畫面右下角已選擇的圖示會顯示尚有幾個裝置可以進行配發：

![圖片](/esmanageapi/media/markdown/資產管理/img/jPl5rO0k.png)

選擇單個或數個 IP 後，右上角提供清除以選功能，把所有選擇的 IP 清除：

![圖片](/esmanageapi/media/markdown/img/zTVXynHK.png)

按住左鍵並拖移可以用區域的方式選擇多個 IP ：

![圖片](/esmanageapi/media/markdown/img/Hj2okVFH.png)

## 配發完成

顯示已完成配發的案件。

![圖片](/esmanageapi/media/markdown/img/hkDDvXdz.png)

### 檢視

這邊可以檢視此筆案件的**申請說明/核可說明**，方便回溯處理內容。

![圖片](/esmanageapi/media/markdown/資產管理/img/tw99d4L4.png)

## 配發退回

顯示已退回的案件。

![圖片](/esmanageapi/media/markdown/img/A8xhdEcv.png)

### 檢視

可檢視退回的案件內容，並提供**申請說明/退回原因**，方便申請人依原因調整後再重新申請。

![圖片](/esmanageapi/media/markdown/資產管理/img/2zSTI2WT.png)

# 按鈕功能

提供額外的輔助功能（例如搜尋與匯出），協助你更快定位資料或下載清單結果。此區操作只會影響**目前清單的顯示/匯出結果**。

## 進階搜尋

當申請單較多時，可使用「進階搜尋」依條件快速篩選想找的案件。你可以輸入申請相關資訊（例如申請序號、申請人員、申請說明），或用日期區間查詢（申請時間、配發時間），也可以搭配配發人員、退回說明、SW Port 相關欄位一起縮小範圍。

![圖片](/esmanageapi/media/markdown/img/UmR1iPQI.png)

## 匯出 Excel

用於將目前清單結果匯出為 Excel 檔案，方便離線保存或後續彙整。匯出內容會以**目前清單顯示的結果**為準。

![圖片](/esmanageapi/media/markdown/資產管理/img/AMyqPRy1.png)