此模組提供資產組態與風險管理功能，協助使用者以 CVE 為主軸查詢弱點影響範圍，快速掌握受影響資產、關聯軟體（CPE）與風險分數分布。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現 CVE 弱點資料，包含 CVE-ID、CVSS v2/v3/v4 分數、資產數量與關聯 CPE 數量等欄位，方便快速掌握各弱點的影響範圍與風險概況。

![圖片](/esmanageapi/media/markdown/img/9iiyBLdM.png)

## CVE-ID

用於識別弱點編號。點選 CVE-ID 可開啟該弱點的詳細資料頁，查看 CVE 的分數、說明、Vector、發佈/更新時間與 NVD 連結等資訊。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/LZxtuejh.png)

## CVSS 等級

用於查看 CVE 的風險分數（CVSS v2 / v3 / v4）。分數會以不同顏色顯示，顏色會依風險分數高低改變，方便快速判斷弱點嚴重度。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/PVKVOz0f.png)

## 資產數量

用於查看受該 CVE 影響的資產清單。點選資產數量後可開啟資產清單視窗，查看包含 IP、Hostname、負責人與機關名稱等資訊。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/8tERjTtY.png)

### 編輯標籤

在展開的列詳細資訊中，點擊「標籤」旁的「**+**」圖示，可開啟「編輯標籤」彈窗。

彈窗顯示該資產的 IP 與 Hostname（唯讀），並提供標籤下拉選單供選擇。選擇標籤後點擊「**儲存**」即可完成設定；點擊「**關閉**」則取消操作。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/JfFsaGu4.png)

## CPE 軟體數

用於查看與該 CVE 關聯的 CPE 軟體清單。點選 CPE 軟體數後可開啟 CPE 項目資訊視窗，查看產品名稱、版本、廠商、CPE2.3，以及對應的 CVSS 分數與風險數量等資訊。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/E1AeiLSr.png)

# 按鈕功能

## 進階搜尋

當資料筆數較多時，可使用「進階搜尋」依條件快速篩選。可以依 IP、Hostname、作業系統、標籤、CVE-ID、CPE、機關與發佈時間區間與CVSS風險等級作為條件查詢，CVSS風險等級可切換 CVSS v2 / v3 / v4 作為篩選依據。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/91vliSDQ.png)

## 匯出資料

點選右上角「**↓ 匯出資料**」按鈕，可將目前查詢結果匯出為檔案，系統提供兩種匯出格式：

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/72sQdxVJ.png)

### 一般資料匯出

適用於日常內部分析與留存，匯出目前查詢結果。支援檔案格式：**CSV**、**Excel（XLSX）**。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/9fFrwENB.png)
