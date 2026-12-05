# Antigravity-Telegram-Remote (`Agy-TGR`)

透過 **Telegram Supergroup（Forum Topics）** 遠端操作與監控本機 **Antigravity IDE** 對話的擴展套件（簡稱 **`Agy-TGR`**）。  
將單一 `.vsix` 裝入 IDE 後，由擴展自動維護一個隨 IDE 生命週期啟動／退出的本機單例 Daemon，支援多開視窗共享連線、雙向圖文對話、本輪更動審核（Accept / Reject All）、靜音穿透提醒，以及選用的無干擾 CDP 遠端輸入模式。

---

## 核心特色

- **一對話一 Topic（Forum Topics 隔離）**：控制大廳負責連結／建立／管理對話，各個對話獨立對應一個 Topic，標題自動以 `💬`（Active）／`💤`（Idle）呈現狀態。
- **零外部伺服器，隨開隨用**：本機單例 Daemon 僅監聽 `127.0.0.1` 並以每次啟動動態生成的 Bearer Token（`0600` 權限）保護；所有 IDE 視窗關閉後 12 秒自動優雅退出。
- **3 步驟精靈引導**：只填 Bot Token → 群組輸入 `/bind_lobby` 6 位碼自動完成綁定 → 選用 CDP 獨立捷徑（`Antigravity IDE (Agy-TGR)`，完全不動原系統捷徑）並支援一鍵重啟。
- **精準本輪 Diff 審核**：每輪 AI 回覆若有檔案修改，自動推送精簡的 `+ / -` 檔案更動卡片，附帶「下載完整 `.diff` 檔」與一鍵 `Accept All` / `Reject All` 按鈕。
- **靜音穿透通知（Notify-Once）**：平時群組可設為靜音不打擾；當開啟 `/notify` 或 IDE 選單中的 Notify-Once 時，下次重要事件會自動 `@username` 穿透靜音提醒，觸發後自動復歸。
- **雙向即時動態多語系（i18n）**：內建 `English`、`繁體中文` 與 `简体中文`，可透過 `auto` 跟隨 VS Code 顯示語言，或隨時在 IDE 控制選單／Telegram `/lang` 雙向切換並立即生效（無需重載 IDE），架構支援透過新增單一語系檔輕鬆擴充更多語言。

---

## 快速開始（3 步驟完成設定）

### 事前準備（Telegram 端）
1. 向 `@BotFather` 建立新 Bot 並取得 **Bot Token**。
2. 建立一個 Telegram 群組 → 進入群組設定開啟 **Topics（討論區／論壇）**，使其升級為 Supergroup Forum。
3. 將 Bot 加入群組並設為 **管理員（Administrator）**，確保勾選 **Manage Topics（管理主題）** 權限。
4. （建議）在群組內建立一個專門當「控制大廳」的 Topic（或直接使用 General 主題）。

### IDE 端安裝與 3 步驟設定
1. 在 Antigravity IDE 開啟擴展面板 → 右上角 `...` → **Install from VSIX...** → 選擇 `dist/antigravity-telegram-remote-<version>.vsix` 並重載視窗。
2. 點擊右下角狀態列 **`Agy-TGR`** 開啟控制選單：
   - **步驟 1：設定 Bot Token** — 貼上 Token 後 Bot 立即上線（此時僅回應 `/whoami` 與 `/bind_lobby`）。
   - **步驟 2：綁定控制大廳與帳號** — 到你的 Telegram 群組大廳輸入 `/bind_lobby` 取得 6 位驗證碼，貼回 IDE 即可自動帶入 Chat ID、大廳 Topic ID 與你的白名單帳號（亦可改用 `/whoami` 手動填入）。
   - **步驟 3：遠端輸入模式（CDP 設定，選用但推薦）** — 檢視 CDP 模式與剪貼簿模式差異後，可一鍵建立獨立捷徑 **`Antigravity IDE (Agy-TGR)`**（不動原版捷徑），並直接點「立即以 CDP 模式重啟 IDE」。

---

## Telegram 指令一覽表

> 所有指令均受使用者白名單（綁定的 `User ID`）與作用域隔離保護；大廳指令僅能在控制大廳執行，對話指令僅能在已綁定的對話 Topic 執行。

### 1. 初始化與通用指令

| 指令 | 可用位置 | 功能說明 |
| :--- | :--- | :--- |
| `/whoami` | 任意已加入群組 / Topic | 查詢目前群組的 `Chat ID`、所在 `Topic ID`、個人 `User ID` 與 `@username`（用於手動綁定或排錯）。 |
| `/bind_lobby` | 欲設為控制大廳的 Topic | 產生一次性 6 位數字驗證碼（有效 5 分鐘），回 IDE 確認後即完成大廳與個人白名單綁定。 |
| `/lang` | 大廳 / 對話 Topic | 互動切換顯示語言（`自動（跟隨 IDE）` / `English` / `繁體中文` / `简体中文`），立即雙向同步至 Telegram、指令選單與所有已連線的 IDE 視窗（免重載 IDE）。 |
| `/help` | 大廳 / 對話 Topic | 顯示依目前所在位置整理的簡要指令說明。 |

### 2. 控制大廳（Lobby）專屬指令

| 指令 | 功能說明 |
| :--- | :--- |
| `/link_topic` | 列出最近 100 筆 Antigravity 對話（依最後更新時間倒序），點擊編號即可連結成對應 Topic（預設保持 `💤 IDLE` 並**自動帶入最新 1 輪對話快照**），支援分頁（`More ➡️`）與已刪 Topic 自動清理。 |
| `/new_topic` | 跳出專案列表，點擊編號後直接輸入第一句提示詞，即於 IDE 建立全新對話並自動開好對應 Topic（搭配 CDP 模式可直接接續對話）。 |
| `/alias` | 跳出專案列表，點擊編號後直接輸入簡短別名（輸入 `-` 或 `reset` 可還原原名），自動套用於各清單並即時重新命名已綁定的 Topic 標題（格式 `💬 [別名] 對話標題`）。 |
| `/list` | 列出所有已與 Telegram Topic 綁定的對話、所屬專案與 Active / Idle 狀態。 |
| `/status` | 檢視本機 Daemon 狀態（PID、已連線 IDE 視窗數、開啟的工作區、CDP 連線狀態與 Notify-Once 狀態）。 |

### 3. 對話 Topic 專屬指令與互動

| 指令 / 操作 | 功能說明 |
| :--- | :--- |
| **直接傳送文字** | 遠端送出 Prompt 並喚醒為 `💬 ACTIVE`。若從 IDLE 喚醒且期間主機端有新對話，會附上精簡未讀輪數提示；若目標專案未開任何 IDE 視窗，會顯示警告並提供「📂 在 IDE 新視窗開啟該專案」按鈕。 |
| **直接傳送圖片** | 自動下載圖片至該對話專屬的 `scratch/tg-media/` 安全暫存目錄，並指示 Agent 讀取分析（不污染專案 Git）。 |
| `/sync` | 同步最新對話（**1 輪 = 1 組使用者提問 + Agent 回覆**；自動同步主機端輸入的 Prompt 而不重複回顯 Telegram 訊息）並進入 `💬 ACTIVE`。 |
| `/model` | 兩階段互動切換目前模型與思考程度（先選模型，再依該模型實際支援的思考程度如 Low / Medium / High / Extra High 點選切換；需啟用 CDP）。 |
| `/agent_cmd` | 動態讀取 Antigravity 原生支援的所有 `/` 指令（如 `/btw`、`/compact`、`/plan`、`/goal` 與各 Skills），點選後自動套用於下一則 Prompt 開頭，亦可點按鈕直接執行或取消（需啟用 CDP）。 |
| `/remote_mode` | 互動選擇插入「遠端手機操作模式」或「已回到電腦前」提示詞（告知 Agent 目前可做與暫不方便做的操作，不影響回覆詳細度），預設附於下一則訊息開頭或直接送出；可於設定自訂文案。 |
| `/notify` | 切換單次提醒（Notify-Once）開關，與 IDE 狀態列雙向即時同步；開啟後中途權限確認／提問卡片會 `@username 🔔` 提醒（但不消耗標籤），直到本輪最終回覆完成才自動復歸為 OFF。 |
| `/diff` | 重新檢視本輪（最近一輪）AI 修改的檔案 `+ / -` 摘要卡片，可下載完整 `.diff` 檔或進行 Accept / Reject。 |
| `/undo` | 互動選擇最近 6 輪內的對話 Checkpoint，先預覽受影響檔案清單並附 60 秒二次確認，可選擇「還原對話＋檔案」或「僅還原對話（保留檔案）」，完成後自動對齊同步游標（需啟用 CDP）。 |
| `/stop` | 中斷該對話目前正在執行的 Agent 生成流程（對應 IDE Interrupt 指令）。 |
| `/idle` | 手動將該 Topic 切換為 `💤 IDLE` 休眠狀態（停止背景主動推送，仍可隨時發訊息或 `/sync` 喚醒）。 |
| `/unlink_topic` | 解除該 Topic 與 Antigravity 對話的綁定並刪除該 Topic（保留本機對話紀錄）。 |
| `/delete_topic` | 跳出 60 秒二次確認卡，可選擇**永久刪除本機對話＋Topic**或**封存（Archive）本機對話＋刪 Topic**（若 Agent 執行中會自動擋下提醒先 `/stop`），完成後於 #控制大廳留存一行紀錄。 |

---

## 核心功能與運作方式

| 功能模組 | 說明 |
| :--- | :--- |
| **單一狀態列（Status Bar）** | 右下角常駐單一 `Agy-TGR` 項目，點擊開啟完整控制選單；開啟 Notify-Once 時自動切換為 `🔔 Agy-TGR` 高亮提醒，滑鼠懸停可檢視 Bot／Notify／CDP 狀態。 |
| **Markdown 渲染、表格轉換與長文附件** | AI 回覆自動轉換為乾淨的 Telegram HTML（保留程式碼區塊與格式，並自動將 Markdown 表格轉為窄表對齊 `<pre>` 或手機友善結構化卡片）；單則回覆超過 3,800 字元時，自動改以 `.md` 文件附件送出，避免截斷。 |
| **出站圖片回傳** | 當 Agent 在回覆中產生或引用本機圖片檔（如圖表、截圖）時，自動將圖片直接推送至對應 Telegram Topic。 |
| **本輪更動審核卡片** | 直接解析對話 `transcript_full.jsonl` 擷取「本輪」實際修改（不混入專案原本未追蹤的 Git 檔案），以精簡 `+N / -M` 清單呈現，並提供：`📄 下載本輪 Diff 檔`、`✅ 接受所有變更 (Accept All)`、`❌ 拒絕所有變更 (Reject All)`。每輪接受／拒絕後會鎖定狀態並保留原卡片 HTML 排版。 |
| **原生權限審批與互動提問同步（v0.4）** | 透過獨立可抽離的 `dist/cdp-approval-ui.js` 直接鎖定目標專案視窗的聊天 `iframe`，**僅針對 `ACTIVE`（或開啟 Notify-Once）的對話**偵測原生彈出的權限確認卡（Yes / Always Allow / No）與 `ask_question` 選擇題（單選、複選、附說明文字輸入、Skip），推送 Telegram 按鈕並直接觸發原生元件。**對非遠端桌面對話零干擾、不截斷原生權限白名單、無逾時限制**；若已在電腦端點擊，手機按鈕會自動更新為「💻 已於電腦端處理完成」。 |
| **CDP 模式 vs 剪貼簿模式** | **CDP 模式（推薦）**：透過本機 `127.0.0.1:9222` 載入 6 支各自獨立可抽離的模組（`cdp-prompt-input.js`、`cdp-approval-ui.js`、`cdp-model-selector.js`、`cdp-slash-commands.js`、`cdp-sidebar-projects.js`、`cdp-conversation-undo.js`），支援 `/new_topic` 新對話、冷啟動免先點輸入框、不碰剪貼簿、原生權限審批、模型切換、原生 `/` 指令、側欄精準專案對照與跨輪 `/undo` 還原；移除任一模組均不報錯且自動降級。<br>**剪貼簿模式（內建備援）**：免額外啟動參數，但受限於 Chromium 安全機制，IDE 重啟後或新對話需手動點過輸入框一次才能成功送出。 |
| **非破壞性獨立捷徑** | 步驟 3 建立名為 **`Antigravity IDE (Agy-TGR)`** 的獨立捷徑，不改寫任何原始系統捷徑，且可隨時於選單內一鍵移除。 |
| **一鍵 CDP 重啟** | 由本機 Daemon 記錄目前所有開啟的工作區，待 IDE 視窗正常關閉後（若有未存檔檔案會先提示存檔），以乾淨環境變數自動帶入 `--remote-debugging-port` 重新開啟工作區。 |

---

## IDE 指令與設定項

### 指令面板（Command Palette）

| 指令名稱 | 說明 |
| :--- | :--- |
| `Agy-TGR: Open Control Menu` | 開啟主控制選單（同點擊右下角 `Agy-TGR`） |
| `Agy-TGR: Toggle Notify-Once` | 切換單次 `@username` 穿透靜音通知 |
| `Agy-TGR: Pause / Resume Remote Service` | 免重載 IDE 手動暫停／恢復 Telegram Bot Polling 與背景同步 |
| `Agy-TGR: Configure Telegram Settings` | 依目前進度自動導向步驟 1 / 2 / 3 設定精靈 |
| `Agy-TGR: Configure CDP Mode & Shortcut (Step 3)` | 開啟 CDP 遠端輸入模式與獨立捷徑設定 |
| `Agy-TGR: Select Display Language (IDE & Telegram)` | 快速切換 IDE 與 Telegram 的顯示語言（免重載立即生效） |
| `Agy-TGR: Test Telegram Bot Connection` | 測試 Bot Token 與 Supergroup Forum 連線狀態 |
| `Agy-TGR: Restart Local Daemon` | 重啟本機單例 Daemon（套用 Port 變更或排除異常） |
| `Agy-TGR: Open Daemon Log` | 開啟 `~/.antigravity-tg-remote/daemon.log` 檢視日誌 |
| `Agy-TGR: Reset & Clean Up All Local Data` | 反安裝前徹底清理（停止 Daemon、移除 CDP 捷徑、清除 Token／設定與 `~/.antigravity-tg-remote/`） |

### 擴展設定（`settings.json`）

| 設定鍵 | 預設值 | 說明 |
| :--- | :---: | :--- |
| `agyTgRemote.language` | `"auto"` | 顯示語言設定（`auto` 跟隨 VS Code 語言 / `en` / `zh-TW` / `zh-CN`），同時套用於 IDE 與 Telegram 並雙向即時同步 |
| `agyTgRemote.telegramChatId` | `""` | Supergroup Chat ID（通常為 `-100` 開頭，步驟 2 自動填入） |
| `agyTgRemote.telegramUsername` | `""` | Notify-Once 觸發時要 `@tag` 的使用者名稱（不含 `@`） |
| `agyTgRemote.telegramUserId` | `""` | 授權白名單使用的數字 User ID |
| `agyTgRemote.activeTimeoutMinutes` | `30` | Topic 無互動後自動轉為 `💤 IDLE` 的分鐘數（`1–1440`） |
| `agyTgRemote.pullPageSize` | `8` | `/link_topic` 每頁顯示的對話筆數（`4–20`） |
| `agyTgRemote.daemonPort` | `48921` | 本機單例 Daemon 監聽埠（僅綁定 `127.0.0.1`） |
| `agyTgRemote.cdpPort` | `9222` | CDP 連線埠；設為 `0` 表示停用 CDP，一律改用剪貼簿模式 |
| `agyTgRemote.remoteModePrompt` | `""` | `/remote_mode` 遠端模式自訂提示詞（留空則使用內建預設範本） |

---

## 跨平台測試通過紀錄（OS Test Matrix）

> 圖例：✅ 已驗證通過 ｜ 🔄 已修正待複測 ｜ ⏳ 待測試 ｜ 🚧 規劃開發中

| 類別 | 測試項目 | Linux (Ubuntu) | Windows | macOS | 備註 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **核心基礎** | VSIX 安裝、單例 Daemon 自動啟動與多視窗共享 | ✅ | ✅ | ⏳ | 關閉全部視窗後 12 秒自動退出 |
| **核心基礎** | 步驟 1（Bot Token）與步驟 2（`/bind_lobby` 6 位碼綁定） | ✅ | ✅ | ⏳ | `/whoami` 同步驗證通過 |
| **核心基礎** | Status Bar 單一項目顯示與控制選單操作 | ✅ | ✅ | ⏳ | Notify-Once 已收合至選單並保留高亮 |
| **大廳管理** | `/link_topic` 列表、分頁、建立 Topic（含自動帶入最後 1 輪）與已刪 Topic 自動清理 | ✅ | ✅ | ⏳ | 支援跨專案正確辨識工作區名稱 |
| **大廳管理** | `/new_topic` 建立新對話並開 Topic | ✅ | ✅ | ⏳ | 搭配 CDP 模式可直接接續對話 |
| **大廳管理** | `/alias` 專案別名設定與 `[別名] 標題` 同步更名 | ✅ | ✅ | ⏳ | 互動選擇與同步重新命名通過 |
| **大廳管理** | `/list`、`/status`、`/help` | ✅ | ✅ | ⏳ | |
| **對話互動** | 遠端文字對話（舊對話 & `/new_topic` 新對話） | ✅ | ✅ | ⏳ | CDP 模式冷啟動與新對話一次通過 |
| **對話互動** | 跨 Workspace 未開啟警告與一鍵開新視窗 | ✅ | ✅ | ⏳ | |
| **對話互動** | 遠端傳送圖片（入站）與回傳圖片（出站） | ✅ | ✅ | ⏳ | 入站圖片存於 `scratch/tg-media/` |
| **對話互動** | 長回覆自動轉 `.md` 附件與 Markdown HTML 排版 | ✅ | ✅ | ⏳ | 超過 3,800 字自動附檔 |
| **對話互動** | `/sync [輪數]`（含主機端 Prompt 同步）、`/stop`、`/idle`（含未讀提示）、`/unlink_topic` | ✅ | ✅ | ⏳ | v0.3.4 修正競態後全數通過 |
| **通知機制** | `/notify` 與 IDE 雙向同步 + `@username` 穿透靜音提醒 | ✅ | ✅ | ⏳ | |
| **更動審核** | 本輪檔案 `+ / -` 摘要卡片自動推送與 `/diff` 查詢 | ✅ | ✅ | ⏳ | 僅擷取本輪更動，無多餘 git `??` |
| **更動審核** | `📄 下載本輪 Diff 檔` 按鈕 | ✅ | ✅ | ⏳ | |
| **更動審核** | `Accept All` / `Reject All` 遠端觸發與鎖定保留 HTML | ✅ | ✅ | ⏳ | |
| **CDP 快速設定** | 建立「應用程式選單 / 開始選單」獨立捷徑並啟動 | ✅ | ✅ | ⏳ | 名稱 `Antigravity IDE (Agy-TGR)`，Linux Snap 與 Windows `.lnk` 啟動通過 |
| **CDP 快速設定** | 建立「桌面」獨立捷徑並正常顯示運行中圖示 | ✅ | ✅ | ⏳ | Linux 桌面與 Windows 桌面捷徑皆通過 |
| **CDP 快速設定** | 步驟 3 一鍵移除獨立捷徑 | ✅ | ✅ | ⏳ | |
| **CDP 快速設定** | 步驟 3 一鍵以 CDP 模式重啟 IDE（保留工作區） | ✅ | ✅ | ⏳ | Linux Snap 與 Windows 重啟皆正常 |
| **v0.4 互動審批** | 原生指令權限確認卡同步與遠端按鈕審批（含附理由拒絕與 Skip） | ✅ | ✅ | ⏳ | v0.4.1 CDP 原生元件橋接實測通過 |
| **v0.4 互動審批** | `ask_question` 單選／複選／自訂文字輸入卡片同步 | ✅ | ✅ | ⏳ | v0.4.1 實測通過 |
| **v0.4 互動審批** | 電腦端手動點擊後自動清除手機端待確認按鈕 | ✅ | ✅ | ⏳ | v0.4.1 實測通過 |
| **v0.4 互動審批** | `/delete_topic` 二次確認（永久刪除／封存／執行中保護／大廳留存紀錄） | ✅ | ✅ | ⏳ | v0.4.2 實測通過 |
| **v0.4 互動審批** | Markdown 表格自動轉換（窄表對齊 `<pre>`／寬表條列卡片） | ✅ | ✅ | ⏳ | v0.4.7 實測通過 |
| **v0.5 模型與指令** | `/model` 兩階段動態讀取與切換模型／思考程度 | ✅ | ✅ | ⏳ | v0.5.1 實測通過 |
| **v0.5 模型與指令** | `/agent_cmd` 動態讀取原生 `/` 指令並觸發原生指令標籤（Slash Pill） | ✅ | ✅ | ⏳ | v0.5.1 實測通過 |
| **v0.5 模型與指令** | `/remote_mode` 遠端／回電腦模式提示詞（含 `[用戶輸入]` 分隔與直接送出） | ✅ | ✅ | ⏳ | v0.5.1 實測通過 |
| **v0.5 模型與指令** | 多對話切換保護（主動操作自動切回、UI 排程佇列與背景輪詢防誤判） | ✅ | ✅ | ⏳ | v0.5.1 實測通過（Accept 橫條跟隨原生切換行為） |
| **v0.5 生命週期與清理** | 手動暫停／恢復遠端同步服務（免重載 IDE，多視窗狀態同步） | ✅ | ✅ | ⏳ | v0.5.1 實測通過 |
| **v0.5 生命週期與清理** | `SyncWatcher` 按需喚醒（全 IDLE 停表）與 `daemon.log` 5 MB 自動輪替 | ✅ | ✅ | ⏳ | v0.5.1 實測通過 |
| **v0.5 生命週期與清理** | 一鍵徹底重置並清理本機資料與重新安裝驗證 | ✅ | ✅ | ⏳ | Linux v0.5.1、Windows v0.7.1 實測通過 |
| **v0.5 精準專案對照** | `cdp-sidebar-projects.js` 直接讀取側欄原生專案名對應 `projectId` 與工作區路徑 | ✅ | ✅ | ⏳ | Linux v0.5.2 通過；v0.7.1 支援零閃爍讀取新版 CDP Redux `sidebarProjects` 完整 `projectId → 名稱 + 路徑`（Windows 實測通過） |
| **v0.5 跨輪還原** | `/undo` 選擇還原點、預覽受影響檔案、60 秒二次確認、清空 IDE 輸入框並回傳完整可複製原文 | ✅ | ✅ | ⏳ | v0.5.5 實測通過 |
| **v0.5 引導與提醒** | `setMyCommands` 群組 `chat` scope 同步、步驟 1/2 群組前置設定指引與 `/bind_lobby` 管理員權限檢查 | ✅ | ✅ | ⏳ | v0.5.5 實測通過 |
| **v0.5 引導與提醒** | `/link_topic`、`/sync`、`/new_topic` 提前提醒目標專案視窗未開啟（含 2 分鐘防重複冷卻） | ✅ | ✅ | ⏳ | v0.5.5 實測通過 |
| **v0.6 多語系 i18n** | 動態多語系（`auto` / `en` / `zh-TW` / `zh-CN`）、IDE 控制選單 ↔ Telegram `/lang` 雙向即時同步、`/remote_mode` 隨語系切換與 `package.nls*.json` | ✅ | ✅ | ⏳ | v0.6.0 中英雙向實測通過；v0.6.1 新增 `zh-CN` |

---

## 安全性與本機資料位置

- **Token 存放**：Telegram Bot Token 儲存於 VS Code `SecretStorage`（作業系統金鑰圈）；本機 Daemon 通訊金鑰寫入 `~/.antigravity-tg-remote/daemon.json`（權限 `0600`），每次啟動重新產生。
- **僅限本機介面**：Daemon HTTP/WS（`48921`）與可選 CDP（`9222`）皆僅綁定 `127.0.0.1`，不對區域網路或網際網路開放。
- **本機狀態目錄**（`~/.antigravity-tg-remote/`）：
  - `config.json`：非機密設定快取與大廳綁定資訊
  - `sync_map.json`：Topic 與對話 ID 對應表
  - `daemon.json`：執行中 Daemon 的 PID、Port 與臨時 Auth Token（退出時自動清除）
  - `daemon.log`：本機運作日誌（單檔上限 5 MB，超過自動輪替保留一份 `daemon.log.1`）

---

## 開發與打包

### 專案結構

```text
packages/
├── shared/      # 共用型別與 WS / HTTP 協定定義
├── daemon/      # 本機單例 Daemon（grammy Bot、Transcript 解析、Diff 擷取、WS Hub）
└── extension/   # Antigravity / VS Code 擴展（Status Bar、設定精靈、IDE Bridge、可選 CDP 模組）
scripts/
├── build.mjs        # esbuild 打包 extension.js、daemon.js 與 6 支選用 CDP 模組
├── build-vsix.py    # 封裝為單一 .vsix 安裝檔
└── package-vsix.mjs # 跨平台呼叫 Python 3 執行打包（相容 Windows / Linux / macOS）
```

### 常用指令

```bash
# TypeScript 全專案型別檢查
npm run typecheck

# 執行單元測試（Daemon 生命週期、Formatter、Transcript & 本輪 Diff 擷取）
npm test

# 編譯並打包 .vsix（輸出至 dist/）
npm run package:vsix
```

---

## 版本規劃（Roadmap）

- **v0.3.x（已完成・Linux 全數通過）**：CDP 遠端輸入模式（含多視窗 `parentId` + `conversationId` 鎖定）、跨平台非破壞性獨立捷徑（`Antigravity IDE (Agy-TGR)`）、一鍵 CDP 重啟、`/alias` 專案別名、`/link_topic` & `/new_topic` 指令對齊、回合制 `/sync` 與跨 Workspace 視窗提醒。
- **v0.4.x（已完成・Linux 全數通過）**：透過可抽離的 CDP 模組（`cdp-approval-ui.js`）實作遠端權限審批、互動提問同步、本機 Accept 後自動清按鈕、即時中間進度文字轉發、`/delete_topic` 與 Markdown 表格自動轉換。
- **v0.5.x（已完成・Linux 全數通過）**：新增 `cdp-model-selector.js`（`/model` 兩階段切換）、`cdp-slash-commands.js`（`/agent_cmd` 原生指令標籤）、`cdp-sidebar-projects.js`（側欄精準專案對照）、`cdp-conversation-undo.js`（`/undo` 跨輪還原＋預覽受影響檔案＋清空輸入框與回傳完整原文）、`/remote_mode`、多對話切換保護與 UI 排程佇列、手動暫停／恢復服務、反安裝前一鍵清理、按需啟動 `SyncWatcher`、`daemon.log` 5 MB 自動輪替、群組 `chat` scope 指令同步、步驟 1/2 群組設定指引與權限檢查，以及 `/link_topic`・`/sync`・`/new_topic` 提前提醒專案視窗未開啟。
- **v0.6.x（已完成・Linux / Windows 實測通過）**：建立零依賴、編譯期型別安全、可擴展的共享 i18n 系統（`packages/shared/src/i18n/`）與 VS Code `package.nls*.json`，支援 `auto` / `en` / `zh-TW` / `zh-CN` 在 IDE 與 Telegram `/lang` 之間免重載雙向即時同步（包含 Bot 指令選單、`/remote_mode` 預設提示詞與所有 CDP 錯誤訊息）。
- **v0.7.0 – v0.7.1（已完成・Windows 全數通過）**：補齊跨平台協作護欄（`.gitattributes` / `.editorconfig` 強制 LF）、統一 Windows 反斜線與磁碟代號大小寫路徑比對、修正跨磁碟槽（如 `D:\`）Transcript 工作區推斷與 `file:///C:/...` 圖片路徑擷取、新增 `package-vsix.mjs` 跨平台打包入口、為背景 Daemon 與 PowerShell `.lnk` 捷徑腳本加上 `windowsHide: true` 與檔案鎖定重試機制；**v0.7.1** 進一步升級 `cdp-sidebar-projects.js`，零閃爍直接讀取新版 Antigravity 聊天 `iframe` 內的 Redux `sidebarProjects` / `richProjectsProvider` 權威 `projectId → 名稱 + 完整磁碟路徑` 對照（即使側欄收合或關閉副標題／分組亦能精準取得），同時向下相容舊版側欄 DOM 文字與 Transcript 多數決降級策略，Windows 全套 37 項實測通過。
- **跨平台完整實測**：於 macOS 完成捷徑建立、一鍵 CDP 重啟與完整遠端流程驗證。
- **未來改進方向**：
  - **在未聊過天的工作區或新建空白專案資料夾中直接開啟新對話**（整合 `storage.json` 與新視窗建立初始對話）。
  - **Daemon 自動熱替換與 Port 變更自動重啟**：同版號重裝 `.vsix` 時透過 `buildHash` 自動替換舊 Daemon、修改 `agyTgRemote.daemonPort` 時自動重啟 Daemon 切換埠號（目前需手動點「重啟本機單例 Daemon」）。
  - **擴充更多語系**：於 `packages/shared/src/i18n/locales/` 新增語系檔（如 `ja`、`ko` 等）並於 `SUPPORTED_LOCALES` 註冊即可自動啟用。
