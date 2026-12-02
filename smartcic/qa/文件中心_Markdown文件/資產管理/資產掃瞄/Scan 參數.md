此模組提供資產掃描相關設定的管理功能，協助管理者維護掃描時使用的參數內容，讓掃描作業可依不同需求套用對應設定。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現掃描參數設定（例如名稱、描述與 Nmap 參數內容），提供管理者對參數進行新增與維護，並可透過複製快速建立相似設定。此頁的操作只會影響**掃描參數設定**，不會直接執行掃描。

![圖片](/esmanageapi/media/markdown/img/waluU3AQ.png)

## 新增

![圖片](/esmanageapi/media/markdown/資產管理/img/bBfRcPvQ.png)

用於建立一筆新的掃描參數設定，填寫名稱、Nmap 參數與描述後儲存，即可提供掃描排程或掃描作業套用。

![圖片](/esmanageapi/media/markdown/資產管理/img/IWMNMVY5.png)

### 查看範例

在 Nmap 欄位旁的 **驚嘆號** 可用來查看參數範例，協助你依範例格式輸入正確的 Nmap 參數內容。

![圖片](/esmanageapi/media/markdown/資產管理/img/Al8F09Tc.png)

範例頁面：

![圖片](/esmanageapi/media/markdown/資產管理/img/EZ9g7wYh.png)

## 複製

用於快速建立一筆與既有參數設定相同的新資料。按下後會帶入原本的名稱/描述/Nmap 參數內容，使用者可再調整後儲存，減少重複填寫。

![圖片](/esmanageapi/media/markdown/資產管理/img/crg5ZRcx.png)

用於快速建立一筆與既有 Scan 參數相同的新設定。按下 **複製** 後會開啟「新增 scanParameter」畫面，並自動帶入原本的 **名稱、Nmap 參數、描述** 等內容；使用者可依需求調整後按下 **儲存** 建立新參數。

![圖片](/esmanageapi/media/markdown/資產管理/img/cQOcTOpq.png)

## 編輯

用於修改既有參數設定內容（例如調整 Nmap 參數或描述）。儲存後會直接影響該筆參數在後續被套用時的內容。

![圖片](/esmanageapi/media/markdown/資產管理/img/XQDLooEg.png)

用於修改既有 Scan 參數的內容。按下 **編輯** 後會開啟同一個參數設定畫面，並帶入目前的 **名稱、Nmap 參數、描述**；使用者調整後按下 **儲存** 即可更新。

![圖片](/esmanageapi/media/markdown/資產管理/img/gvLgg389.png)

## 刪除

用於移除該筆排程。刪除後該排程將不再執行，請確認不再需要後再操作。
	
![圖片](/esmanageapi/media/markdown/img/8i1333D9.png)

點擊後會有彈跳視窗警告使用者是否刪除此筆排程資料。

![圖片](/esmanageapi/media/markdown/img/rInzAstw.png)

## 批量刪除

可勾選多筆資料後，一次對勾選的項目進行「刪除已選」操作。表頭的勾選框可 **全選目前表單** 的資料。

![圖片](/esmanageapi/media/markdown/資產管理/img/P5vxTCdi.png)

# 按鈕功能

提供額外的輔助功能，協助你快速定位清單資料。

## 搜尋

用於在清單中快速查找特定排程資料。輸入關鍵字後執行搜尋所有欄位資料，清單會更新為符合條件的結果。

![圖片](/esmanageapi/media/markdown/資產管理/img/lNQuNpTV.png)
