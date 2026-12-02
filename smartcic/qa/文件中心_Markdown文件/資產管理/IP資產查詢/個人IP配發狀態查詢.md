此模組提供 IP 資產查詢功能，協助管理者掌握個人 IP 的配發與使用狀態，並可從多個外部來源快速檢視單一 IP 的配發細節與資料差異。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁用於查詢個人 IP 的配發狀態，清單會彙整各網段/清單區間的使用/未使用、已配發/未配發等統計，並提供「詳細內容」進一步查看指定網段或指定 IP 的配發細節與外部資料明細；相較於「納管網段配發狀態」，此頁的表單欄位呈現略有不同，但操作概念一致。

![圖片](/esmanageapi/media/markdown/資產管理/img/nhi3Cum0.png)

## 詳細內容

用於開啟指定區間的詳細資料，進一步查看該範圍內各 IP 的配發狀態、數量統計與明細資訊，並可從明細繼續查看單一 IP 的外部資料內容。

![圖片](/esmanageapi/media/markdown/資產管理/img/rGKQcAXL.png)

### 配發細節

提供更細的項目列表，需先在左側選擇項目名稱後，右側才會顯示對應內容，其內容會以表單的方式呈現。

![圖片](/esmanageapi/media/markdown/資產管理/img/LOZRUjSI.png)

### nmap、snmp、rapid7

呈現 nmap、snmp、rapid7 回報的資料明細與紀錄內容，方便查看掃描結果與相關欄位內容。

![圖片](/esmanageapi/media/markdown/資產管理/img/ha685Tcw.png)

### 資料來源比較

用於同頁對照不同來源回報的內容差異，協助快速確認各來源資料是否一致，以及最近同步/更新時間。

![圖片](/esmanageapi/media/markdown/資產管理/img/hVFW9n7U.png)

## 清除使用

用於清除指定 IP 的外部資料。

![圖片](/esmanageapi/media/markdown/資產管理/img/w6bL8b0M.png)

將該 IP 變更為未使用狀態，方便將已不需使用或需重置的 IP 回復到可再配發的狀態。

![圖片](/esmanageapi/media/markdown/資產管理/img/83ZSoJ6D.png)

## 批次清除

用於一次勾選多筆 IP 進行清除使用，批次清除外部資料並將這些 IP 統一變更為未使用狀態，適合大量回收或重置情境使用。

![圖片](/esmanageapi/media/markdown/資產管理/img/8pswY2Sx.png)

# 按鈕功能

## 目前網段

用於顯示或切換目前查看的網段範圍，方便快速回到指定上層網段，並更新下方清單的配發狀態統計結果。

![圖片](/esmanageapi/media/markdown/資產管理/img/mxEveGLz.png)

## 搜尋

用於在目前網段範圍內快速定位目標資料，可直接輸入關鍵字查找特定網段或特定 IP，縮小清單範圍以便查看配發狀態與明細。

![圖片](/esmanageapi/media/markdown/資產管理/img/fp3M04i6.png)

## 顯示格式

用於切換清單呈現方式，方便以不同視角查看配發資訊與外部資料狀態。

![圖片](/esmanageapi/media/markdown/資產管理/img/OiQa5UL3.png)

### 圖示

用於以圖示方式呈現配發資訊；點選圖示即可快速開啟該 IP 的配發細節。

![圖片](/esmanageapi/media/markdown/資產管理/img/nzDBpBgv.png)

上方會顯示該 IP 的配發狀態與數量摘要，方便快速判讀。

![圖片](/esmanageapi/media/markdown/資產管理/img/2lYOKPWS.png)

### 條列

用於以條列方式呈現較完整的明細內容，除了配發狀態外，也能查看更多欄位資訊，並可延伸查看其他詳細資料（例如 Agent 相關資料）。

![圖片](/esmanageapi/media/markdown/資產管理/img/af8Ctq0b.png)