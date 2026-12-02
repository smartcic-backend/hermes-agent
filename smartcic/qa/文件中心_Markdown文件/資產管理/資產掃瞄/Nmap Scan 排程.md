此模組提供資產掃描的排程管理功能，協助管理者設定 Nmap 掃描的執行頻率與範圍，並集中維護排程狀態與執行紀錄。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁用來管理 Nmap Scan 的排程設定，包含檢視排程清單、排程時間（cron）與下次執行時間，並可針對單筆或多筆排程進行維護操作（新增、紀錄、暫停/啟動、複製、編輯、刪除、批量刪除）。

![圖片](/esmanageapi/media/markdown/資產管理/img/5dsnU6nQ.png)

## 新增

用於建立新的 Nmap Scan 排程，設定掃描相關參數與排程時間，儲存後系統會依設定時間自動執行掃描。

![圖片](/esmanageapi/media/markdown/資產管理/img/bBfRcPvQ.png)

新增視窗用來設定此排程的基本資訊與掃描範圍，例如名稱/描述、port、是否啟動、是否寄送 Email、排程頻率與時間，以及選擇要掃描的 Network 清單等。完成後按下 **儲存** 即建立排程；按下 **取消** 則不儲存並關閉視窗。

![圖片](/esmanageapi/media/markdown/資產管理/img/lefgHOqx.png)

## 紀錄

用於查看該筆排程的掃描執行紀錄，方便確認排程是否正常執行與執行結果。

![圖片](/esmanageapi/media/markdown/資產管理/img/CiEZGySC.png)

按下進入查看該筆報表排程的執行紀錄，方便確認是否有正常產出與執行情形。

![圖片](/esmanageapi/media/markdown/資產管理/img/ffrRZJQ3.png)

## 暫停 / 啟動

用於暫停 / 啟動該筆報表排程，系統會依排程的啟用狀態來判斷使否該牌程須依時間自動執行。

![圖片](/esmanageapi/media/markdown/資產管理/img/M10I42SS.png)

## 複製

用於快速建立一筆與既有排程設定相同的新排程，使用者可再調整名稱或排程時間後儲存，減少重複設定時間。

![圖片](/esmanageapi/media/markdown/資產管理/img/crg5ZRcx.png)

按下 **複製** 後會開啟「新增 scan 排程」畫面，並自動帶入原排程的設定內容（例如名稱/描述、SNMP 版本、community、port、是否啟動、是否寄送 Email、Hostname 覆寫、排程頻率與時間、Network 選擇清單等），使用者可再依需求調整後按下 **儲存** 建立新排程。

![圖片](/esmanageapi/media/markdown/資產管理/img/wx55DD0n.png)

## 編輯

用於修改既有排程的設定內容（例如排程時間、掃描範圍或通知設定等）。儲存後會直接影響該筆排程的後續執行。

![圖片](/esmanageapi/media/markdown/資產管理/img/XQDLooEg.png)

按下 **編輯** 後會開啟「編輯 scan 排程」畫面，並自動帶入原排程的設定內容（例如名稱/描述、SNMP 版本、community、port、是否啟動、是否寄送 Email、Hostname 覆寫、排程頻率與時間、Network 選擇清單等），使用者可再依需求調整後按下 **儲存** 編輯排程。

![圖片](/esmanageapi/media/markdown/資產管理/img/P87N2X6L.png)

## 刪除

用於移除該筆排程。刪除後該排程將不再執行，請確認不再需要後再操作。
	
![圖片](/esmanageapi/media/markdown/img/8i1333D9.png)

點擊後會有彈跳視窗警告使用者是否刪除此筆排程資料。

![圖片](/esmanageapi/media/markdown/img/rInzAstw.png)

## 批量刪除

可勾選多筆資料後，一次對勾選的項目進行「刪除已選」操作。表頭的勾選框可 **全選目前表單** 的資料。

![圖片](/esmanageapi/media/markdown/資產管理/img/TtnZxJVy.png)

# 按鈕功能

提供額外的輔助功能，協助你快速定位清單資料。

## 搜尋

用於在清單中快速查找特定排程資料。輸入關鍵字後執行搜尋所有欄位資料，清單會更新為符合條件的結果。

![圖片](/esmanageapi/media/markdown/資產管理/img/lNQuNpTV.png)
