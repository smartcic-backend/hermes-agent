此模組提供使用者進行 IP 資產申請與進度查詢的功能，協助使用者提出配發需求、補充申請資料，並追蹤申請流程狀態。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁用來建立 **IP 配發申請**，並以清單方式呈現各申請單的處理狀態。使用者可在此頁新增申請、編輯申請內容、查詢進度，並依申請狀態進行對應操作（例如抽單、下載 PDF、重新申請、檢視等）。

![圖片](/esmanageapi/media/markdown/img/zfeK5W4q.png)

## 新增

用於新增一筆 IP 配發申請，填寫申請內容並送出後，系統會建立申請單並進入後續流程。

![圖片](/esmanageapi/media/markdown/資產管理/img/jMas8hU9.png)

### 申請表

按下新增後會開啟申請表，讓使用者填寫申請人員與申請說明，並可上傳相關附件/圖片作為附件。

![圖片](/esmanageapi/media/markdown/資產管理/img/ePNj0CCr.png)

按下 **下一步** 進入此畫面用來建立本次申請要配發的 IP 清單，你可以在這裡**新增/匯入多筆 IP 申請項目**，確認內容後再送出申請。

![圖片](/esmanageapi/media/markdown/資產管理/img/QSWiIDNE.png)

#### 新增

按下右上的新增，用來填寫本次申請的設備/系統基本資訊（例如 Hostname、系統名稱、作業系統、機房位置，以及設備類型），讓配發人員能依你提供的內容進行 IP 配發與後續管理。

::: align-center 
  ![圖片](/esmanageapi/media/markdown/資產管理/img/mdSawevx.png)
![圖片](/esmanageapi/media/markdown/資產管理/img/V2swnF2z.png)
![圖片](/esmanageapi/media/markdown/資產管理/img/yYeT6J92.png)
:::

**新增單筆** 用於將目前畫面已填寫的內容，新增為「一筆」申請項目並加入清單： 

![圖片](/esmanageapi/media/markdown/資產管理/img/yMv4D3ha.png)

**新增多筆** 用於連續新增多筆申請項目，適合一次要新增多台設備/多筆需求時使用。

![圖片](/esmanageapi/media/markdown/資產管理/img/2tKGPjIs.png)

**網段新增 IP** 用於以「網段」方式一次建立多筆 IP 申請需求，適合需要申請一段連續 IP 的情境。

![圖片](/esmanageapi/media/markdown/資產管理/img/oPsB87eV.png)

左上的搜尋欄也提供搜尋網段的功能：

![圖片](/esmanageapi/media/markdown/資產管理/img/NYS6U4kE.png)

#### 欄位功能

清單右側的欄位功能提供單筆申請項目 **複製、編輯、刪除** 操作，可用來快速複製建立新資料、修改單筆內容或移除不需要的項目。

![圖片](/esmanageapi/media/markdown/資產管理/img/foNalEBV.png)

- **複製**：將該筆資料內容複製成一筆新資料，作為快速新增的基礎，減少重複填寫。
- **編輯**：修改該筆資料的欄位內容，更新後只影響這一筆資料。
- **刪除**：移除該筆資料，刪除後該筆資料將不再出現在清單中，請確認不再需要後再操作。

#### 送出申請與流程按鈕

![圖片](/esmanageapi/media/markdown/資產管理/img/Wzw22Qrb.png)

- **取消**：不送出並關閉此流程。
- **上一步**：回到前一步修改申請基本資訊。
- **送出申請**：確認清單內容無誤後送出，進入後續審核/配發流程。
- **同步寄出 email**：勾選後，在送出申請時同步寄送通知信。

## 申請中

顯示目前仍在處理流程中的申請單，方便使用者追蹤進度並進行必要操作。

![圖片](/esmanageapi/media/markdown/img/3e5LxHzu.png)

### 編輯

用於修改該筆申請單內容。修改後僅影響**這一筆申請單**，不會影響其他申請。

![圖片](/esmanageapi/media/markdown/資產管理/img/uOBmRx4p.png)

### 抽單

用於將該筆申請單抽回/撤回處理流程。抽單後申請狀態會更新為「已抽單」。

![圖片](/esmanageapi/media/markdown/資產管理/img/9Jx6z4cn.png)

點擊後會有彈跳視窗警告使用者是否確定抽單。

![圖片](/esmanageapi/media/markdown/資產管理/img/c1yTcsKk.png)

### 下載 PDF

用於下載該筆申請單的 PDF 文件，方便留存或提供他人查閱。下載內容以**該筆申請單**為準。

![圖片](/esmanageapi/media/markdown/資產管理/img/xxadZz1J.png)

## 已配發

顯示已完成配發的申請單。

![圖片](/esmanageapi/media/markdown/資產管理/img/Uimj9EmR.png)

### 檢視

用於查看該筆申請單的內容與配發結果，方便確認配發資訊。

![圖片](/esmanageapi/media/markdown/資產管理/img/Ypirj7vf.png)

## 已抽單

顯示已抽回/撤回的申請單。

![圖片](/esmanageapi/media/markdown/img/1cMHkZAG.png)

### 重新申請

用於以該筆申請單內容為基礎，並讓使用者編輯申請單的內容，再次提出申請，減少重複填寫。重新申請只會影響**你選擇的這一筆**。

![圖片](/esmanageapi/media/markdown/資產管理/img/4ldIkH3X.png)

### 檢視

用於查看該筆已抽單申請的內容明細。

![圖片](/esmanageapi/media/markdown/資產管理/img/Ypirj7vf.png)

## 已退回

顯示被退回的申請單，通常代表申請內容需要補充或修正。

![圖片](/esmanageapi/media/markdown/img/5qwUvcQx.png)

### 重新申請

用於補充/修正申請內容後再次送出申請。重新申請只會影響**你選擇的這一筆**。

![圖片](/esmanageapi/media/markdown/資產管理/img/drGirJ5R.png)

### 檢視

用於查看該筆被退回申請的內容明細與相關資訊。

![圖片](/esmanageapi/media/markdown/資產管理/img/FsjZIv3i.png)

# 按鈕功能

提供額外的輔助功能（例如搜尋與匯出），協助你更快定位資料或下載清單結果。此區操作只會影響**目前清單的顯示/匯出結果**。

## 進階搜尋

當申請單較多時，可使用「進階搜尋」依條件快速篩選想找的案件。你可以輸入申請相關資訊（例如申請序號、申請人員、申請說明），或用日期區間查詢（申請時間、配發時間），也可以搭配配發人員、退回說明、SW Port 相關欄位一起縮小範圍。

![圖片](/esmanageapi/media/markdown/img/UmR1iPQI.png)

## 匯出 Excel

用於將目前清單結果匯出為 Excel 檔案，方便離線保存或後續彙整。匯出內容會以**目前清單顯示的結果**為準。

![圖片](/esmanageapi/media/markdown/資產管理/img/AMyqPRy1.png)
