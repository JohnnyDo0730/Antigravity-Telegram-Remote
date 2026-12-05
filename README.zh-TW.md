# Antigravity-Telegram-Remote (`Agy-TGR`)

[![Open VSX Version](https://img.shields.io/open-vsx/v/JohnnyDo0730/antigravity-telegram-remote?label=Open%20VSX)](https://open-vsx.org/extension/JohnnyDo0730/antigravity-telegram-remote)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Linux%20%7C%20Windows%20%7C%20macOS-informational)](https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote)

🌐 [English](README.md) | **繁體中文** | [简体中文](README.zh-CN.md)

透過 **Telegram Supergroup（Forum Topics）** 遠端操作與監控本機 **Antigravity IDE** 對話的擴展套件（簡稱 **`Agy-TGR`**）。  
安裝後由擴展自動維護本機單例 Daemon（無需外部伺服器），支援多開視窗共享連線、雙向圖文對話、原生權限審批與提問卡片、本輪程式碼 Diff 審核、動態多語系，以及選用的無干擾 CDP 遠端輸入模式。

> 💡 **免手動改設定檔**：安裝擴展後，直接點擊 IDE 右下角狀態列的 **`Agy-TGR`**，跟著內建 **3 步驟精靈**即可完成設定（亦支援於選單最上方隨時切換 `English` / `繁體中文` / `简体中文`）。

---

## 📸 功能畫面預覽

| 對話隔離與狀態 | 回覆與本輪 Diff 審核 | Agent 互動提問卡 | `/model` 模型切換 |
| :---: | :---: | :---: | :---: |
| <img src="example/zh-TW/1_lobby.png" width="190" alt="Forum Topics" /> | <img src="example/zh-TW/2_response_accept.png" width="190" alt="Turn Diff Review" /> | <img src="example/zh-TW/3_request.png" width="190" alt="Agent Question" /> | <img src="example/zh-TW/4_model.png" width="190" alt="Model Switcher" /> |

---

## ✨ 核心特色

- **一次綁定、長效免重連（告別每次掃 QR Code）**：不同於透過網頁中繼或每次開機都要重新掃 QR Code 配對的工具，完成初次綁定後，憑證安全存放於系統金鑰圈；之後每次重開 IDE、重啟電腦或多開視窗皆自動無感接上，零重複配對成本。
- **一對話一 Topic（Forum Topics 隔離）**：在 `#Control Lobby` 控制大廳集中連結或建立對話，每個 Antigravity 對話獨立對應一個 Topic，標題自動以 `💬`（ACTIVE）／`💤`（IDLE）呈現同步狀態。
- **原生權限審批與互動提問同步**：遠端即時接收指令授權確認卡（Yes / Always Allow / No）與 Agent 選擇題（單選、複選、附說明輸入、Skip）；電腦端點擊後手機按鈕自動同步清除。
- **精準本輪 Diff 審核與跨輪 `/undo`**：每輪修改檔案自動推送精簡 `+ / -` 摘要卡，附「下載完整 `.diff` 檔」與一鍵 `Accept All` / `Reject All`；並支援 `/undo` 預覽受影響檔案後安全退回並回傳完整原文。
- **完整遠端操控體驗**：支援 `/model` 兩階段切換模型與思考強度、`/agent_cmd` 觸發原生 `/` 斜線指令、`/remote_mode` 遠端情境提示詞、圖片雙向收發與長文自動轉 `.md` 附件。
- **靜音穿透通知（Notify-Once）**：平時群組可設為靜音不打擾；開啟 `/notify` 或 IDE 狀態列 Notify-Once 時，下次重要互動或回覆將自動 `@username` 穿透靜音提醒，本輪完成後自動復歸。
- **雙向即時動態多語系（i18n）**：內建 `English`、`繁體中文`、`简体中文`，預設 `auto` 自動跟隨 IDE 語言，亦可於 IDE 控制選單或 Telegram `/lang` 免重載雙向即時切換。
- **零外部伺服器、隨開隨用**：本機單例 Daemon 僅監聽 `127.0.0.1`，全 IDLE 自動休眠零輪詢喚醒，所有 IDE 視窗關閉後 12 秒自動優雅退出。

---

## 🚀 快速開始（3 步驟完成設定）

### 事前準備（Telegram 端）
1. 向 `@BotFather` 建立新 Bot 並取得 **Bot Token**。
2. 建立私人 Telegram 群組 → 開啟 **Topics（話題／討論區）**（建議順便將群組靜音，需要提醒時再用 `/notify`）。
3. 將 Bot 加入群組並設為 **管理員（Administrator）**，至少勾選 **Manage Topics（管理話題）** 權限（管理員權限會自動允許 Bot 讀取話題內一般訊息，無需額外到 `@BotFather` 調整 Privacy Mode）。
4. 選擇要當作 `#Control Lobby`（控制大廳）的話題（如 General 或專用話題）。

### IDE 端 3 步驟精靈
安裝擴展並重載視窗後，點擊右下角狀態列 **`Agy-TGR`** 開啟控制選單（如需切換語言，可先點選 Step 1 上方的 **`🌐 Language / 語言設定`**）：

1. **Step 1：設定 Bot Token** — 貼上 Token 驗證後 Bot 立即上線（此時僅開放 `/whoami` 與 `/bind_lobby`）。
2. **Step 2：綁定控制大廳與帳號** — 在 Telegram 大廳發送 `/bind_lobby` 取得 6 位驗證碼，回 IDE 貼上即自動完成群組、大廳 Topic 與個人白名單綁定。
3. **Step 3：遠端輸入模式（CDP 設定，強烈推薦）** — 可一鍵建立獨立捷徑 **`Antigravity IDE (Agy-TGR)`**（不動原版捷徑）並立即以 CDP 模式重啟 IDE；亦支援不啟用 CDP 的內建剪貼簿降級模式。

> **系統相容性提示**：核心功能與完整流程皆已在 **Linux (Ubuntu)** 與 **Windows** 實測通過 ✅；**macOS** 支援已實作並待實機驗證，歡迎透過 [GitHub Issues](https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote/issues) 回報測試結果。

---

## 💬 常用指令速查

| 指令 | 使用位置 | 用途 |
| :--- | :--- | :--- |
| `/bind_lobby` | 欲綁定的大廳 Topic | 產生一次性 6 位驗證碼，完成控制大廳與白名單綁定 |
| `/link_topic` | 控制大廳 | 列出本機既有對話並點擊編號建立對應 Topic |
| `/new_topic` | 控制大廳 | 選擇專案直接從手機開啟全新 Antigravity 對話 |
| `/sync` | 對話 Topic | 同步最新進度並喚醒為 `💬 ACTIVE` |
| `/notify` | 對話 Topic | 切換單次強制 `@username` 穿透靜音提醒（與 IDE 狀態列同步） |
| `/diff` | 對話 Topic | 檢視本輪檔案 `+ / -` 變更，下載 `.diff` 或一鍵 Accept / Reject |
| `/lang` | 大廳 / 對話 Topic | 免重載雙向切換顯示語言（`auto` / `en` / `zh-TW` / `zh-CN`） |

<details>
<summary><b>📖 點此展開完整 Telegram 指令一覽表（大廳、對話與通用設定）</b></summary>

> 所有指令均受授權白名單（綁定的 `User ID`）與作用域隔離保護；大廳指令僅能在控制大廳執行，對話指令僅能在已綁定的對話 Topic 執行。

#### 1. 初始化與通用設定
| 指令 | 可用位置 | 功能說明 |
| :--- | :--- | :--- |
| `/whoami` | 任意已加入群組 / Topic | 查詢目前群組 `Chat ID`、`Topic ID`、個人 `User ID` 與 `@username` |
| `/bind_lobby` | 欲設為控制大廳的 Topic | 產生 6 位驗證碼（5 分鐘有效），並自動檢查 Bot 管理員與 Manage Topics 權限 |
| `/lang` | 大廳 / 對話 Topic | 互動切換顯示語言，立即同步至 Telegram、指令選單與所有已連線 IDE 視窗 |
| `/help` | 大廳 / 對話 Topic | 顯示完整指令一覽說明 |

#### 2. 控制大廳（`#Control Lobby`）專屬指令
| 指令 | 功能說明 |
| :--- | :--- |
| `/link_topic` | 列出最近 100 筆本機對話（依最近互動排序、支援分頁），點擊編號建立 Topic（預設 `💤 IDLE` 並自動帶入最新 1 輪快照），自動清理已手動刪除的 Topic |
| `/new_topic` | 互動選擇專案並輸入第一則提示詞，立即於 IDE 建立新對話並開好對應 Topic |
| `/alias` | 互動為專案設定簡短別名（輸入 `-` 或 `reset` 還原原名），同步更新所有已綁定 Topic 標題 |
| `/list` | 檢視所有已綁定對話、所屬專案與 ACTIVE / IDLE 剩餘時間 |
| `/status` | 查看本機 Daemon PID、運行時間、Bot 狀態、Notify-Once 與已連線 IDE 視窗清單 |

#### 3. 對話 Topic 專屬指令與互動
| 指令 / 操作 | 功能說明 |
| :--- | :--- |
| **直接傳送文字** | 轉發至該對話並進入 `💬 ACTIVE`；從 IDLE 喚醒時若電腦端有新對話會提示未讀輪數；若目標專案視窗未開啟，提供一鍵開啟新視窗按鈕 |
| **直接傳送圖片** | 自動下載至對話專屬 `scratch/tg-media/`（不污染專案 Git），並以標準分隔格式指示 Agent 檢視分析 |
| `/sync` | 同步最新對話並進入 `💬 ACTIVE`（自動同步電腦端輸入且不重複回顯手機端訊息） |
| `/model` | 兩階段互動切換模型與思考強度（需啟用 CDP） |
| `/agent_cmd` | 動態讀取 Antigravity 原生 `/` 指令並觸發原生指令標籤（Slash Pill；需啟用 CDP） |
| `/remote_mode` | 插入「遠端手機操作模式」或「已回到電腦前」情境提示詞（隨語系自動切換，亦可自訂） |
| `/notify` | 切換單次強制提醒（與 IDE 狀態列雙向即時同步） |
| `/diff` | 檢視最近一輪檔案 `+ / -` 更動卡片，支援下載 `.diff` 與 `Accept All` / `Reject All` |
| `/undo` | 選擇最近 6 輪內的對話 Checkpoint，先預覽受影響檔案並經 60 秒二次確認後還原，自動清空 IDE 輸入框並回傳完整可複製原文（需啟用 CDP） |
| `/stop` | 中斷該對話執行中的 Agent |
| `/idle` | 手動切回 `💤 IDLE` 靜默模式 |
| `/unlink_topic` | 解綁並刪除本 Topic（保留本機對話紀錄） |
| `/delete_topic` | 經 60 秒二次確認後永久刪除或封存本機對話與此 Topic（Agent 執行中自動保護） |

</details>

---

## ⚙️ 核心機制與進階設定

<details>
<summary><b>🔧 點此展開核心運作原理、IDE 指令面板與 settings.json 參數</b></summary>

#### 核心模組說明
- **CDP 模式（推薦）vs 剪貼簿備援模式**：
  - **CDP 模式**：透過本機 `127.0.0.1:9222` 動態載入 6 支彼此獨立可抽離的選用模組（`cdp-prompt-input.js`、`cdp-approval-ui.js`、`cdp-model-selector.js`、`cdp-slash-commands.js`、`cdp-sidebar-projects.js`、`cdp-conversation-undo.js`），支援冷啟動自動輸入、不碰剪貼簿、原生權限審批、模型切換、原生 `/` 指令、零閃爍側欄專案對應與跨輪 `/undo`；移除任一模組皆不報錯並自動降級。
  - **剪貼簿模式**：免任何啟動參數（將 `agyTgRemote.cdpPort` 設為 `0`），但受限於 Chromium 安全機制，IDE 重啟後需先手動點過對話輸入框一次。
- **非破壞性獨立捷徑與一鍵重啟**：Step 3 建立獨立的 **`Antigravity IDE (Agy-TGR)`** 捷徑，不改動原始捷徑且可一鍵移除；一鍵重啟由 Daemon 在 IDE 正常退出後自動帶入 `--remote-debugging-port` 重開原工作區。
- **Markdown 渲染、表格轉換與長文附件**：自動轉換程式碼區塊與 Markdown 表格（窄表對齊 `<pre>`／寬表結構化卡片）；單則回覆超過 3,800 字自動附送完整 `.md` 檔，並自動回傳回覆中產生的本機圖片。

#### IDE 指令面板（Command Palette）
| 指令名稱 | 說明 |
| :--- | :--- |
| `Agy-TGR: Open Control Menu` | 開啟主控制選單（同點擊右下角 `Agy-TGR`） |
| `Agy-TGR: Toggle Notify-Once` | 切換單次 `@username` 穿透靜音通知 |
| `Agy-TGR: Select Display Language (IDE & Telegram)` | 快速切換 IDE 與 Telegram 顯示語言（免重載生效） |
| `Agy-TGR: Configure Telegram Settings` | 依設定進度自動導向 Step 1 / 2 / 3 精靈 |
| `Agy-TGR: Configure CDP Mode & Shortcut (Step 3)` | 開啟 CDP 遠端輸入模式與獨立捷徑設定 |
| `Agy-TGR: Test Telegram Bot Connection` | 測試 Bot Token 與 Supergroup Forum 連線狀態 |
| `Agy-TGR: Pause / Resume Remote Service` | 免重載 IDE 手動暫停／恢復 Bot 與背景同步 |
| `Agy-TGR: Open Daemon Log` | 開啟 `~/.antigravity-tg-remote/daemon.log` 檢視日誌 |
| `Agy-TGR: Restart Local Daemon` | 重啟本機單例 Daemon |
| `Agy-TGR: Reset & Clean Up All Local Data` | 反安裝前一鍵清理（停止 Daemon、移除捷徑、清除設定與資料目錄） |

#### 擴展設定（`settings.json`）
| 設定鍵 | 預設值 | 說明 |
| :--- | :---: | :--- |
| `agyTgRemote.language` | `"auto"` | 顯示語言（`auto` 跟隨 IDE / `en` / `zh-TW` / `zh-CN`），與 Telegram `/lang` 雙向即時同步 |
| `agyTgRemote.telegramChatId` | `""` | Supergroup Chat ID（通常為 `-100` 開頭，Step 2 自動填入） |
| `agyTgRemote.telegramUsername` | `""` | Notify-Once 觸發時要 `@tag` 的使用者名稱（不含 `@`） |
| `agyTgRemote.telegramUserId` | `""` | 授權白名單使用的數字 User ID |
| `agyTgRemote.activeTimeoutMinutes` | `30` | Topic 無互動後自動切回 `💤 IDLE` 的分鐘數（`1–1440`） |
| `agyTgRemote.pullPageSize` | `8` | `/link_topic` 每頁顯示筆數（`4–20`） |
| `agyTgRemote.daemonPort` | `48921` | 本機單例 Daemon 監聽埠（僅綁定 `127.0.0.1`） |
| `agyTgRemote.cdpPort` | `9222` | CDP 連線埠；設為 `0` 可停用 CDP 並改用剪貼簿模式 |
| `agyTgRemote.remoteModePrompt` | `""` | `/remote_mode` 自訂遠端提示詞（留空則依目前語系使用內建範本） |

</details>

<details>
<summary><b>🧪 點此展開跨平台測試通過紀錄（OS Test Matrix）</b></summary>

> 圖例：✅ 已驗證通過 ｜ ⏳ 待實機測試

| 類別 | 測試項目 | Linux (Ubuntu) | Windows | macOS |
| :--- | :--- | :---: | :---: | :---: |
| **核心基礎** | VSIX 安裝、單例 Daemon 自動啟動、多視窗共享與 12 秒優雅退出 | ✅ | ✅ | ⏳ |
| **核心基礎** | Step 1（Bot Token）、Step 2（`/bind_lobby` 6 位碼＋權限檢查）與控制選單 | ✅ | ✅ | ⏳ |
| **大廳管理** | `/link_topic`（分頁、快照、自動清理已刪 Topic）、`/new_topic`、`/alias`、`/list`、`/status` | ✅ | ✅ | ⏳ |
| **對話互動** | 遠端文字、圖片雙向收發、長文 `.md` 附件、Markdown 表格轉換與跨 Workspace 提醒 | ✅ | ✅ | ⏳ |
| **對話控制** | `/sync`、`/stop`、`/idle`、`/notify` 雙向同步、`/unlink_topic`、`/delete_topic` | ✅ | ✅ | ⏳ |
| **更動審核** | 本輪檔案 `+ / -` 摘要卡、下載 `.diff`、`Accept All` / `Reject All` 與本機同步 | ✅ | ✅ | ⏳ |
| **CDP 與捷徑** | 獨立捷徑建立／啟動／移除與一鍵以 CDP 模式重啟 IDE（保留工作區） | ✅ | ✅ | ⏳ |
| **原生互動** | 原生權限確認卡與 `ask_question`（單選／複選／附說明／Skip）遠端同步 | ✅ | ✅ | ⏳ |
| **模型與指令** | `/model` 兩階段切換、`/agent_cmd` 原生指令標籤、`/remote_mode` 提示詞 | ✅ | ✅ | ⏳ |
| **跨輪還原** | `/undo` 預覽受影響檔案、60 秒二次確認、清空輸入框並回傳完整可複製原文 | ✅ | ✅ | ⏳ |
| **專案對照** | `cdp-sidebar-projects.js` 零閃爍讀取專案對應（Redux `sidebarProjects`＋DOM 降級） | ✅ | ✅ | ⏳ |
| **生命週期** | 暫停／恢復服務、按需喚醒 `SyncWatcher`、`daemon.log` 5 MB 輪替與反安裝前徹底清理 | ✅ | ✅ | ⏳ |
| **動態多語系** | `auto` / `en` / `zh-TW` / `zh-CN` 雙向即時同步與 `package.nls*.json` | ✅ | ✅ | ⏳ |

</details>

---

## 🔒 安全性與本機資料位置

- **僅限本機介面**：Daemon（`48921`）與可選 CDP（`9222`）皆僅綁定 `127.0.0.1`，不對區域網路或外網開放，不經過任何第三方中繼伺服器。
- **憑證與授權隔離**：Telegram Bot Token 存放於作業系統金鑰圈（VS Code `SecretStorage`）；Daemon 通訊金鑰於每次啟動動態產生並以 `0600` 權限儲存；Telegram 端嚴格驗證群組 `Chat ID` 與綁定的個人 `User ID` 白名單。
- **不攔截帳號憑證**：不讀取或轉發任何 Google OAuth 憑證，僅作為單一使用者本機 IDE 的遠端操作橋接。
- **本機狀態目錄（`~/.antigravity-tg-remote/`）**：存放 `config.json`、`sync_map.json`、`daemon.json`（退出自動清除）與 `daemon.log`（5 MB 自動輪替）。反安裝前可於控制選單點擊「**重置並清理所有本機資料**」一鍵清除所有設定、捷徑與目錄。

---

## 🛠️ 開發、打包與 Roadmap

<details>
<summary><b>📦 點此展開專案結構、建置指令與版本藍圖（Roadmap）</b></summary>

#### 專案結構
```text
packages/
├── shared/      # 共用型別、WS/HTTP 協定與多語系字典（en / zh-TW / zh-CN）
├── daemon/      # 本機單例 Daemon（grammy Bot、Transcript 解析、Diff 擷取、WS Hub）
└── extension/   # Antigravity / VS Code 擴展（Status Bar、設定精靈、IDE Bridge、6 支可選 CDP 模組）
scripts/
├── build.mjs        # esbuild 打包 extension.js、daemon.js 與可選 CDP 模組
├── build-vsix.py    # 封裝單一 .vsix（含 package.nls*.json、icon、README 與 LICENSE）
└── package-vsix.mjs # 跨平台呼叫 Python 3 執行打包（Linux / Windows / macOS）
```

#### 常用開發指令
```bash
npm run typecheck     # 全專案 TypeScript 型別檢查
npm test              # 執行單元測試（Daemon 生命週期、Formatter、Transcript、i18n 等）
npm run package:vsix  # 編譯並輸出 dist/antigravity-telegram-remote-<version>.vsix
```

#### 版本藍圖（Roadmap）
- **v0.3 – v0.5（已完成）**：CDP 遠端輸入、跨平台獨立捷徑、原生權限審批與提問同步、本輪 Diff 審核、`/model`、`/agent_cmd`、`/remote_mode`、`/undo`、`/delete_topic`、按需輪詢與一鍵清理。
- **v0.6（已完成）**：共享型別安全動態多語系（`auto` / `en` / `zh-TW` / `zh-CN`）與 IDE ↔ Telegram 雙向免重載即時同步。
- **v0.7（已完成）**：Windows 完整適配與全套實測通過、跨平台打包腳本，以及新版 Antigravity Redux `sidebarProjects` 零閃爍專案對照。
- **後續規劃**：
  - macOS 實機完整驗證。
  - 支援在尚未建立過對話的新專案資料夾中直接從遠端開啟初始對話。
  - 同版號重裝 `.vsix` 自動熱替換 Daemon 與 Port 變更自動重啟。
  - 依需求持續擴充更多語系（如 `ja`、`ko` 等）。

</details>

---

## 📄 License

本專案採用 [MIT License](LICENSE) 授權。  
原始碼與問題回報請見 [GitHub Repository](https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote)。
