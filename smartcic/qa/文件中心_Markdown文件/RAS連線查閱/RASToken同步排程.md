此模組提供 RAS 連線查閱相關功能，協助管理者透過排程同步 RAS Token 資料，並集中維護排程設定與執行狀態。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現 RAS Token 同步排程，管理者可新增與維護排程設定（例如排程時間與下次執行時間），並可查看排程執行紀錄。

![圖片](/esmanageapi/media/markdown/RAS連線查閱/img/FwPz4jKx.png)

## 新增

用於建立一筆新的 RAS Token 同步排程。

![圖片](/esmanageapi/media/markdown/RAS連線查閱/img/Cf6Q2NI6.png)

設定標題、說明與排程時間後儲存，即可建立排程。

![圖片](/esmanageapi/media/markdown/RAS連線查閱/img/UaPMbc4w.png)

### 寄送 Email

啟用後可設定收件人，且勾選 **執行成功** 時，排程同步執行成功後系統會自動寄送通知 Email，在收信人可以選擇需要通知信件的人員。

![圖片](/esmanageapi/media/markdown/RAS連線查閱/img/XHycVwir.png)

## 紀錄

查看該排程的執行紀錄。

![圖片](/esmanageapi/media/markdown/資產管理/img/CiEZGySC.png)

按下進入查看該筆報表排程的執行紀錄，方便確認是否有正常產出與執行情形。

![圖片](/esmanageapi/media/markdown/RAS連線查閱/img/9y5dpFSa.png)

## 暫停 / 啟動

用於暫停 / 啟動該筆報表排程，系統會依排程的啟用狀態來判斷使否該牌程須依時間自動執行。

![圖片](/esmanageapi/media/markdown/資產管理/img/M10I42SS.png)

## 複製

用於快速建立一筆與既有排程設定相同的新排程。

![圖片](/esmanageapi/media/markdown/資產管理/img/crg5ZRcx.png)

開啟排程設定畫面並帶入原排程的 **標題、說明、cron 排程設定** 等參數，用來快速建立一筆新排程。

![圖片](/esmanageapi/media/markdown/RAS連線查閱/img/FOqL09t4.png)

## 編輯

修改此筆排程資料內容。

![圖片](/esmanageapi/media/markdown/資產管理/img/XQDLooEg.png)

開啟排程設定畫面以修改既有排程的 **標題、說明、cron 排程設定** 等參數。

![圖片](/esmanageapi/media/markdown/RAS連線查閱/img/cb7sZEQq.png)

## 刪除

刪除此筆排程資料。
	
![圖片](/esmanageapi/media/markdown/img/8i1333D9.png)

點擊後會有彈跳視窗警告使用者是否刪除此筆排程資料。

![圖片](/esmanageapi/media/markdown/img/rInzAstw.png)

## 批量刪除

可勾選多筆資料後，一次對勾選的項目進行「刪除已選」操作。表頭的勾選框可 **全選目前表單** 的資料。

![圖片](/esmanageapi/media/markdown/RAS連線查閱/img/ncipgXYZ.png)