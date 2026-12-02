此模組提供資產組態與風險管理功能，協助使用者以 CPE 為主軸查詢資產分布與弱點風險概況，並可進一步查看 CVE 明細資訊。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現 CPE 相關資料（例如產品名稱、版本、廠商與 CPE 完整名稱），並彙整顯示資產數量、CVSS 分數與 CVE 數量，方便使用者快速掌握特定軟體/產品的風險狀況。

![資產CPE查詢主畫面](/esmanageapi/media/markdown/資產組態與風險/img/Mni6VPOO.png)

---

## 資產數量

用於查看該 CPE 對應的資產數量明細。點選資產數量後可開啟清單視窗，查看包含此 CPE 的 IP/Hostname 等資訊。

![資產數量欄位](/esmanageapi/media/markdown/資產組態與風險/img/4jdytxVg.png)
![圖片](/esmanageapi/media/markdown/資產組態與風險/img/hNvlRyHc.jpg)

### 編輯標籤

在展開的列詳細資訊中，點擊「標籤」旁的「**+**」圖示，可開啟「編輯標籤」彈窗。

彈窗顯示該資產的 IP 與 Hostname（唯讀），並提供標籤下拉選單供選擇。選擇標籤後點擊「**儲存**」即可完成設定；點擊「**關閉**」則取消操作。

![編輯標籤彈窗](/esmanageapi/media/markdown/資產組態與風險/img/Kd7ztFXg.png)

### 搜尋欄

在細項清單上方提供搜尋欄，可輸入關鍵字搜尋**所有欄位**內容（包含IP、Hostname、負責人、機關OID、機關名稱）快速篩選細項內容，方便快速定位特定項目。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/MFNrz0EV.png)

---

## CVSS 等級

用於查看該 CPE 對應的 CVE 弱點分布與風險等級資訊（依 CVSS 分數分級）。點選後可開啟風險等級分布視窗，並提供搜尋欄方便查找。

系統支援三種 CVSS 版本，可分別查看對應風險分布：

### CVSS v2

顯示該 CPE 對應所有 CVE 依 CVSS v2 分數分級後的數量。欄位說明如下：

| 欄位 | 說明 |
|------|------|
| 最高風險分數 | 該 CPE 所有 CVE 中 CVSS v2 最高分數 |
| 風險等級分布 | 依 Critical／High／Medium／Low 分類顯示各等級數量 |

![CVE 弱點分布 CVSS v2](/esmanageapi/media/markdown/資產組態與風險/img/LHjr9R7K.jpg)
![圖片](/esmanageapi/media/markdown/資產組態與風險/img/83xG3t9Y.jpg)

### CVSS v3

顯示該 CPE 對應所有 CVE 依 CVSS v3 分數分級後的數量。欄位說明如下：

| 欄位 | 說明 |
|------|------|
| 最高風險分數 | 該 CPE 所有 CVE 中 CVSS v3 最高分數 |
| 風險等級分布 | 依 Critical／High／Medium／Low 分類顯示各等級數量 |

![CVE 弱點分布 CVSS v3](/esmanageapi/media/markdown/資產組態與風險/img/usGee8bD.png)
![圖片](/esmanageapi/media/markdown/資產組態與風險/img/iSGZAibF.png)

### CVSS v4

顯示該 CPE 對應所有 CVE 依 CVSS v4 分數分級後的數量。欄位說明如下：

| 欄位 | 說明 |
|------|------|
| 最高風險分數 | 該 CPE 所有 CVE 中 CVSS v4 最高分數 |
| 風險等級分布 | 依 Critical／High／Medium／Low 分類顯示各等級數量 |

![CVE 弱點分布 CVSS v4](/esmanageapi/media/markdown/資產組態與風險/img/el77F6e1.png)
![圖片](/esmanageapi/media/markdown/資產組態與風險/img/4SgQczOA.png)

---

## CVE 數量

用於查看該 CPE 對應的 CVE 明細清單。點選 CVE 數量後可開啟「CVE 項目詳細資訊」視窗，並提供搜尋欄方便快速篩選目標 CVE。

視窗內各欄位說明如下：

| 欄位 | 說明 |
|------|------|
| CVE ID | 弱點識別碼，可展開查看詳細說明 |
| CVSS v2 | 該 CVE 的 CVSS v2 分數 |
| CVSS v3 | 該 CVE 的 CVSS v3 分數 |
| CVSS v4 | 該 CVE 的 CVSS v4 分數 |
| 發佈時間 | 該 CVE 首次公開發佈日期 |
| 最後更新 | 該 CVE 資料最後更新日期 |

![CVE 項目詳細資訊視窗](/esmanageapi/media/markdown/資產組態與風險/img/GFKSCO4r.png)

展開 CVE 項目後，可查看以下詳細資訊：

- **CVE 說明**：該弱點的描述內容
- **CWE ids**：相關 CWE 弱點類型識別碼
- **登錄單位**：回報該 CVE 的來源單位

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/0N4TMShC.png)

### 搜尋欄

在細項清單上方提供搜尋欄，可輸入關鍵字快速篩選細項內容，方便快速定位特定項目。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/5KDnnMTR.png)

---

# 按鈕功能

## 匯出資料

點選右上角「**↓ 匯出資料**」按鈕，可將目前查詢結果匯出為檔案，系統提供兩種匯出格式：

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/IANnXrvy.png)

### 一般資料匯出

適用於日常內部分析與留存，匯出目前查詢結果。支援檔案格式：**CSV**、**Excel（XLSX）**。

![圖片](/esmanageapi/media/markdown/資產組態與風險/img/vF33t0Vk.png)

### 政府規範匯出（VANS 報表）

依政府單位要求格式輸出，包含 OID、機關名稱、資產群組等額外資訊。此格式為政府單位專用，若僅需內部分析，可使用「一般資料匯出」。

支援檔案格式：**CSV**、**Excel（XLSX）**。

此模式另提供「**上傳合併檔案**」功能，可上傳現有 XLSX/CSV 檔案進行合併（單一檔案大小不可超過 10MB），並可勾選「**自動合併重複項目**」選項。

![政府規範匯出](/esmanageapi/media/markdown/資產組態與風險/img/gDhsDUzf.png)

---

## 進階搜尋

當資料筆數較多時，可使用「進階搜尋」依條件快速篩選。點選搜尋列右側的篩選圖示（≡）即可展開進階搜尋面板。

![進階搜尋面板](/esmanageapi/media/markdown/資產組態與風險/img/nGYFK8hr.png)

可用篩選條件說明如下：

| 篩選條件 | 說明 |
|----------|------|
| IP | 依資產 IP 位址篩選 |
| Hostname | 依主機名稱篩選 |
| 作業系統 | 依安裝作業系統類型篩選 |
| 標籤 | 依資產標籤篩選 |
| 產品名稱 | 依 CPE 產品名稱篩選 |
| 廠商名稱 | 依軟體廠商篩選 |
| CPE | 依 CPE 完整名稱篩選 |
| 部門 | 依所屬部門篩選 |
| 機關 | 依機關範圍篩選（可選擇顯示全部有機關 OID 的項目） |
| 僅顯示有 CPE 的資產 | 勾選後僅列出已對應 CPE 的資產 |
| CVSS 風險等級 | 可切換以 CVSS v2 / v3 / v4 作為風險等級篩選依據 |

設定完成後點擊「**確認**」套用篩選；點擊「**清除**」可重置所有條件。