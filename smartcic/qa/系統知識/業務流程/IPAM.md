# IPAM › 業務流程（AI 產測試腳本用）

> **這份是什麼**：IPAM固網管理、IPAM行動網路管理所有業務流程的唯一一份規格，AI 照這份產 API 版、畫面版測試腳本。
> **不在這裡**：每頁自己的檢查＝探索即測試。頁面怪癖、名詞表、已知問題在 `../業務規則/IPAM.md`。
> **正確結果的來源**：文件中心**沒有** IPAM 操作說明，全部來自 10-14～10-20 實測＋使用者／開發確認。標〔問〕的不寫測試。
> 2026-11-03 由 `封存/流程測試設計_IPAM.md`、`封存/流程草稿.md` IPAM 段合併。

## 0. 產腳本的規則

跟 `資產管理.md` 第 0 節相同，差別：

| 項目 | IPAM 的規則 |
|---|---|
| 檔案 | 畫面版加進 `tests/_agents_trial/_flow/IPAM固網流程.spec.ts`、`IPAM行網流程.spec.ts`（已有共用小工具：`表單`、`欄位`、`選`、`填`、`取得授權`、`建呼叫`）；API 版放 `tests/_agents_trial/_api/IPAM/NN_<流程>.api.spec.ts`（共用 `_lib.ts`，11-05 起） |
| 前置、清理 | 用 API（`取得授權(page)` 拿畫面的 token，`建呼叫(token)` 打 API）；開頭先刪上次殘留（用網段或備註找） |
| 資料 | 只用文件專用網段；備註 `QA-FLOW-<流程>`；**不要動種子資料**（停用、配滿的 Pool 被改掉，別的測試會壞） |
| 限流 | 後端短時間打太多會回「Request was throttled」約 5 分鐘：每支測試之間不要狂打 API、`workers=1` |
| 一起跑 | **固網、行網不能同時跑**（共用 Pool 與配發） |
| 跑 | 同資產管理：根目錄、`--workers=1`、連過兩次、`check_generated_tests.mjs`（它會把網段誤判成寫死 IP，見業務規則） |

## 1. 共用資料

**網址**：固網 `/ipamFixed/#` ＋ 路徑；行網 `/ipamMobile/#` ＋ 路徑。

| 模組 | 頁 | 路徑 |
|---|---|---|
| 固網 | 儀表板 | `/dashboard` |
| 固網 | TWNIC Pool 管理 | `/ipPool`（固定網路頁籤 `/ipPool/fixed`） |
| 固網 | 固定網路配發 | `/allocate` |
| 固網 | Loopback&WAN服務 | `/serviceFixed` |
| 固網 | 變更歷程 | `/fixedHistory` |
| 固網 | 系統設定 | `/fixedSetting` |
| 行網 | 儀表板 | `/mobileDashboard` |
| 行網 | TWNIC Pool › 行動網路 | `/twnicpool/mobile` |
| 行網 | IP Pool管理（Public／Private） | `/pool` |
| 行網 | 行動網路配發（一般／直接／內部） | `/mobileAllocate` |
| 行網 | SD 私有網路配發 | `/sdAllocate` |
| 行網 | PGW管理 | `/pgw` |
| 行網 | 變更歷程 | `/mobileHistory` |
| 行網 | 系統設定 | `/mobileSetting` |

**帳號**：`admin`。（`qa_ipam_fixed`、`qa_ipam_mobile`、`qa_no_ipam` 是權限用，權限先跳過。）

**種子**（重置後先 `node scripts/seed/seed_syscode.mjs`，再 `node scripts/seed/seed_ipam.mjs`）：

| 資料 | 內容 |
|---|---|
| 固網 Pool | `203.0.113.0/24` TFN 主要；`192.0.2.0/25` GCN；`192.0.2.128/28` **配滿**；`192.0.2.192/28` **停用**；`2001:db8::/48` IPv6 |
| 行網 TWNIC Pool | `198.51.100.0/24` TWM |
| 固網配發 | `203.0.113.0/28` 固定網路；`.16/28` **業務類型＝行動網路**（行網 Public Pool 來源）；`.32/28` 子類別 **Loopback**；`.48/28` 子類別 **WAN**；`.64/28` **規劃中**；`192.0.2.0/27` GCN；`192.0.2.128/28` 把 Pool 配滿 |
| Loopback&WAN服務（11-20 加） | Loopback `203.0.113.33` 起 2 個（來源 `.32/28`）；WAN `203.0.113.48/30` 甲端 `.49`、乙端 `.50`（來源 `.48/28`） |
| PGW／APN | CMGA01＋Internet(一般)、＋mms(直接)；SRMGA01＋Internet(一般)、＋mms(內部)；SRMGA02＋Internet(直接)；UPFA01＋test.iot(直接，**停用**) |
| Private Pool | MQN_IP-table：`100.65.0.0/24`、`100.65.1.0/24`；CHO_IP-table：`100.66.0.0/24` |
| SD 私有 | RAN `100.64.0.0/24`、CS `100.64.1.0/24`、TST `100.80.0.0/16` |
| 行網配發 | 直接 `203.0.113.16/29`；一般 `198.51.100.252/30`＋UE `100.65.0.240/28`；內部 UE `100.65.1.240/28` |

**API**（前綴 `/ipamapi/`）：

| 動作 | API |
|---|---|
| 建／改／刪 固網 Pool | `POST ipam/public-ip-pools/`、`PATCH`／`DELETE ipam/public-ip-pools/<id>/` |
| 固網配發 | `POST ipam/public-ip-customer-allocations/combo-batch/`；列表 `GET ipam/public-ip-customer-allocations/`；刪 `DELETE …/<id>/` |
| 行網 Public Pool 使用量 | `GET ipam_mobile/public-ip-pool/ipv4/`（欄位 `allocated_ips`） |
| PGW／APN | `POST ipam/common-configs/` |
| 行網配發 | `POST ipam/mappings/batch_create/`（`mapping_type` direct／standard／internal）；改備註 `PATCH ipam/mappings/<id>/`；釋回 `POST ipam/mappings/<id>/retired/`（狀態變 `retired`）；列表 `GET ipam/mappings/` |
| Private Pool 預覽 | `GET … private-ip-pool-preview?ip_table_name=<網段群組>` |
| SD 私有 Pool | `POST ipam_internal/internal-service-pools/auto-split/` |

**畫面共通**：
- TWNIC Pool、IP Pool管理 是**卡片**，不是表格；卡片上有已配發 %。
- 固定網路配發 › 新增：上方「選網段」填 CIDR、數量後要按「**遞進式推薦**」才列出可配網段；送出按鈕叫「確認」。
- 行動網路配發 › 新增：依序選 網段群組 → NE 區域 → PGW → APN → Pool → 大小（「/28」按鈕或「其他CIDR」下拉）→ 網段卡片才出現。
- PGW管理：右邊只顯示左邊選中的 PGW（預設 CMGA01）。
- 列上按鈕只有圖示：釋回＝`.icon-recycle`，確認框要填「釋回原因」。

## 2. 流程

### 固網

#### P01 建 Pool → 卡片出現
- 步驟：TWNIC Pool 管理 › 新增Pool（網段、CIDR、業務部門 TFN）→ 確認。
- 檢查：卡片出現、已配發 0%、啟用；固網 變更歷程 › Pool管理 頁籤多一筆「新增 TWNIC Pool」。
- 清理：`DELETE public-ip-pools/<id>/`。
- 現況：API ✅（`_api/IPAM/01_固網.api.spec.ts`，11-05）；畫面 ✅（`I1建Pool`，沒驗變更歷程）

#### P02 固網配發 → 釋回
- 前置：從種子 Pool `203.0.113.0/24` 動態找一段可配 /28（遞進式推薦列出的）。
- 步驟：固定網路配發 › 新增配發 → CIDR /28、數量 1 → 遞進式推薦 → 選網段卡片 → 服務類別、子類別、狀態＝配發、業務類型＝固定網路、配發對象 `QA-FLOW` → 確認 → 列上釋回（填原因）。
- 檢查：配發後列表出現、Pool 卡片已配發 % 上升、變更歷程多「新增配發」；釋回後列表消失、% 回原值、歷程多「釋回網段」、網段回到可配清單。
- 現況：API ✅（`_api/IPAM/01_固網.api.spec.ts`，11-05）；畫面 ✅（`I1+I2`，沒驗變更歷程）

#### P03 規劃 → 配發
- 前置：API 建一筆狀態＝規劃（`reserved`）的配發。
- 步驟：固定網路配發 › 那筆的「配發」→ 確認「是否確認要配發此項目？」。
- 檢查：狀態變已配發；變更歷程多「配發完成」。
- 清理：刪掉。
- 現況：API ✅（`_api/IPAM/01_固網.api.spec.ts`，11-05）；畫面 ✅（`I3`）

#### P04 編輯固網配發 → 變更歷程
- 步驟：P02 配好的那筆 → 編輯（改配發對象）→ 確認。
- 檢查：列表顯示新值；變更歷程多一筆修改紀錄（操作類型實作時記下來）。
- 現況：API ✅ `_api/IPAM/05_固網編輯配發.api.spec.ts`；畫面 ✅ `_flow/IPAM/P04_編輯配發.flow.spec.ts`（11-24 連過兩次）

#### P05 停用的 Pool 不能配
- 種子 `192.0.2.192/28`（停用）。新增配發時遞進式推薦不出現它的網段。
- 現況：API ✅（`_api/IPAM/01_固網.api.spec.ts`，11-05）；畫面 ✅（`I9`）
- 〔問〕Pool 停用後，它底下**已有的**配發從列表消失（業務規則問題 #14），是不是對的？

#### P06 配滿的 Pool 不能配
- 種子 `192.0.2.128/28`（配滿）。新增配發時不出現它的網段。
- 現況：API ✅（`_api/IPAM/01_固網.api.spec.ts`，11-05）；畫面 ✅（`I8`）

#### P07 重疊的 Pool 被擋
- 新增 `203.0.113.0/25`（跟種子重疊）→ 被擋、不會建立。
- 現況：API ✅（`_api/IPAM/01_固網.api.spec.ts`，11-05）；畫面 ✅（`I10`）

#### P08 IPv6 配發
- 從種子 `2001:db8::/48` 配一個 /64 → IPv6 頁籤列表出現 → 釋回後消失。
- 現況：API ✅（`_api/IPAM/01_固網.api.spec.ts`，11-05）；畫面 ✅（`I11`）

#### P09 Loopback 服務
- 種子 `203.0.113.32/28`（子類別 Loopback）。Loopback&WAN服務 › 新增 Loopback，來源網段選它。
- 檢查：列表出現、來源網段可配 % 下降；刪除後回原值。
- 也要測：固定網路配發 列上「Loopback」連結 → 跳到 Loopback&WAN服務 並帶篩選；「＋」直接開新增。
- 現況：API ✅（`_api/IPAM/01_固網.api.spec.ts`，11-05）；畫面 ✅（`I7`，沒測連結和＋）

#### P10 WAN 服務
- 種子 `203.0.113.48/28`（子類別 WAN）。Loopback&WAN服務 › WAN 服務 › 新增配發 → 新增 WAN 服務（網段來源、Wan Prefix、甲乙端 Prefix、NE 區域）。
- 檢查：同 P09（使用者 10-22：「差不多」，不同處實測時記下來補進這裡）。
- 〔實測 11-24〕跟 P09 不同處：網段來源下拉顯示「203.0.113.48/28可配 75%」（`GET source-allocations/?fixed_network_type=wan…`）；Wan Prefix 預設 30、甲乙端 Prefix 預設 32 → 列出候選 /30（`available-candidate`）→ 點一個，甲端 IP 自動帶入；乙端 IP 是下拉（`GET fixed-network-wans/endpoint-options/`）；送出 `POST fixed-network-wans/`；移除＝`POST …/<id>/cancel/`。
- **已知問題（11-24）**：`endpoint-options` 回 404，乙端 IP 下拉「無資料」、必填擋住，**畫面上新增不了 WAN**；API 直接建可以。
- 現況：API ✅（`_api/IPAM/06_固網WAN與設定.api.spec.ts`，11-24 連過兩次）；畫面 ❌ 紅 `_flow/IPAM/P10_WAN服務.flow.spec.ts`（乙端 IP 下拉無資料，系統問題）

#### P11 固網系統設定 → 配發下拉
- 固網 系統設定 新增服務子類別 `QA-FLOW` → 固定網路配發 › 新增 的子類別下拉選得到。清理：刪掉。
- 〔實測 11-24〕新增＝`POST /assetsmanagerapi/syscodes/`（parent＝SUB_TYPE 根）；下拉來源 `GET syscodes/?sys_table=ipam_subnet&sys_column=SUB_TYPE&parent__isnull=false`；列上紅鈕刪除 →「確認刪除？」。
- 現況：API ✅（`_api/IPAM/06_固網WAN與設定.api.spec.ts`，11-24 連過兩次）；畫面 ✅ `_flow/IPAM/P11_固網系統設定.flow.spec.ts`（刪除後的下拉改讀同一支 API）

### 固網 ↔ 行網

#### P12 固網配發（業務類型＝行動網路）→ 行網 Public Pool → 直接配發
- 步驟：
  1. 固定網路配發 新增一段 /28，業務類型＝**行動網路**
  2. 行網 IP Pool管理 › Public Pool：出現這段、來源標「固網配發」
  3. 行動網路配發 › 直接配發，Pool 選它，配一個 /30
- 檢查：步驟 2 出現；步驟 3 後 Public Pool 已用 IP 增加。
- 清理：行網釋回 → 固網釋回。
- 現況：API ✅（`_api/IPAM/03_跨固網行網.api.spec.ts`，11-05 連過兩次：Public Pool 出現、pool_type＝Fixed；直接配發 /30 已用增加；行網釋回 → 固網釋回後 Pool 消失）；畫面 ✅ `_flow/IPAM/P12_固網轉行網.flow.spec.ts`

#### P13 釋回被行網用到的固網配發要擋
- 種子 `203.0.113.16/28` 底下有行網直接配發 `203.0.113.16/29`。固定網路配發 › 這筆列上釋回 → 填原因 → 確認。
- 檢查（使用者 11-24 畫面實測）：被擋，提示「此配發已被使用中的 IPAM 對應引用，無法釋放。」；這筆仍是已配發、行網那筆還在。
- 現況：API ✅ `_api/IPAM/07_釋回擋與SD配發.api.spec.ts`；畫面 ✅ `_flow/IPAM/P13_釋回被行網用到.flow.spec.ts`（11-24；瀏覽器 en-US 時畫面不跳提示，畫面版用 zh-TW）

#### P14 行網 TWNIC Pool → Public Pool（行網配發）
- 行網 TWNIC Pool › 行動網路 新增 Pool → IP Pool管理 › Public Pool 出現、來源標「行網配發」。
- 現況：API ✅（`_api/IPAM/05_行網設定與編輯.api.spec.ts`，11-24 連過兩次：Public Pool 出現、pool_type＝Mobile）；畫面 ✅ `_flow/IPAM/P14_TWNIC轉Public.flow.spec.ts`（11-24，卡片標「行網配發」；行動網路頁整頁是 iframe）

### 行網

#### P15 PGW／APN → 新增配發下拉
- 步驟：PGW管理 › 點左邊 SRMGA02 → 新增 APN（配發方式＝直接配發）→ 行動網路配發 › 新增 › 直接配發 › PGW 選 SRMGA02。
- 檢查：APN 下拉選得到新的那個。清理：刪掉。
- 現況：API ✅（`_api/IPAM/05_行網設定與編輯.api.spec.ts`）；畫面 ✅ `_flow/IPAM/P15_APN下拉.flow.spec.ts`（11-24 連過兩次）

#### P16 停用的 PGW／APN 選不到
- 種子 UPFA01＋test.iot（停用）。行動網路配發 › 新增 › PGW 選 UPFA01 → APN 下拉不該有 test.iot。
- 已知：業務規則問題 #17 實測**仍選得到**，是否算 bug 待確認。
- 現況：API ❌ 紅（`02_行網.api.spec.ts`：後端用停用的 UPFA01＋test.iot 建直接配發回 201、真的建出來，11-05；待 #17 確認，已交缺陷員）；畫面 ✅（`I6`）

#### P17 直接配發 → 釋回
- 種子 Public Pool `203.0.113.16/28`。直接配發 `/30` → 列表出現、Public Pool 已用 IP 增加 → 釋回 → 狀態 `retired`、已用回原值。
- 現況：API ✅（`_api/IPAM/02_行網.api.spec.ts`，11-05）；畫面 ✅（`M1`）

#### P18 一般配發（Public＋UE）
- 前置：Private Pool 用**全新的** `100.65.1.0/24` 或自己建一個（用過一塊的 Private Pool 不會再出現在 UE 下拉，業務規則問題 #13）。
- 步驟：行動網路配發 › 一般配發 → 網段群組 MQN_IP-table、NE 區域 MQN、PGW SRMGA01、APN Internet → 外部 Pool 選一段 → UE Pool 選一段 → 確認。
- 檢查：列表出現；Public Pool、Private Pool 已用都增加（使用者 10-22 確認）。
- 清理：釋回。
- 現況：API ✅（`_api/IPAM/02_行網.api.spec.ts`，11-05 連過兩次：Public 與 Private Pool 已用都增加、釋回後回原值）；畫面 ✅ `_flow/IPAM/P18_一般配發.flow.spec.ts`

#### P19 內部配發（只有 UE）
- 同 P18，PGW SRMGA01、APN mms（配發方式＝內部），只選 UE。
- 檢查：列表出現；Private Pool 已用增加。
- 現況：API ✅（`_api/IPAM/02_行網.api.spec.ts`，11-05 連過兩次：Private Pool 已用增加、釋回後回原值）；畫面 ✅ `_flow/IPAM/P19_內部配發.flow.spec.ts`

#### P20 行網配發 編輯 → 變更歷程
- 改備註（畫面只能改備註，`PATCH mappings/<id>/`）→ 列表顯示新備註；行網 變更歷程多一筆。
- 現況：API ✅（`_api/IPAM/05_行網設定與編輯.api.spec.ts`）；畫面 ✅ `_flow/IPAM/P20_行網編輯.flow.spec.ts`（11-24 連過兩次；備註要展開列才看得到，歷程「編輯配發」）

#### P21 行網系統設定 → Private Pool
- 行網 系統設定 新增網段群組 `QA-FLOW` → IP Pool管理 › Private Pool 左側清單出現。清理：刪掉。
- 現況：API ✅（`_api/IPAM/05_行網設定與編輯.api.spec.ts`，左側清單＝`syscode/ipam_mapping/IP_TABLE_NAME/`）；畫面 ✅ `_flow/IPAM/P21_行網系統設定.flow.spec.ts`（11-24 連過兩次，畫面新增→出現→畫面刪除→消失）

#### P22 SD 私有網路配發：新增 Pool → 部門列表出現
- 步驟：SD 私有網路配發 › 新增 Pool（部門、起始網段、大小、數量）→ 儲存。
- 檢查（使用者 11-24）：左邊選那個部門，列表出現新增的那幾段。清理：刪掉。
- 現況：API ✅ `_api/IPAM/07_釋回擋與SD配發.api.spec.ts`；畫面 ✅ `_flow/IPAM/P22_SD私有網路配發.flow.spec.ts`（11-24；admin 現在打得開 SD 頁）
- 已知 bug：重疊時顯示英文錯誤訊息（業務規則問題 #4）。

#### P24 批次刪除：Private Pool、SD 私有網路配發
- 前置：自己建 3 段沒配發過的 /24（Private：MQN_IP-table `100.91.0.0` 起；SD：IP網路部 `100.92.0.0` 起；都用 auto-split 一次建 3 段）。
- 步驟：IP Pool管理 › Private Pool › MQN_IP-table（SD：IP網路部 頁籤）→ 搜 `100.91.` → 勾前 2 段 →「批次刪除」→ 提醒「確認刪除？」→ 確認。
- 檢查（〔操作說明〕「勾選的網段會一起刪除」）：勾的 2 段不見、沒勾的第 3 段還在。
- 〔問〕Pool 底下已有配發時要不要擋（問題卡 QC-22，11-13 開）：回覆前只測沒配發過的。
- 〔實測 11-13〕Private：API 文件沒有 DELETE，但 `DELETE ipam/private-ip-pools/<id>/` 回 204；SD：`POST ipam_internal/internal-service-pools/batch-delete/ {ids}`。
- **環境限制（11-13）**：admin 的選單權限沒有 `/sdAllocate`，SD 頁直接被導到 `#/404`，畫面版先 skip；API 版照跑。
- 清理：`finally` 刪掉剩下的。
- 現況：API ✅ `_api/IPAM/04_批次刪除.api.spec.ts`（Private＋SD）；畫面 ✅ Private `_flow/IPAM/P24_批次刪除.flow.spec.ts`、SD skip（環境限制）；11-13 連過兩次

### 儀表板

#### P23 配發後儀表板數字變
- 用 **/24** 配發（儀表板以 /24 為計算單位，小於 /24 不會動，使用者 10-14 確認設計如此）。
- 檢查：固網 儀表板 配發數、使用率變；行網 儀表板 Top 6 高使用率。100% 配滿的 Pool 不列在 Top 6（設計如此）。
- 〔實測 11-24〕自己建 /23 Pool（固網 `198.18.16.0/23`、行網 `198.18.24.0/23`），配一個 /24 → 總資源＋2、配發＋1、Top 6 列出 50%；再配一個 → 100% 不列。API：`ipam/fixed-network-dashboard/`、`ipam_mobile/dashboard/`（＋`details/?top=6`）。清理：固網配發**釋回後 Pool 仍刪不掉**（409 public_ip_pool_in_use），要先 DELETE 配發再刪 Pool。
- 現況：API ✅（`_api/IPAM/07_儀表板.api.spec.ts`，固網＋行網，11-24 連過兩次）；畫面 ✅ `_flow/IPAM/P23_儀表板.flow.spec.ts`

## 3. 先跳過

- 權限（U1～U9：各角色看得到什麼、直接打 API）：11-03 決定先跳過。已知越權 bug（沒 IPAM 角色打 API 可以建資料）在 Notion。
- 主網段切分：後端在修（業務規則問題 #16）。
- 多人同時配發同一段。

## 4. 〔問〕清單

P05 停用 Pool 後既有配發消失對不對、P16 停用 APN 還選得到算不算 bug。（P13、P22 使用者 11-24 已答）

## 5. 產的順序

1. 抽 `_api/IPAM/_lib.ts`，把已有畫面版的 P01～P09、P16、P17 各補一支 API 版
2. P12、P18、P19（跨固網行網、一般／內部配發）
3. P02、P01 補驗變更歷程，P04、P20
4. P10、P15、P14、P11、P21、P23
