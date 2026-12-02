此模組提供 TGIPWEB 管理者進行 IDM 帳號同步的管理功能，協助管理者以排程方式同步組織架構與離職人員資料，並集中維護排程設定與執行狀態。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現 IDM 同步排程，管理者可設定 IDM 系統參數後建立同步排程，讓系統依指定時間自動執行同步，包含檢視排程清單、排程時間（cron）與下次執行時間，並可針對單筆或多筆排程進行維護操作，並可查看紀錄與維護排程狀態。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/0d5SVgYT.png)

## 設定IDM系統參數

用於設定與 IDM 系統介接的參數與同步條件（依畫面欄位為準），例如 IDM 主機、IDM 服務名稱、預設角色、主管/管理員設定、部門同步條件等，讓系統可依設定建立或同步使用者資料。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/Ln6BZngQ.png)

## 新增

用於新增一位 IDM同步排程。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/r5VQFIly.png)

新增畫面可設定標題、描述、排程型態、是否啟動，以及排程時間（cron/排程設定）等內容。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/vKOXf7Qm.png)

## 紀錄

用於查看該筆排程的掃描執行紀錄，方便確認排程是否正常執行與執行結果。

![圖片](/esmanageapi/media/markdown/資產管理/img/CiEZGySC.png)

按下進入查看該筆報表排程的執行紀錄，方便確認是否有正常產出與執行情形。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/KGDPgXgz.png)

## 暫停 / 啟動

用於控制該筆排程是否要依設定時間自動執行同步；暫停後不會自動同步，啟動後會恢復依排程執行。

![圖片](/esmanageapi/media/markdown/資產管理/img/M10I42SS.png)

## 複製

用於快速建立一筆與既有排程設定相同的新排程，減少重複設定時間。

![圖片](/esmanageapi/media/markdown/資產管理/img/crg5ZRcx.png)

用於快速建立一筆與既有排程設定相同的新排程，帶入原本的排程設定後可依據需求調整後儲存並新增。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/e4ndIwiD.png)

## 編輯

用於修改既有排程的設定內容。

![圖片](/esmanageapi/media/markdown/資產管理/img/XQDLooEg.png)

按下 **編輯** 後會開啟編輯排程畫面，並自動帶入原排程的設定內容，使用者可再依需求調整後按下 **儲存** 編輯該排程。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/q8Ddfij2.png)

## 刪除

用於刪除該筆排程。刪除後會移除該排程，請確認不再需要後再操作。
	
![圖片](/esmanageapi/media/markdown/img/8i1333D9.png)

點擊後會有彈跳視窗警告使用者是否刪除此筆排程資料。

![圖片](/esmanageapi/media/markdown/img/rInzAstw.png)

## 批量刪除

可勾選多筆資料後，一次對勾選的項目進行「刪除已選」操作。表頭的勾選框可 **全選目前表單** 的資料。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/FLqqxAmo.png)
