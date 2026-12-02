
此模組提供 Rapid7 弱點資料的同步與管理功能，協助管理者透過排程自動同步弱點資料，並集中維護同步設定與執行狀態。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現 Rapid7 同步排程，管理者可新增與維護同步設定（例如主機與 API 連線資訊、同步條件、排程時間、通知與保留期限等），並可查看排程的執行紀錄。

![圖片](/esmanageapi/media/markdown/弱點管理/img/2dyCDtuU.png)

## 新增

新增一筆Rapid7同步排程。

![圖片](/esmanageapi/media/markdown/弱點管理/img/8Z0TnjEl.png)

用於建立一筆新的 Rapid7 同步排程，設定基本資訊與排程時間，並可選擇是否啟動、是否寄送 Email 通知等。

![圖片](/esmanageapi/media/markdown/弱點管理/img/Vf6dL197.png)

## 紀錄

查看該排程的執行紀錄。

![圖片](/esmanageapi/media/markdown/資產管理/img/CiEZGySC.png)

用於查看該筆同步排程的歷史執行紀錄，方便確認同步是否正常與執行結果。

![圖片](/esmanageapi/media/markdown/弱點管理/img/HdO4XKfL.png)

## 暫停 / 啟動

用於控制該筆排程是否要依設定時間自動執行同步。暫停後不會自動同步；啟動後會恢復依排程執行。

![圖片](/esmanageapi/media/markdown/資產管理/img/M10I42SS.png)

## 複製

以此筆排程資料快速建立新資料。

![圖片](/esmanageapi/media/markdown/資產管理/img/crg5ZRcx.png)

用於快速建立一筆與既有排程設定相同的新排程。按下後會開啟設定畫面並帶入原排程內容，使用者可再調整後儲存。

![圖片](/esmanageapi/media/markdown/弱點管理/img/HdO4XKfL.png)

## 編輯

修改此筆排程資料內容。

![圖片](/esmanageapi/media/markdown/資產管理/img/XQDLooEg.png)

用於修改既有排程的設定內容。按下後會開啟設定畫面並帶入目前資料，調整後按下儲存即可更新。

![圖片](/esmanageapi/media/markdown/弱點管理/img/HdO4XKfL.png)

## 刪除

用於移除該筆同步排程，刪除後將不再依排程執行同步。
	
![圖片](/esmanageapi/media/markdown/img/8i1333D9.png)

點擊後會有彈跳視窗警告使用者是否刪除此筆排程資料。

![圖片](/esmanageapi/media/markdown/img/rInzAstw.png)