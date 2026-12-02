此模組提供 TGIPWEB 管理者管理 IDM 帳號的功能，協助管理者依部門維護使用者清單、設定角色與身分，並進行部門調整、鎖定與刪除等帳號控管作業。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁用於管理 TGIPWEB 的 IDM 使用者資料，左側可依部門切換檢視範圍，右側清單呈現使用者基本資訊（例如帳號、顯示名稱、電子郵件、角色、狀態與主管身分），並提供新增、編輯、部門變更、鎖定、刪除與批量刪除等管理操作；另外也可透過「設定 IDM 系統參數」設定與 IDM 同步/建立使用者所需的連線與規則。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/lRRzxVKj.png)

## 選擇部門

用於在左側部門樹狀清單選擇要管理的部門範圍，切換後右側使用者清單會顯示該部門底下的使用者資料。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/GgEvwGVL.png)

## 設定IDM系統參數

用於設定與 IDM 系統介接的參數與同步條件（依畫面欄位為準），例如 IDM 主機、IDM 服務名稱、預設角色、主管/管理員設定、部門同步條件等，讓系統可依設定建立或同步使用者資料。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/Ln6BZngQ.png)

## 新增

用於新增一位 IDM 使用者。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/r5VQFIly.png)

開啟新增視窗後可選擇要新增的使用者帳號，建立後會加入清單供後續管理。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/CaSXrLH3.png)

## 編輯

用於編輯一位 IDM 使用者。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/1zTwEb08.png)

用於維護使用者在 TGIPWEB 中的權限與部門資訊；此功能**只能修改**該使用者的 **角色、角色身分**，其他基本資料僅供查看；主管可供 **部門** 修改。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/bumIwhmj.png)

## 部門變更

用於變更一位 IDM 使用者的部門。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/oNxPfeGJ.png)

用於將 IDM 的資料同步使用者的部門。執行後系統會依 IDM 部門資訊更新到該使用者清單中的欄位資料。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/HIQ67PuU.png)

## 鎖定

用於鎖定該使用者帳號，鎖定後使用者將無法登入或使用相關功能。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/eZ1ULjyf.png)

按下之後會提醒使用者是否執行該動作。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/6j9qAzyA.png)

## 刪除

刪除此筆IDM帳號資料。
	
![圖片](/esmanageapi/media/markdown/img/8i1333D9.png)

點擊後會有彈跳視窗警告使用者是否刪除此筆IDM帳號資料。

![圖片](/esmanageapi/media/markdown/img/rInzAstw.png)

## 批量刪除

可勾選多筆資料後，一次對勾選的項目進行「刪除已選」操作。表頭的勾選框可 **全選目前表單** 的資料。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/wI0enn5x.png)

# 按鈕功能

## 進階搜尋

用於以條件篩選使用者清單（例如關鍵字、角色、狀態，以及主管/員工/管理者等身分條件），協助快速找到目標使用者。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/qeehVxsw.png)