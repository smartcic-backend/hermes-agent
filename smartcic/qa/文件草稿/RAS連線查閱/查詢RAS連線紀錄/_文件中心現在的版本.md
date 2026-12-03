此模組提供 RAS 連線查閱功能，協助管理者依 VPN token 與時間區間查詢 RAS 連線紀錄。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁用來查詢指定 VPN token 在一段時間內的 RAS 連線紀錄，連線紀錄由 Splunk 提供。使用方式：先選擇 **vpn token**，再選擇 **日期**，按 **重新整理** 查詢，結果會顯示在下方表格。

![一開始的畫面](/esmanageapi/media/markdown/RAS連線查閱/img/Fks2Zwh4.png)

## vpn token 選擇

選擇要查詢的 VPN token，清單只列出啟用中的 token，可輸入名稱快速查找，也可以複選。選了多個 token 時，選擇框會顯示第一個 token 與「+ 數量」。

變更 token 後，已選的日期會被清空，需要重新選擇日期。

![vpn token 選擇](/esmanageapi/media/markdown/RAS連線查閱/img/l5ciIwKu.png)

## 日期選擇

選擇查詢的開始與結束時間（可設定日期與時間），也可以點左側快捷選項：**最近7天**、**最近30天**、**最近60天**、**上個月**。今天以後的日期無法選擇。

![日期選擇](/esmanageapi/media/markdown/RAS連線查閱/img/RBc1bxTn.png)

選好 token 與日期後，右側會出現 **重新整理** 與 **下載** 按鈕；選擇 token 或日期本身不會自動查詢。

![選好之後](/esmanageapi/media/markdown/RAS連線查閱/img/oM1b976O.png)

# 按鈕功能

![重新整理與下載](/esmanageapi/media/markdown/RAS連線查閱/img/z9ydIrA6.png)

## 重新整理

依目前選擇的 token 與日期查詢 RAS 連線紀錄，結果顯示在下方表格；表格欄位依查詢到的連線紀錄內容而定。若無法連線到 Splunk，畫面上方會顯示錯誤訊息。

## 下載

將查詢結果下載成檔案。尚未查到資料時按下載，畫面會提示「無欄位資訊」。
