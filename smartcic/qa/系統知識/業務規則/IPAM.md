# IPAM固網管理／IPAM行動網路管理：業務規則（實測探索）

> 2026-10-14 在 .89 空環境實際建資料探索出來的。文件中心**沒有** IPAM 的操作說明，使用者也不清楚流程，所以全部標〔實測〕。
> 這些是「系統現在的行為」，不一定等於「正確的行為」；標 ❓ 的要問開發。
> 版本：兩個模組都是 24.11.0。10/13 → 10/14 之間選單有變（新增 Loopback&WAN服務、SD 私有網路配發、行網的 TWNIC Pool），**還在開發中**。
> 實驗腳本：`scripts/_ipam_experiment.mjs`（E1～E7）；截圖與紀錄：`state/ipam-discovery/`。

## 頁面

| 模組 | 頁面 | 網址 | 新增按鈕 |
|---|---|---|---|
| 固網 | 儀表板 | `#/dashboard` | — |
| 固網 | TWNIC Pool 管理（頁籤：固定網路／行動網路；IPv4／IPv6） | `#/ipPool`（轉到 `#/ipPool/fixed`） | 新增Pool |
| 固網 | 固定網路配發 | `#/allocate` | 新增配發 |
| 固網 | Loopback&WAN服務（10/14 新出現） | `#/serviceFixed` | 新增配發 |
| 固網 | 變更歷程 | `#/fixedHistory` | — |
| 固網 | 系統設定（服務類別、服務子類別、區域） | `#/fixedSetting` | 新增資料 |
| 行網 | 儀表板 | `#/mobileDashboard` | — |
| 行網 | 行動網路（TWNIC Pool 行動網路頁籤） | `#/twnicpool/mobile` | 新增Pool。〔2026-10-14 唯讀探查確認〕這裡建的是**行網自己的公有 Pool**（API `public-ip-pools?pool_type=Mobile`，跟固網 TWNIC Pool 同一支 API、只是 type=Mobile）。會出現在 IP Pool管理 › Public Pool，卡片標籤「行網配發」（2026-10-15 使用者截圖確認；固網配發業務類型＝行動網路的網段則標「固網配發」）。 |
| 行網 | IP Pool管理（頁籤：**Public Pool／Private Pool**） | `#/pool` | Public Pool：沒有（來自固網配發）；**Private Pool：新增**（左邊依網段群組分，使用者 10/14 截圖指出，我先前漏看這個頁籤） |
| 行網 | 行動網路配發（頁籤：一般配發／直接配發／內部配發） | `#/mobileAllocate` | 新增配發 |
| 行網 | SD 私有網路配發（10/14 新出現；頁籤：IP網路部、固定網路部、NT & SITC、RAN、CS、TST、Other） | `#/sdAllocate` | 新增 Pool |
| 行網 | PGW管理（左邊是 PGW 清單，右邊是選中 PGW 的 APN 對應） | `#/pgw` | 新增 |
| 行網 | 變更歷程 | `#/mobileHistory` | — |
| 行網 | 系統設定（網段群組、NE區域、PGW、APN (ip-pool)、VAS、SD Private部門、RADIUS-1、RADIUS-2） | `#/mobileSetting` | 新增資料 |

## 資料的前後關係〔實測〕

```
固網 TWNIC Pool（新增Pool：網段＋CIDR＋業務部門 TFN/GCN）
   │
   ▼
固定網路配發（從 Pool 切網段：CIDR、數量 → 選網段卡片 → 服務類別、子類別、狀態、業務類型、配發對象）
   │
   ├─ 業務類型＝固定網路 ─▶ 只留在固網
   ├─ 業務類型＝行動網路 ─▶ 出現在【行網 IP Pool管理】，來源標「固網配發」
   │                          │
   │                          ▼
   │                  行動網路配發「直接配發」的外部 Pool（PUBLIC IP）
   │                          ▲
   │      行網 PGW管理（PGW＋APN 對應）─┘ 配發時的 APN 下拉只出現這個 PGW 已設定的 APN
   │
   ├─ 子類別＝Loopback ──▶ 出現在【Loopback&WAN服務 › Loopback 服務】的「來源網段」
   └─ 子類別＝WAN ───────▶ 出現在【Loopback&WAN服務 › WAN 服務】的「網段來源」〔2026-10-15 補探索 G2 實測〕
      ⚠ 兩個下拉都**也列出整個 Pool**（例 203.0.113.0/24），不只該用途的配發網段 —— ❓ 待確認（問題清單同一條）

行網 SD 私有網路配發（新增 Pool：部門＋起始網段＋/8,/16,/24＋網段數量）—— 跟 UE Pool 無關
行網 IP Pool管理 › Private Pool（依網段群組新增）──▶ 行動網路配發「一般配發」「內部配發」的 UE Pool（私有 IP）
   （API `private-ip-pool-preview?ip_table_name=<網段群組>`；沒有時後端回「No enabled private pools found in IP table …」）
```

## 操作細節（寫測試要知道的）〔實測〕

| 頁面 | 細節 |
|---|---|
| TWNIC Pool 管理 | 列表是**卡片**，不是表格；卡片上顯示已配發 %、各服務類別 % |
| 固定網路配發 新增 | 上方「選網段」區塊：填 CIDR、數量後，**預設模式（progressive=true）在空 Pool 也顯示「目前沒有可顯示的網段」**；按一下「遞進式推薦」才列出所有可配網段（API `calculate-available-subnets…?progressive=false`），再點網段卡片。不點網段直接送出 →「請選擇網段」 |
| 行動網路配發 新增 | 先選網段群組、NE 區域、PGW、APN；選 Pool 後**還要再選大小**（「/28」按鈕或「其他CIDR」下拉 /28～/32），網段卡片才出現；按鈕叫「**確認**」不是「確定」。沒選網段 →「外部網路為必填」 |
| PGW管理 | 列表只顯示左邊選中的 PGW（預設第一個 CMGA01）的資料；建在 SRMGA01 要點左邊的 SRMGA01 才看得到 |
| SD 私有網路配發 | 列表依部門頁籤顯示，預設「IP網路部」 |
| 變更歷程 | 配發會記錄（新增配發／配發完成／釋回網段）。**Pool 也會記錄**：「Pool管理」頁籤有「新增 TWNIC Pool」「編輯 TWNIC Pool（列出變更欄位，例：Description）」「停用 TWNIC Pool（原因帶備註）」〔2026-10-15 補探索 G8 實測，`scripts/_ipam_gap_explore.mjs`；後端 `lifecycle-history` 的 `domain_type=public_ip_pool`〕 |

## 依資料狀態才出現的功能〔實測，2026-10-14 有資料後的探索〕

| 頁面 | 列的條件 | 功能 |
|---|---|---|
| 固定網路配發 | 已配發 | 展開列（子網段）、編輯、**主網段切分**（再切成更小的網段）、**釋回**（還給 Pool） |
| 固定網路配發 | **規劃中** | 多一顆「配發」：確認框「是否確認要配發此項目？配發後將依設定內容進行發送。」 |
| Loopback&WAN服務 › **WAN 服務**頁籤（配發頁列上的「WAN」連結會帶「來源網段」篩選跳到這裡） | 有子類別＝WAN 的配發 | **新增配發 → 新增 WAN 服務**（網段來源、Wan Prefix、甲乙端 Prefix、NE 區域、甲端 IP／Device／Port、乙端 IP／Device／Port、用途、說明）〔2026-10-15 G2 更正位置；實際送出成功的畫面還沒走到〕 |
| 行動網路配發 | 已配發 | 展開列、編輯、釋回 |
| 兩個儀表板、變更歷程 | 有資料 | 列可以點，但**點了不會開任何下一層畫面**（網址不變、沒有對話框、沒有新 API）〔2026-10-15 補探索 G9：建 /24 資料後儀表板數字正常出現，點 Top 6 列、可支援配發能力列都沒反應；變更歷程點列也沒反應〕 |

> 空環境時這些都點不到，所以**每種狀態都要有一筆種子資料**（`scripts/seed/seed_ipam.mjs`）。

## 寫入 API〔實測〕

| 動作 | API |
|---|---|
| 建固網 Pool | `POST /ipamapi/ipam/public-ip-pools/` |
| 固網配發 | `POST /ipamapi/ipam/public-ip-customer-allocations/combo-batch/` |
| 建 PGW／APN 對應 | `POST /ipamapi/ipam/common-configs/` |
| 行網配發 | `POST /ipamapi/ipam/mappings/batch_create/`（mapping_type: direct／…） |
| 行網配發 編輯 | `PATCH /ipamapi/ipam/mappings/{id}/`（畫面只能改備註）〔2026-10-15 G6〕 |
| 行網配發 釋回 | `POST /ipamapi/ipam/mappings/{id}/retired/`（填釋回原因）→ 狀態變 **`retired`**（不是 released），Public Pool 已用 IP 隨即扣回〔2026-10-15 G6〕 |
| 建 SD 私有 Pool | `POST /ipamapi/ipam_internal/internal-service-pools/auto-split/` |

## 使用者確認的規則（2026-10-16）

- **遞進式推薦**：操作說明寫的「優先從已用過一部分的 Pool 推薦，讓配發集中」是對的（使用者確認）。
- **SD、子類別 B1／B3／RSV**：名稱是客戶提供的資料，文件不用解釋意思。
- **一般／直接／內部配發**（2026-10-20 已問開發確認）：一般配發＝內網配到外網；直接配發＝外網 IP 直接配給內網設備；內部配發＝內網 IP 配給內網設備。跟 PGW管理 的設定有關。
- **同一個 APN 在同一台 PGW 設多種配發方式**：❌ 2026-10-20 重新核對，**推翻**原本「使用者實測可以」的說法。(1) 新增 APN 時，前端下拉會擋掉該 PGW 底下已經用過的 APN 名稱，選不到，所以透過畫面正常操作沒辦法對同一個 APN 建第二筆不同配發方式的設定。(2) 原本記錄「CMGA01 的 mms 設『直接配發』，在『一般配發』頁籤也選得到」也不成立：API（`common-configs?pgw_name=CMGA01&mapping_type=standard`）跟實際操作畫面（開新增配發視窗、一般配發頁籤、PGW=CMGA01）都證實 APN 下拉只有 `5gdpipool089`、`ctm`、`Internet`，沒有 mms。**操作說明 PGW管理 原本寫的「同一台 PGW 下，APN 不可重複」是對的，不用改。**
- **主網段切分（拆分）做不成**：後端在修。
- **行網 TWNIC Pool（IPAM行動網路管理 › TWNIC Pool 管理 › 行動網路）**：行網也可以自己新增 Pool；例如向 TWNIC 申請一段 /16，整段就都是行網的（不經過固網）。
- **IP Pool管理 › Public Pool 是混合的**：一部分是固網配過來的（固定網路配發 業務類型＝行動網路，標「固網配發」），一部分是行網自己在 TWNIC Pool › 行動網路 建的（標「行網配發」）。**行網自己建的卡片說明顯示「System-generated mobile source projection.」是正常的**，不是錯誤。
- **行動網路配發要先設定 PGW管理**：PGW管理設好 PGW／APN 與配發方式，行動網路配發的一般／直接／內部配發才能用。
- **SD 私有網路配發幾乎獨立**，跟其他頁面沒什麼關係。
- **儀表板「可支援配發能力」**：先以大的區塊為主——剩下的連續空間夠切一個 /18，就列 /18（依此往下）。只被配走一小塊、切不出完整計算單位的 Pool 不算可配。
- **儀表板 Top 6（固網「Top 6 滿載 Pool 使用率」、行網「Top 6 Pool 高使用率」）**：預設不列已 100% 配滿的 Pool（API show_all=false）。是設計如此，文件要寫。
- **Loopback&WAN服務的資料來源**：固定網路配發裡**子類別＝Loopback 或 WAN** 的配發，才會出現在 Loopback&WAN服務當來源網段。
- **固定網路配發列上的兩個小功能**（子類別＝Loopback／WAN 的列）：「Loopback」文字連結（滑鼠提示「跳轉到 Loopback 服務頁面」）→ 跳到 Loopback&WAN服務；「＋」（提示「新增 Loopback 服務」）→ 直接開「新增 Loopback 服務」視窗，來源網段已帶入這一列（例 203.0.113.32/28 可配 75%）。

## 發現的問題與疑點

| # | 頁面 | 現象 | 判斷 |
|---|---|---|---|
| 1 | IPAM固網管理 › 儀表板、IPAM行動網路管理 › 儀表板 | 配了 2 個 /28（Pool 卡片顯示已配發 12.5%），儀表板「配發 0、使用率 0%」 | ✅ **設計如此，非缺陷**（2026-10-14 使用者確認）：儀表板計算單位 **IPv4＝/24、IPv6＝/48**（頁面各頁籤有寫明），小於該單位的配發會被算成 0。**測試影響**：儀表板配發/使用率斷言，只有配發量 ≥ 1 個單位（IPv4 一個 /24、IPv6 一個 /48）時才會變動；更小的流程改用 Pool 卡片 % 驗，不要拿儀表板數字當斷言。 |
| 2 | IPAM固網管理 › 固定網路配發（新增） | 預設模式下，空的 Pool 也顯示「目前沒有可顯示的網段」；按「遞進式推薦」反而列出全部、按「顯示全部」反而變空，**按鈕文字跟行為看起來相反** | ~~❓ 疑似缺陷~~ ✅ **不是缺陷（2026-10-15 重測）**：兩顆是切換鈕，實心＝目前模式；預設遞進式推薦只推「已配過一部分的 Pool」，空環境當然沒有，切到顯示全部就列出全部 |
| 3 | IPAM固網管理 › 固定網路配發（新增） | 「TWNIC Pool」篩選下拉是空的（明明有 1 個 Pool） | ~~❓ 疑似缺陷~~ ✅ **不是缺陷（2026-10-15 重測）**：下拉只列遞進式推薦用得到的 Pool（標「可用 N」），空環境沒有 |
| 4 | IPAM行動網路管理 › SD 私有網路配發（新增 Pool） | 網段重疊時，畫面直接顯示英文原文「error_code: INTERNAL_SERVICE_POOL_OVERLAP message: The subnet overlaps…」 | 缺陷：錯誤訊息應該是中文 |
| 5 | IPAM行動網路管理 › 行動網路配發 | 網段群組底下沒有 Private Pool 時，畫面直接顯示後端英文「No enabled private pools found in IP table MQN_IP-table.」，主控台 404 | 缺陷：錯誤訊息應該是中文（UE Pool 要先到 IP Pool管理 › Private Pool 建，不是缺陷） |
| 6 | IPAM行動網路管理 › PGW管理（10/13 觀察） | ~~一進頁面 `syscode/ipam_mapping/radius_1st`、`radius_2nd` 回 404~~ | ✅ **不成立（2026-10-20 重測）**：兩支現在都回 200。RADIUS-1 下拉打開確實是空的，但原因查到了：`scripts/seed/seed_ipam.mjs` 建 PGW／APN 時刻意把 `radius_1st`、`radius_2nd` 留空，種子資料本來就沒建 RADIUS 選項，不是查詢失敗。10-13 的 404 應該是空環境時期的現象，環境裡的資料／設定後來已經補齊。 |
| 7 | IPAM行動網路管理 › 變更歷程（10/13 觀察） | ~~`syscode/get_lifecycle_actions/mapping/` 回 404~~ | ✅ **不成立（2026-10-20 重測）**：回 200，資料正常（`配發規劃/plan`、`配發完成/done`）。同樣判斷是空環境時期的現象，現在環境已有資料，不會再遇到。 |
| 8 | 兩個模組的 系統設定（新增資料） | 「項目」「備註」的提示字都是「請輸入網段」 | 小問題：提示字複製錯 |
| 9 | IPAM固網管理 › 變更歷程 | ~~建 Pool 沒有留下紀錄，只有配發有~~ | ✅ **2026-10-15 重測不成立**：新增／編輯／停用 Pool 都會在「Pool管理」頁籤留紀錄（補探索 G8）。10-14 看不到，可能是當時只看了「網段配發」頁籤 |
| 10 | 兩個模組（API 共通） | 短時間大量操作後，後端回「**Request was throttled. Expected available in 295 seconds**」（限流約 5 分鐘），畫面直接顯示這段英文，下拉選單全部變空 | 錯誤訊息應該是中文；❓ 限流門檻多少、一般使用者連續操作會不會被擋（2026-10-14 探索＋實驗後觸發）。**門檻很低**：查 APN 的 `common-configs` 在配發表單切 3 個頁籤、各選一次 PGW 就回 429 類「Rate Limit Exceeded（E4001）」，APN 下拉變空——一般使用者正常操作也可能碰到 |
| 11 | IPAM行動網路管理 › 行動網路（`#/twnicpool/mobile`） | ~~直接打網址打開，等 20 秒「新增Pool」按鈕都沒出現；從選單點進去才正常（使用者截圖）~~ | ✅ **不成立**（2026-10-16 使用者實測：直接打網址、按 F5 都正常；10-14 是自動化瀏覽器冷啟動看到的）。截圖腳本從選單進去的寫法可保留，不影響。 |
| 12 | IPAM行動網路管理 › 系統設定 | 探索程式用「新增資料」建了網段群組 `AUTO_63216`，它馬上出現在 IP Pool管理 › Private Pool 左側清單 | 不是缺陷；**測試資料要清掉** |
| 13 | IPAM行動網路管理 › 行動網路配發（一般配發、內部配發的 UE Pool） | Private Pool 只要被用掉一塊（例：`100.65.0.0/24` 配出一個 /28），**之後就不會出現在 UE Pool 下拉**，下拉停用並提示「需先至 IP Pool 管理建立 Private Pool」；後端 `private-ip-pool-preview` 其實有回這個池子（partially_used 1）。全新的 `100.65.1.0/24` 一建就出現 | **疑似缺陷**：剩下 15/16 的空間用不到（2026-10-14 實驗 E10、E11） |
| 14 | IPAM固網管理 › TWNIC Pool、固定網路配發 | Pool **停用**後，它底下已有的固定網路配發從列表消失（Pool 卡片仍顯示已配發 18.75%、變更歷程仍有 3 筆）；從它來的行網 Public Pool **在 IP Pool 視野顯示「已停用」（不是消失，2026-10-14 使用者截圖修正）**，之前從它配出去、還在用的行網配發（如 `203.0.113.16/29`）照常存在、仍是「已配發」 | ❓ 剩餘要確認：(a) 固網配發列表整個消失是否預期（vs 卡片%/歷程還在）；(b) **允許在「已停用」的 Pool 底下存在運作中的配發，是否預期**。追溯沒斷（來源池仍看得到）。 |
| 15 | IPAM行動網路管理 › 行動網路配發（新增） | UE 區塊預設用 /16 呼叫 `private-ip-preview-split`，Private Pool 是 /24 時回 404 | ❓ 疑似前端預設值不對。**測試影響（2026-10-15）**：每次打開新增配發表單都會打到這支 404，`tests/fixtures.ts` 的 API 監控會讓行網配發相關測試在收尾時失敗；要不要放行（`tests/config/apiMappings.ts` 的 `API_URL_IGNORE_PATTERNS`）待使用者決定 |
| 16 | IPAM固網管理 › 固定網路配發 › 主網段切分（列上「拆分」） | 填好起始網段與大小（例：`203.0.113.112/28` 切 /30，分配預覽正確列出 4 段）按確定 → 畫面顯示「demands: This field is required.」，切分沒有發生。**前端自己送出**的 `combo-batch` 請求只有 `parent_id`、`start_subnet`、`cidr`…，沒有後端要求的 `demands` | **疑似缺陷**：主網段切分整個功能做不成（2026-10-15 補探索 G1，兩次結果一致，`state/ipam-discovery/gap_run2.log`、`gap_run3.log`） |
| 17 | IPAM行動網路管理 › 行動網路配發（新增） | PGW 設定已**停用**的 UPFA01＋test.iot，在新增配發選 PGW＝UPFA01 後，APN 下拉**仍列出 test.iot** | ✅ **應該擋**（使用者 2026-11-05）：停用的 PGW／APN 下拉選不到、後端也要拒絕。現況前後端都沒擋（API 回 201，`_api/IPAM/02_行網.api.spec.ts` P16 紅）→ 已交缺陷員（Notion 工單） |
| 18 | IPAM行動網路管理 › SD 私有網路配發 › 匯出資料 | 匯出對話框的下拉是「匯出模式」：「交叉比對匯出資料」會匯出全部部門（CS/RAN/TST 欄位）；「依部門匯出資料」只有表頭 | 推測「依部門」是匯出**目前頁籤**的部門，而預設頁籤「IP網路部」本來就沒資料 → 不是缺陷（2026-10-15 補探索 G11）。❓ 要寫進文件前，切到有資料的部門頁籤再匯出一次確認 |
| 19 | 兩個模組（API 共通） | 沒有 IPAM 角色的帳號（`qa_no_ipam`）畫面看不到選單、網址 404，但直接打 `POST /ipamapi/ipam/public-ip-pools/` 回 201 建立成功；GET 回 200、0 筆（不是 403）；送空內容回 400（先驗格式、沒驗權限） | **缺陷，最高優先（越權）**：2026-10-14 確認、10-20 腳本＋使用者 Postman 兩次重現。驗證 `scripts/_ipam_authz_check.mjs`（測完用 admin 刪掉測試 Pool）。疑似所有 IPAM 寫入 API 都一樣 |

## 測試留下的資料（全部 QA- 標記）

| 資料 | 內容 |
|---|---|
| 固網 Pool | `203.0.113.0/24`（TFN，備註 QA-IPAM實驗-固網Pool） |
| 固網配發 | `203.0.113.0/28`（IA，固定網路）、`203.0.113.16/28`（TWM，行動網路）、`203.0.113.32/28`（TFN，子類別 Loopback） |
| 行網 PGW | SRMGA01 ＋ Internet（一般配發） |
| 行網配發 | `203.0.113.16/29` 直接配發；`198.51.100.252/30`＋`100.65.0.240/28` 一般配發；`100.65.1.240/28` 內部配發（APN mms） |
| 行動網路 TWNIC Pool | `198.51.100.0/24`（TWM，E9 建的） |
| 行網 PGW（追加） | SRMGA01＋mms（配發方式＝內部配發） |
| SD 私有 Pool | `100.64.0.0/24`（RAN） |
| 行網 Private Pool | `100.65.0.0/24`、`100.65.1.0/24`（MQN_IP-table，NE 區域 MQN） |
| 行網系統設定 | 網段群組 `AUTO_63216`（探索程式建的，要刪） |

## 名詞表

> 2026-10-14 整理。一般網路名詞是通用知識；跟這家公司內部用法有關的標 ❓，是推測，要請懂業務的人確認。

### 基本概念

| 名詞 | 意思 |
|---|---|
| IPAM | IP Address Management，IP 位址管理：記錄有哪些 IP、分給了誰、還剩多少 |
| IPv4／IPv6 | 兩代 IP 格式。IPv4 如 `203.0.113.5`，快用完了；IPv6 如 `2001:db8::1`，數量幾乎用不完 |
| 網段（Subnet） | 一整塊連續的 IP |
| CIDR（/24、/28…） | 網段大小的寫法，斜線後的數字越大，網段越小：/24＝256 個、/28＝16、/29＝8、/32＝1；數字每加 1，大小減半 |
| Pool（IP 池） | 一大塊還沒分出去的 IP，等著切成小網段配發 |
| 配發／規劃 | 配發＝正式給出去；規劃＝先預留 |

### 公有／私有 IP

| 名詞 | 意思 |
|---|---|
| Public IP | 網際網路上全世界唯一的 IP，要向管理單位申請 |
| Private IP | 只在內部網路用（如 `10.x.x.x`），各公司可以重複使用 |
| TWNIC | 台灣網路資訊中心，分配公有 IP 的單位。TWNIC Pool＝公司申請到的公有 IP |
| NAT | 多台設備用私有 IP、共用一個公有 IP 上網（例：子類別 KBRO_NAT） |

### 行動網路

| 名詞 | 意思 |
|---|---|
| UE | User Equipment，手機或物聯網裝置。UE IP／UE Pool＝發給手機用的 IP（通常是私有 IP） |
| PGW | Packet Gateway，手機網路和網際網路之間的閘道設備（SRMGA01 等是設備名稱） |
| UPF | 5G 版的 PGW（UPFA01、UPFW01 推測是 5G 設備） |
| APN | Access Point Name，手機上網選的「入口」，不同 APN＝不同用途（Internet、mms、test.iot…）；一台 PGW 可以有多個 APN |
| NE 區域 | Network Element 所在區域；CHO、CJN、MQN、TCH 推測是機房代號 ❓ |
| 網段群組（IP-table） | 推測是某區域可用的 IP 清單 ❓ |
| RADIUS | 驗證手機能不能上網的伺服器；RADIUS-1／RADIUS-2＝主要／備援 |
| AAA | Authentication／Authorization／Accounting，驗證、授權、計費 |
| VAS | Value-Added Service，加值服務；VAS-AAA、VAS-UP 是加值服務用的設定 ❓ |
| 一般／直接／內部配發 | 〔實測〕直接配發只要公有 IP；內部配發只要 UE（私有）IP；一般配發兩個都要。業務上的差別（2026-10-20 問開發確認）：一般配發＝內網配到外網；直接配發＝外網 IP 直接配給內網設備；內部配發＝內網 IP 配給內網設備 |
| RAN | Radio Access Network，無線接取網路（基地台那一段） |

### 固定網路

| 名詞 | 意思 |
|---|---|
| Loopback | 設備上的虛擬介面，常當設備的固定識別 IP，通常 /32 |
| WAN | 廣域網路，設備對外連線的介面和 IP |
| 服務類別 | IA（Internet Access ❓）、IDC（機房代管）、ADSL／FTTX（家用寬頻：電話線／光纖到府）、CDN Cache（內容快取）、Transit（跟其他業者互連）、Cable／KBRO（有線電視寬頻，凱擘）、TWM（台灣大哥大）、TFN（台灣固網） |
| 子類別 | IPVPN（企業專用網路）、VOIP（網路電話）、LAB／Test（實驗、測試）、RSV（保留 ❓）、B1／B3 ❓ |
| 業務部門 TFN／GCN | 〔系統設定〕TFN＝固網、GCN＝政府網路 |

### 畫面用語

| 名詞 | 意思 |
|---|---|
| 遞進式推薦 | 推測：優先從已經用掉一部分的區塊挑，讓 IP 用得緊湊、少碎片 ❓。所以空 Pool 在這個模式下沒有可推薦的網段 |
| SD 私有網路配發 | SD 推測是 Service Domain 或 Software-Defined ❓；看起來是各部門（RAN、CS、TST…）的內部私有 IP |
| YoY | Year over Year，跟去年同期比較 |
