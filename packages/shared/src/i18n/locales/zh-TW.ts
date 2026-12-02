import type { I18nDictionary } from '../types.js';

export const zhTW: I18nDictionary = {
  // Common
  'common.unknown': '未知',
  'common.unknownError': '未知錯誤',
  'common.cancel': '❌ 取消',
  'common.cancelled': '已取消',
  'common.gotIt': '知道了',
  'common.done': '完成',
  'common.general': 'General',
  'common.notSet': '（未設定）',
  'common.prevPage': '⬅️ 上一頁',
  'common.nextPage': '更多 ➡️ ({next}/{total})',
  'common.opFailed': '操作失敗：{err}',

  // Locale labels
  'locale.auto': '自動（跟隨 IDE 語言）',
  'locale.current': '目前語言：{label}',

  // Extension: Status Bar
  'ext.sb.paused': '$(debug-pause) Agy-TGR (已暫停)',
  'ext.sb.pendingBind': '$(key) Agy-TGR (請輸入驗證碼)',
  'ext.sb.awaitLobby': '$(key) Agy-TGR (請綁定大廳)',
  'ext.sb.notConfigured': '$(gear) Agy-TGR (待設定)',
  'ext.sb.cleaned': '$(circle-slash) Agy-TGR (已清理)',
  'ext.sb.tooltip.cleaned':
    '已完成本機資料與捷徑清理。您現在可以安心解除安裝擴展；若要重新啟用，點擊此處重啟 Daemon 或重新載入視窗即可。',
  'ext.sb.tooltip.disconnectedReason': '尚未連線到本機 Daemon（{reason}）。點擊開啟選單或重啟 Daemon。',
  'ext.sb.tooltip.connecting': '正在啟動或連線到本機 Daemon...',
  'ext.sb.tooltip.header': 'Antigravity-Telegram-Remote (Agy-TGR) v{version}',
  'ext.sb.tooltip.daemonLine': 'Daemon PID: {pid} (127.0.0.1:{port}) · 已連線視窗: {windows}',
  'ext.sb.tooltip.notifyLine': '單次強制提醒: {state}',
  'ext.sb.tooltip.notifyOn': '🔔 已開啟（下一輪回覆將 @提醒你）',
  'ext.sb.tooltip.notifyOff': '🔕 關閉',
  'ext.sb.tooltip.topicsLine': 'Topics: {active} ACTIVE / {total} 總計',
  'ext.sb.tooltip.botPaused': '遠端服務: ⏸️ 已手動暫停（Bot 輪詢與監聽皆停止；點擊選單可恢復）',
  'ext.sb.tooltip.botPolling': 'Telegram Bot: 🟢 輪詢中 (@{username}) · 大廳 Topic: {lobby}',
  'ext.sb.tooltip.botStep2': 'Telegram Bot: 🟡 已上線 (@{username})，支援 /whoami 與 /bind_lobby（請完成 Step 2）',
  'ext.sb.tooltip.botTokenErr': 'Telegram Bot: 🟡 已設定 Token（連線中或失敗，請查看 Daemon 日誌）',
  'ext.sb.tooltip.botUnset': 'Telegram Bot: ⚪ 尚未設定（點擊開啟 Step 1 設定 Bot Token）',
  'ext.sb.tooltip.cdpDisabled': '遠端輸入模式: 📋 剪貼簿模式（CDP 已關閉）',
  'ext.sb.tooltip.cdpReady': '遠端輸入模式: ⚡ CDP 就緒 (127.0.0.1:{port})',
  'ext.sb.tooltip.cdpNotStarted': '遠端輸入模式: ⚪ CDP 未啟動 (127.0.0.1:{port}) — 點擊選單可快速設定',
  'ext.sb.tooltip.footer': '點擊開啟控制選單（單次提醒、暫停／恢復、設定精靈）',

  // Extension: Commands & Notifications
  'ext.cmd.daemonNotConnected': '尚未連線至本機 Daemon，請稍候再試。',
  'ext.cmd.servicePaused': '⏸️ 已暫停 Agy-TGR 遠端同步服務（Telegram Bot 與背景監聽皆已停止）。',
  'ext.cmd.serviceResumed': '▶️ 已恢復 Agy-TGR 遠端同步服務。',
  'ext.cmd.restartingDaemon': '正在重啟 Agy-TGR Daemon...',
  'ext.cmd.daemonRestarted': 'Agy-TGR Daemon 已重啟完成。',
  'ext.cmd.noDaemonLog': '尚未產生 Daemon 日誌檔案。',
  'ext.client.daemonNotStartedTest': 'Daemon 尚未啟動，無法測試連線。',
  'ext.client.daemonNotStartedBind': 'Daemon 尚未啟動，無法完成綁定。',
  'ext.client.daemonNotStartedRelaunch': 'Daemon 尚未啟動，無法排程重啟。',

  // Extension: Control Menu
  'ext.menu.title': 'Antigravity-Telegram-Remote (Agy-TGR) 控制選單',
  'ext.menu.placeholderRunning': 'Daemon 運行中 (127.0.0.1:{port} · {windows} 個視窗)',
  'ext.menu.placeholderPaused': 'Daemon 運行中（遠端同步已暫停 · {windows} 個視窗）',
  'ext.menu.placeholderOffline': 'Daemon 未連線',
  'ext.menu.notifyLabel': '切換「單次強制提醒」(下一輪回覆 @提醒)',
  'ext.menu.notifyOnDesc': '🔔 目前開啟（點擊關閉）',
  'ext.menu.notifyOffDesc': '🔕 目前關閉（點擊開啟）',
  'ext.menu.resumeLabel': '$(play) 恢復遠端同步服務',
  'ext.menu.resumeDesc': '⏸️ 目前已暫停（點擊恢復 Telegram Bot 輪詢與背景監聽）',
  'ext.menu.pauseLabel': '$(debug-pause) 暫停遠端同步服務',
  'ext.menu.pauseDesc': '🟢 運行中（點擊可暫停 Bot 與監聽，無需重開 IDE）',
  'ext.menu.step1Label': '$(rocket) Step 1: 設定 Bot Token',
  'ext.menu.step1SetDesc': '✅ 已設定{user}',
  'ext.menu.step1UnsetDesc': '尚未設定（設完即可用 /whoami 與 /bind_lobby）',
  'ext.menu.step2Label': '$(key) Step 2: 綁定控制大廳與帳號',
  'ext.menu.step2PendingDesc': '🟢 偵測到待驗證的 /bind_lobby 驗證碼！點擊完成綁定',
  'ext.menu.step2BoundDesc': '✅ 已綁定（大廳 Topic: {lobby}）',
  'ext.menu.step2UnboundDesc': '先在 Telegram 大廳發送 /bind_lobby，再點此輸入驗證碼',
  'ext.menu.step3Label': '$(zap) Step 3: 遠端輸入模式（CDP 與捷徑設定）',
  'ext.menu.cdpDisabledDesc': '📋 已關閉（僅使用剪貼簿模式）',
  'ext.menu.cdpReadyDesc': '🟢 就緒 (127.0.0.1:{port})',
  'ext.menu.cdpOffDesc': '⚪ 未啟動（點此建立捷徑或一鍵重啟）',
  'ext.menu.testLabel': '$(plug) 測試 Telegram Bot 連線',
  'ext.menu.testUnsetDesc': '檢查 Bot Token 與 Supergroup Forum 狀態',
  'ext.menu.langLabel': '$(globe) Language / 語言設定',
  'ext.menu.langDesc': '目前：{current}',
  'ext.menu.settingsLabel': '$(sliders) 開啟 VS Code 擴展設定',
  'ext.menu.settingsDesc': 'Active 超時時間、每頁數量、連接埠、自訂遠端提示詞等',
  'ext.menu.logLabel': '$(output) 開啟本機 Daemon 日誌',
  'ext.menu.logOnlineDesc': 'PID {pid} · {windows} 個視窗連線中',
  'ext.menu.logOfflineDesc': '未連線',
  'ext.menu.restartLabel': '$(refresh) 重啟本機單例 Daemon',
  'ext.menu.restartDesc': '修改通訊埠或連線異常時使用',
  'ext.menu.resetLabel': '$(trash) 重置並清理所有本機資料（解除安裝前專用）',
  'ext.menu.resetDesc': '停止 Daemon、刪除 CDP 捷徑、清除設定與 ~/.antigravity-tg-remote/',

  // Extension: Language Picker
  'ext.lang.title': '選擇顯示語言（同步套用於 IDE 與 Telegram）',
  'ext.lang.placeholder': '目前：{current} — 切換後立即生效，無需重載 IDE',
  'ext.lang.autoDesc': '跟隨 VS Code 介面語言（目前解析為 {resolved}）',
  'ext.lang.switched': '🌐 顯示語言已切換為：{label}（IDE 與 Telegram 已同步更新）。',

  // Extension: Setup Guide & Step 1 / 2 / 3
  'ext.guide.title': 'Telegram 群組與 Bot 前置設定指南（4 步驟）',
  'ext.guide.botFallback': '你的 Bot',
  'ext.guide.detail':
    '1. 前往 @BotFather 關閉群組隱私模式：\n' +
    '   傳送 /setprivacy → 選擇 {botRef} → 選 Disable（否則 Bot 在 Topic 裡讀不到一般對話訊息）。\n\n' +
    '2. 建立一個私人 Telegram 群組並開啟「話題 (Topics)」：\n' +
    '   群組設定 → 開啟「話題 / Topics」（建議順便將群組靜音，需要提醒時再用 /notify）。\n\n' +
    '3. 將 {botRef} 加入群組並設為管理員：\n' +
    '   至少勾選「管理話題 (Manage Topics)」權限，Bot 才能自動建立、改名與刪除對話 Topic。\n\n' +
    '4. 進入想當作 #Control Lobby（控制大廳）的話題（例如 General 或專用話題）：\n' +
    '   輸入 /bind_lobby 取得 6 位數驗證碼，再回到 IDE 點選 Step 2 輸入即完成綁定！',

  'ext.step1.title': 'Step 1/3: 設定 Telegram Bot Token',
  'ext.step1.promptExisting': '請輸入新的 Bot Token（留空按 Enter 可維持現有設定）',
  'ext.step1.promptNew': '請輸入從 @BotFather 取得的 Bot Token（記得關閉 /setprivacy 並開啟群組 Topics）',
  'ext.step1.emptyWarn': '未輸入 Bot Token。',
  'ext.step1.progress': '正在驗證 Bot Token 並啟動 Bot...',
  'ext.step1.success':
    '✅ Bot @{username} 已上線！請先確認群組已開啟「話題 (Topics)」、已將 Bot 加群並設為管理員（管理話題權限），且在 @BotFather 已關閉 /setprivacy，接著在大廳發送 /bind_lobby 並點選 Step 2。',
  'ext.step1.btnGuide': '查看群組設定指南',
  'ext.step1.fail': '❌ Bot Token 驗證失敗：{err}',

  'ext.step2.needStep1': '請先完成「Step 1: 設定 Bot Token」。',
  'ext.step2.btnGoStep1': '前往 Step 1',
  'ext.step2.title': 'Step 2/3: 綁定控制大廳與帳號',
  'ext.step2.placeholder': '選擇綁定方式',
  'ext.step2.optCodeLabel': '$(key) 輸入 /bind_lobby 的 6 位數驗證碼（推薦）',
  'ext.step2.optCodePending': '🟢 已偵測到待驗證碼',
  'ext.step2.optCodeHint': '先在 Telegram 大廳發送 /bind_lobby',
  'ext.step2.optGuideLabel': '$(book) 查看 Telegram 群組與 Bot 前置設定指南',
  'ext.step2.optGuideDesc': '開啟 Topics、將 Bot 設為管理員（管理話題）、關閉 /setprivacy',
  'ext.step2.optManualLabel': '$(edit) 手動輸入 Chat ID / Username / User ID',
  'ext.step2.optManualDesc': '可透過在 Telegram 發送 /whoami 取得',
  'ext.step2.codeTitle': '輸入 /bind_lobby 驗證碼',
  'ext.step2.codePrompt': '請輸入在 Telegram #Control Lobby 發送 /bind_lobby 後收到的 6 位數驗證碼',
  'ext.step2.codePlaceholder': '例如 482910',
  'ext.step2.verifying': '正在驗證並完成大廳綁定...',
  'ext.step2.bindFail': '❌ 綁定失敗：{err}',
  'ext.step2.bindOkAskStep3':
    '✅ 綁定成功！群組「{group}」大廳 Topic {lobby} 已啟用。要繼續設定「Step 3: CDP 遠端輸入模式」嗎？',
  'ext.step2.btnGoStep3Rec': '前往 Step 3（推薦）',
  'ext.step2.btnLater': '稍後再說',
  'ext.step2.bindOkCdpReady': '✅ 綁定成功！群組「{group}」大廳 Topic {lobby} 已啟用（CDP 已就緒）。',
  'ext.step2.manual1Title': 'Step 2 (1/3): Supergroup Chat ID',
  'ext.step2.manual1Prompt': '請貼上 /whoami 回傳的 Chat ID（通常為 -100 開頭）',
  'ext.step2.manual2Title': 'Step 2 (2/3): 你的 Telegram Username',
  'ext.step2.manual2Prompt': '單次強制提醒觸發時要 @ 提醒的 Username（免填 @）',
  'ext.step2.manual3Title': 'Step 2 (3/3): 你的數字 User ID（授權白名單）',
  'ext.step2.manual3Prompt': '請貼上 /whoami 回傳的 User ID',
  'ext.step2.manualSaved': '✅ 已儲存設定！要繼續設定「Step 3: 遠端輸入模式 (CDP)」嗎？',
  'ext.step2.btnGoStep3': '前往 Step 3',

  'ext.step3.relaunchConfirm':
    '{reason}\n要現在以 CDP 模式重新啟動 Antigravity IDE 嗎？（會安全關閉並重新開啟目前工作區，未存檔檔案會提示儲存）',
  'ext.step3.btnRelaunchNow': '🔄 立即以 CDP 模式重啟',
  'ext.step3.btnRelaunchLater': '稍後手動重啟',
  'ext.step3.relaunchFail': '❌ 排程重啟失敗：{err}',
  'ext.step3.title': 'Step 3/3: 遠端輸入模式（CDP 設定）',
  'ext.step3.optEnableLabel': '$(zap) 啟用 CDP 模式（強烈建議）',
  'ext.step3.optEnableReady': '🟢 已就緒 (127.0.0.1:{port})',
  'ext.step3.optEnableShortcut': '建立獨立「{name}」捷徑，不修改原捷徑',
  'ext.step3.optEnableDetail':
    '優點：冷啟動／鎖屏／新建對話全自動輸入且不動剪貼簿，並支援遠端審核按鈕、/model、/agent_cmd、/undo 與側邊欄專案讀取。僅限本機 127.0.0.1。',
  'ext.step3.optDisableLabel': '$(clippy) 關閉 CDP（僅使用內建剪貼簿模式）',
  'ext.step3.optDisableCurrent': '✅ 目前已關閉',
  'ext.step3.optDisableHint': '免改動任何啟動參數',
  'ext.step3.optDisableDetail':
    '限制：每次重啟 IDE 後須先手動點一下對話輸入框，且無法使用 CDP 審核、/model、/agent_cmd 與 /undo。',
  'ext.step3.optRelaunchLabel': '$(sync) 立即以 CDP 模式重新啟動 Antigravity IDE',
  'ext.step3.optRelaunchDesc': '以 --remote-debugging-port={port} 重開目前工作區',
  'ext.step3.optRelaunchDetail': '將由本機 Daemon 在 IDE 關閉後自動以 CDP 參數重新拉起。',
  'ext.step3.optRemoveLabel': '$(trash) 移除獨立「{name}」捷徑',
  'ext.step3.optRemoveDesc': '偵測到 {count} 個由本擴展建立的捷徑',
  'ext.step3.statusReady': '目前狀態：⚡ CDP 已連線 (127.0.0.1:{port})',
  'ext.step3.statusDisabled': '目前狀態：📋 CDP 已關閉（剪貼簿模式）',
  'ext.step3.statusNotStarted': '目前狀態：⚪ 尚未以 CDP 啟動 (Port {port})',
  'ext.step3.disabledDone': '已關閉 CDP 模式，將使用內建剪貼簿模式。',
  'ext.step3.removedDone': '🗑️ 已移除 {count} 個獨立 CDP 捷徑（原版捷徑未受影響）。',
  'ext.step3.removedNone': '找不到可移除的獨立 CDP 捷徑。',
  'ext.step3.relaunchReason': '即將以 CDP 連接埠 {port} 重啟 IDE。',
  'ext.step3.placeTitle': '建立獨立 CDP 捷徑「{name}」（不動原始捷徑）',
  'ext.step3.placePlaceholder': '選擇要建立捷徑的位置',
  'ext.step3.macDesktopLabel': '$(desktop-download) 建立桌面啟動腳本「{name}.command」',
  'ext.step3.macDesktopDesc': '~/Desktop（不修改原版 App）',
  'ext.step3.macSkipLabel': '$(debug-restart) 不建捷徑（僅啟用並詢問立即重啟）',
  'ext.step3.menuWin': '開始功能表',
  'ext.step3.menuLinux': '應用程式選單（可釘選至 Dock）',
  'ext.step3.menuDesc': '獨立「{name}」，不改動原版',
  'ext.step3.desktopLabel': '$(desktop-download) 桌面',
  'ext.step3.desktopDesc': '在桌面建立獨立「{name}」圖示',
  'ext.step3.bothLabel': '$(layers) 兩者都建立（{combo}）',
  'ext.step3.bothWin': '開始功能表 + 桌面',
  'ext.step3.bothLinux': '應用程式選單 + 桌面',
  'ext.step3.bothDesc': '之後從任一處啟動都自動具備 CDP',
  'ext.step3.skipLabel': '$(debug-restart) 暫不建立捷徑（自行啟動或僅本次重啟）',
  'ext.step3.enabledSummary': '✅ 已啟用 CDP 模式 (127.0.0.1:{port})。',
  'ext.step3.shortcutFail': '❌ 建立捷徑失敗：{err}',
  'ext.step3.shortcutCreated': '✅ 已建立獨立捷徑「{name}」（{paths}）。',
  'ext.step3.alreadyReachable': '{summary} 目前已偵測到 CDP 運作中，無需重啟！',

  // Extension: Connection Test
  'ext.test.progress': '正在測試 Telegram Bot 連線...',
  'ext.test.forumOn': 'Forum Topics 已啟用',
  'ext.test.forumOff': '⚠️ 尚未啟用 Forum Topics',
  'ext.test.chatPart': ' | 群組: {title} ({forum})',
  'ext.test.unboundPart': '（尚未綁定 Supergroup，請在群組發送 /bind_lobby）',
  'ext.test.ok': '✅ Telegram 連線成功：@{username}{chatPart}',
  'ext.test.fail': '❌ Telegram 連線失敗：{err}',

  // Extension: Reset Local Data
  'ext.reset.confirmTitle': '確定要重置並清理所有 Agy-TGR 本機資料嗎？（解除安裝前專用）',
  'ext.reset.shortcutLine': '\n• 刪除 {count} 個獨立 CDP 啟動捷徑（{name}）',
  'ext.reset.detail':
    '此操作將會：\n' +
    '• 立即停止本機單例 Daemon 並中斷遠端同步{shortcutLine}\n' +
    '• 刪除 SecretStorage 中的 Telegram Bot Token 並重置所有 agyTgRemote.* 設定\n' +
    '• 刪除本機狀態目錄：{homeDir}（包含 config.json、sync_map.json、daemon.log）\n\n' +
    '不會刪除您的 Antigravity 對話紀錄，也不會刪除 Telegram 群組訊息。',
  'ext.reset.btnConfirm': '確認全部清理',
  'ext.reset.progress': '正在清理 Agy-TGR 本機資料與捷徑...',
  'ext.reset.stepDaemon': '已停止 Daemon',
  'ext.reset.stepDaemonSkip': '停止 Daemon 已略過',
  'ext.reset.stepShortcuts': '已刪除 {count} 個 CDP 捷徑',
  'ext.reset.stepToken': '已清除 Bot Token',
  'ext.reset.stepSettings': '已重置擴展設定',
  'ext.reset.stepDir': '已刪除本機資料目錄',
  'ext.reset.dirFail': '⚠️ 無法完整刪除資料目錄 {homeDir}：{err}',
  'ext.reset.done':
    '✅ 本機資料清理完成（{summary}）！您現在可以直接解除安裝本擴展。若之後要重新使用，重新載入視窗或點擊「重啟本機單例 Daemon」即可。',

  // Extension: IdeBridge / CDP Errors
  'cdp.disabled': '未啟用 CDP 模式',
  'cdp.noChatWindow': '找不到 Antigravity 對話視窗（請確認已以 CDP 模式啟動 IDE）',
  'cdp.slashRequiresCdp': '原生 / 指令需要啟用 CDP 模式（請於 Step 3 開啟）',
  'cdp.slashInjectFailed': '無法自動帶入原生斜線指令',
  'cdp.interactionMissing': 'CDP 互動適配器未載入或參數無效',
  'cdp.modelRequiresCdp': '切換模型需要啟用 CDP 模式',
  'cdp.slashListRequiresCdp': '讀取原生 / 指令清單需要啟用 CDP 模式',
  'cdp.undoRequiresCdp': '跨輪次撤銷（/undo）需要啟用 CDP 模式',
  'cdp.approval.noChatUi': '找不到對應視窗的 Antigravity 聊天介面',
  'cdp.approval.cardClosed': '確認卡片已關閉或不在目前視窗畫面中',
  'cdp.model.noBtn': '找不到模型選擇器按鈕',
  'cdp.model.expiredIdx': '模型索引已過期，請重新輸入 /model',
  'cdp.model.noSubOpt': '找不到子選項「{label}」',
  'cdp.model.clickFail': '無法點擊目標模型項目',
  'cdp.slash.noInput': '找不到聊天輸入框',
  'cdp.slash.hasDraft': '電腦端輸入框目前有未送出的草稿，為免覆蓋暫停讀取',
  'cdp.slash.focusFail': '無法聚焦輸入框',
  'cdp.undo.noCheckpoints': '此對話目前沒有可還原的 Checkpoint',
  'cdp.undo.notFound': '找不到對應的還原點（對話內容可能已變動），請重新輸入 /undo',
  'cdp.undo.btnDisabled': '此還原點目前不可用（按鈕已停用）',
  'cdp.undo.targetMissing': '找不到目標還原點',
  'cdp.undo.noModal': '已點擊 Undo 按鈕，但未偵測到確認彈窗（可能此對話目前不支援還原）',
  'cdp.undo.emptyPrompt': '（無文字內容）',
  'cdp.undo.previewModalFail': '無法開啟 Undo 預覽彈窗',
  'cdp.undo.confirmModalFail': '無法開啟 Confirm Undo 彈窗',
  'cdp.undo.checkboxFail': '無法安全切換「Revert file changes」勾選狀態，已自動取消以保護檔案',
  'cdp.undo.noConfirmBtn': '找不到 Confirm 確認按鈕',
  'cdp.undo.confirmTimeout': '已點擊 Confirm，但確認彈窗逾時未關閉',
  'cdp.shortcut.noDesktop':
    '找不到桌面資料夾（已檢查 ~/.config/user-dirs.dirs、xdg-user-dir DESKTOP、~/Desktop 與 ~/桌面）',
  'cdp.shortcut.menuOnlyNoDesktop':
    '已建立選單捷徑（{paths}），但找不到系統桌面資料夾，請改選「應用程式選單」。',
  'cdp.shortcut.noneCreated': '未建立任何捷徑檔案',

  // Daemon: Probe & Mention
  'probe.noToken': 'Bot Token 尚未設定',
  'probe.chatReadFail': 'Bot Token 有效 (@{username})，但無法讀取群組 {chatId}: {detail}',
  'mention.fallback': '🔔 提醒',

  // Daemon: SyncWatcher
  'watcher.idleTimeout':
    '💤 已達無活動超時，自動切換回 <b>IDLE</b> 靜默模式（傳送訊息或 <code>/sync</code> 可重新喚醒）。',
  'watcher.toolRunning': '⚙️ 正在執行：{tools}',

  // Bot: Command Menu Descriptions
  'bot.cmd.link_topic': '[大廳] 綁定既有的本機對話為 Topic',
  'bot.cmd.new_topic': '[大廳] 在指定專案中新建對話',
  'bot.cmd.alias': '[大廳] 設定或重設專案簡稱',
  'bot.cmd.list': '[大廳] 檢視所有 Topic 同步狀態',
  'bot.cmd.status': '[大廳] 檢視本機 Daemon 與 IDE 狀態',
  'bot.cmd.sync': '[對話] 同步最新進度並進入 ACTIVE',
  'bot.cmd.model': '[對話] 切換模型與思考強度',
  'bot.cmd.agent_cmd': '[對話] 選擇 Antigravity 原生 / 指令',
  'bot.cmd.remote_mode': '[對話] 插入遠端／回到電腦提示詞',
  'bot.cmd.notify': '[對話] 切換單次強制 @提醒',
  'bot.cmd.diff': '[對話] 檢視本輪檔案變更與 Accept/Reject',
  'bot.cmd.undo': '[對話] 撤銷對話與檔案變更至指定節點',
  'bot.cmd.stop': '[對話] 中斷執行中的 Agent',
  'bot.cmd.idle': '[對話] 切回 IDLE 靜默模式',
  'bot.cmd.unlink_topic': '[對話] 解綁並刪除本 Topic（保留本機對話）',
  'bot.cmd.delete_topic': '[對話] 永久刪除或封存本機對話與 Topic',
  'bot.cmd.lang': '[設定] 切換顯示語言（同步 IDE 與 Telegram）',
  'bot.cmd.bind_lobby': '[設定] 綁定目前 Topic 為 #Control Lobby',
  'bot.cmd.whoami': '[設定] 查詢 Chat ID、Topic ID 與 User ID',
  'bot.cmd.help': '顯示指令說明',
  'bot.cmd.unboundWhoami': '查詢目前群組 Chat ID、Topic ID 與 User ID',
  'bot.cmd.unboundBind': '綁定目前 Topic 為 #Control Lobby（產生驗證碼）',

  // Bot: Lobby / Topic Guards & Setup
  'bot.guard.lobbyOnly': '⚠️ 此指令僅限在 <b>#Control Lobby（控制大廳）</b> 中使用，無法在一般對話 Topic 內執行。',
  'bot.guard.topicOnly': '⚠️ 此指令僅限在<b>已綁定的對話 Topic</b> 內使用，請勿在 #Control Lobby 執行。',
  'bot.guard.topicUnbound':
    '⚠️ 此 Topic 尚未綁定任何 Antigravity 對話（請至 #Control Lobby 使用 <code>/link_topic</code> 或 <code>/new_topic</code>）。',
  'bot.bind.noPending':
    '找不到待驗證的綁定請求（或已超過 5 分鐘過期）。請先在 Telegram 大廳發送 /bind_lobby。',
  'bot.bind.badCode': '驗證碼不正確，請確認 Telegram 中 /bind_lobby 回傳的 6 位數驗證碼。',
  'bot.bind.complete':
    '✅ <b>綁定完成！</b>\n' +
    '• 群組：{group}\n' +
    '• 控制大廳 Topic：<code>{lobby}</code>\n' +
    '• 授權用戶：{user} (<code>{userId}</code>)\n\n' +
    '現在可以直接在此使用 <code>/link_topic</code>、<code>/new_topic</code>、<code>/list</code>、<code>/status</code>！',
  'bot.whoami.body':
    '<b>身分與群組資訊</b>\n' +
    '• Chat ID: <code>{chatId}</code>\n' +
    '• Topic ID: <code>{topicId}</code>\n' +
    '• User ID: <code>{userId}</code>\n' +
    '• Username: {username}',
  'bot.bind.needForum':
    '⚠️ 請在已開啟<b>話題 (Forum Topics)</b> 的 <b>Supergroup 群組</b>內發送 <code>/bind_lobby</code>。',
  'bot.bind.warnNotAdmin':
    '\n\n⚠️ <b>偵測到 Bot 目前尚未設為群組管理員</b>：\n' +
    '請到群組設定將 Bot 設為管理員並勾選<b>「管理話題 (Manage Topics)」</b>權限，否則之後無法自動建立、改名或刪除對話 Topic。',
  'bot.bind.warnNoManageTopics':
    '\n\n⚠️ <b>偵測到 Bot 缺少「管理話題 (Manage Topics)」權限</b>：\n' +
    '請到群組管理員設定中為 Bot 勾選<b>「管理話題」</b>，否則無法自動建立、改名或刪除對話 Topic。',
  'bot.bind.codeReply':
    '🔐 <b>控制大廳綁定驗證碼：</b><code>{code}</code>（5 分鐘內有效）\n\n' +
    '• 群組 Chat ID：<code>{chatId}</code>\n' +
    '• 大廳 Topic ID：<code>{lobby}</code>\n' +
    '• 您的 User ID：<code>{userId}</code>\n' +
    '• 您的 Username：{username}{permWarning}\n\n' +
    '請回到 Antigravity IDE，點擊狀態列 <b>Agy-TGR → Step 2: 綁定控制大廳</b>，輸入上方 6 位數驗證碼即可完成！',

  // Bot: /help
  'bot.help.body':
    '<b>Antigravity-Telegram-Remote (Agy-TGR) 指令一覽</b>\n\n' +
    '<b>📌 #Control Lobby（控制大廳限定）</b>\n' +
    '• <code>/link_topic</code> — 選擇既有的本機對話綁定為 Topic\n' +
    '• <code>/new_topic</code> — 選擇專案開啟全新對話\n' +
    '• <code>/alias</code> — 選擇專案設定或重設簡稱\n' +
    '• <code>/list</code> — 查看所有 Topic 同步狀態\n' +
    '• <code>/status</code> — 查看本機 Daemon 與 IDE 連線狀態\n\n' +
    '<b>💬 一般對話 Topic 限定</b>\n' +
    '• 直接傳文字／圖片 — 轉發至該對話並進入 ACTIVE\n' +
    '• <code>/sync</code> — 同步最新對話並進入 ACTIVE\n' +
    '• <code>/model</code> — 互動式切換目前模型與思考強度\n' +
    '• <code>/agent_cmd</code> — 選擇 Antigravity 原生 / 指令（如 /btw、/compact）\n' +
    '• <code>/remote_mode</code> — 插入遠端／回到電腦情境提示詞給 Agent\n' +
    '• <code>/notify</code> — 切換單次強制提醒（與 IDE 狀態列同步）\n' +
    '• <code>/diff</code> — 檢視最近一輪檔案變更並提供 Accept/Reject\n' +
    '• <code>/undo</code> — 撤銷對話與檔案變更至指定節點（含變更預覽）\n' +
    '• <code>/stop</code> — 中斷執行中的 Agent\n' +
    '• <code>/idle</code> — 切回 IDLE 靜默模式\n' +
    '• <code>/unlink_topic</code> — 解綁並刪除本 Topic（保留本機對話）\n' +
    '• <code>/delete_topic</code> — 永久刪除或封存本機對話與 Topic\n\n' +
    '<b>⚙️ 通用設定</b>\n' +
    '• <code>/lang</code> — 切換顯示語言（同步 IDE 與 Telegram）\n' +
    '• <code>/bind_lobby</code> — 綁定／更換 #Control Lobby\n' +
    '• <code>/whoami</code> — 查詢 Chat ID / Topic ID / User ID',

  // Bot: /lang
  'bot.lang.title': '🌐 <b>顯示語言設定</b>',
  'bot.lang.body':
    '🌐 <b>顯示語言設定</b>\n' +
    '目前設定：<b>{setting}</b>（實際生效：<b>{active}</b>）\n\n' +
    '切換後會立即同步套用於 Telegram 與 Antigravity IDE：',
  'bot.lang.updatedToast': '語言已切換為 {label}',
  'bot.lang.updatedMsg':
    '✅ <b>顯示語言已切換為：{label}</b>\n' +
    '<i>已即時同步套用於 Telegram 與 Antigravity IDE。（若 Telegram 左下角「/」指令選單尚未刷新，退出並重新進入群組即可看到最新翻譯）</i>',

  // Bot: /status & /list
  'bot.status.noWorkspace': '（無工作區）',
  'bot.status.noLsCreds': '⚠️ 無 LS 憑證',
  'bot.status.noWindows': '  （目前無已連線的 Antigravity IDE 視窗）',
  'bot.status.body':
    '<b>🖥️ Agy-TGR 狀態</b>\n' +
    '• Daemon PID: <code>{pid}</code> (127.0.0.1:{port})\n' +
    '• 運行時間: <code>{uptime}s</code>\n' +
    '• Bot: @{bot} ({botState})\n' +
    '• 全域單次強制提醒: {notify}\n' +
    '• Topics: <b>{active}</b> ACTIVE / {total} 總計\n' +
    '• 已連線 IDE 視窗 ({count}):\n{windows}',
  'bot.list.empty':
    '目前尚未綁定任何對話 Topic。請在本大廳使用 <code>/link_topic</code> 或 <code>/new_topic</code>。',
  'bot.list.remainMin': ' (剩 {mins}m)',
  'bot.list.header': '<b>📋 已同步對話清單 ({count})</b>\n\n{lines}',

  // Bot: Relative Time
  'bot.time.unknown': '未知時間',
  'bot.time.justNow': '剛剛',
  'bot.time.minsAgo': '{n}分鐘前',
  'bot.time.hoursAgo': '{n}小時前',
  'bot.time.daysAgo': '{n}天前',

  // Bot: Workspace Warning & Open Workspace
  'bot.ws.btnOpen': '📂 在新視窗開啟此專案',
  'bot.ws.defaultNote':
    'Agent 仍會在原本專案目錄執行，但涉及視窗操作（如 Accept/Reject）可能受限，建議先開啟專案視窗再修改檔案。',
  'bot.ws.newTopicNote':
    '提示：建議先點上方按鈕開啟此專案視窗再發送第一則對話，可避免第一輪修改檔案或審核時因視窗未開啟而受限。',
  'bot.ws.warnCard':
    '⚠️ <b>目標專案目前未在 IDE 中開啟</b>\n' +
    '• 專案路徑：<code>{path}</code>\n' +
    '<i>{note}</i>',
  'bot.ws.btnExpired': '此按鈕已過期，請重新操作',
  'bot.ws.openingToast': '正在新視窗開啟 {project}...',
  'bot.ws.openedMsg':
    '📂 已為您在新視窗開啟專案 <b>{project}</b>（<code>{path}</code>），載入完成後會自動連線。',
  'bot.ws.openFailToast': '開啟失敗：{err}',

  // Bot: /link_topic
  'bot.link.filterNote': ' · 篩選: <code>{filter}</code>',
  'bot.link.header':
    '<b>🔗 請選擇要綁定的本機對話</b>\n' +
    '<i>依最近互動排序 · 第 {page}/{totalPages} 頁（共 {total} 筆未綁定）{filterNote}</i>\n\n' +
    '{lines}\n\n' +
    '請點擊下方數字建立 Topic：',
  'bot.link.fetchFail': '❌ 無法讀取本機對話清單（請確認 Antigravity IDE 視窗已開啟）：\n<code>{err}</code>',
  'bot.link.emptyFilter': '找不到符合「<code>{filter}</code>」的未綁定本機對話。',
  'bot.link.emptyAll': '近期本機對話皆已綁定至 Topic！（可用 <code>/list</code> 查看）',
  'bot.link.expired': '此清單已過期，請重新執行 /link_topic',
  'bot.link.alreadyBound': '此對話已綁定至 Topic {topicId}',
  'bot.link.creatingToast': '建立 Topic：{name}',
  'bot.link.welcome':
    '✅ 已綁定本機對話 <b>[{project}] {title}</b>\n' +
    '• Conversation ID: <code>{convId}</code>\n' +
    '• 狀態：💤 <b>IDLE</b>（預設靜默）\n\n' +
    '請輸入 <code>/sync</code> 同步最新進度並進入 ACTIVE，或直接傳送訊息繼續對話！',
  'bot.link.latestSnapshot': '🔄 <b>最新一輪快照</b>',
  'bot.link.lobbyCreated': '✅ 已建立 Topic：<b>{name}</b> (ID: <code>{topicId}</code>)',

  // Bot: /new_topic
  'bot.new.noProjects':
    '目前尚未記錄任何專案。請先在本大廳執行一次 <code>/link_topic</code>（或在 IDE 開啟專案視窗），再使用 <code>/new_topic</code>。',
  'bot.new.defaultProjWarn': '⚠️ (將使用預設專案)',
  'bot.new.header': '<b>➕ 請選擇要新建對話的專案</b>\n\n{lines}\n\n點擊下方數字繼續：',
  'bot.new.expired': '專案清單已過期，請重新執行 /new_topic',
  'bot.new.pickedToast': '已選擇 {project}',
  'bot.new.enterPrompt':
    '已選擇專案 <b>{project}</b>。\n請直接輸入<b>新對話的第一則指令</b>（5 分鐘內有效）：',
  'bot.new.creating': '⏳ 正在 <b>{project}</b> 中建立新對話...',
  'bot.new.noConvId': 'CreateConversation 未回傳 conversation.id',
  'bot.new.topicWelcome':
    '🚀 已建立新對話並進入 <b>ACTIVE</b>（{mins} 分鐘）\n' +
    '• 專案：<b>{project}</b>\n' +
    '• Conversation ID：<code>{convId}</code>\n' +
    '• 初始指令：<blockquote>{prompt}</blockquote>',
  'bot.new.lobbyCreated': '✅ 已在 <b>{project}</b> 建立新對話與 Topic：<b>{name}</b>',
  'bot.new.createFail': '❌ 建立新對話失敗：<code>{err}</code>',

  // Bot: /alias
  'bot.alias.noProjects': '目前尚未記錄任何專案。請先執行一次 <code>/link_topic</code> 或在 IDE 開啟專案視窗。',
  'bot.alias.notFound': '找不到專案「<code>{query}</code>」，請先執行 <code>/alias</code> 查看清單。',
  'bot.alias.origLabel': '（原名：{name}）',
  'bot.alias.header': '<b>🏷️ 設定專案簡稱</b>\n\n{lines}\n\n點擊下方數字進行改名（或恢復原名）：',
  'bot.alias.expired': '專案清單已過期，請重新執行 /alias',
  'bot.alias.currentAlias': '（目前簡稱：<b>{alias}</b>）',
  'bot.alias.enterAlias':
    '已選擇專案 <b>{original}</b>{current}。\n請輸入新的簡稱（輸入 <code>-</code> 或 <code>reset</code> 可恢復原名，5 分鐘內有效）：',
  'bot.alias.renamedTopics': '\n• 已同步更新 <b>{count}</b> 個已綁定 Topic 的名稱。',
  'bot.alias.restored': '✅ 已將專案名稱恢復為原名 <b>{original}</b>。{note}',
  'bot.alias.updated': '✅ 已將 <code>{original}</code> 的簡稱設定為 <b>{alias}</b>！{note}',

  // Bot: /sync, /notify, /idle, /stop, /unlink_topic
  'bot.sync.badCount': '⚠️ 請輸入有效的輪數，例如 <code>/sync</code> 或 <code>/sync 3</code>（最多 10 輪）。',
  'bot.sync.empty': '💬 已進入 <b>ACTIVE</b> 同步模式（{mins} 分鐘），目前此對話尚無訊息紀錄。',
  'bot.sync.turnHeader': '🔄 <b>同步輪次 ({idx}/{total})</b>',
  'bot.sync.hostLabel': '💻 <b>你（電腦端）：</b>',
  'bot.sync.tgLabel': '📱 <b>你：</b>',
  'bot.notify.on': '🔔 <b>已開啟單次強制提醒</b>（與 IDE 狀態列同步），下一輪 Agent 回覆將 @提醒你。',
  'bot.notify.off': '🔕 <b>已關閉單次強制提醒</b>（與 IDE 狀態列同步）。',
  'bot.idle.done': '💤 已切換至 <b>IDLE</b> 靜默模式。下次發送訊息或 <code>/sync</code> 會重新喚醒。',
  'bot.stop.done': '🛑 已送出中斷訊號給 Antigravity Agent。',
  'bot.stop.fail': '❌ 中斷失敗：<code>{err}</code>',
  'bot.unlink.notBound': 'Topic <code>{topicId}</code> 目前未綁定任何對話。',
  'bot.unlink.keptTopic':
    '🔓 已解除綁定 <b>[{project}] {title}</b>（保留本機對話；因 Bot 權限不足未能自動刪除 Topic，您可手動刪除）。',

  // Bot: /delete_topic
  'bot.del.runningGuard':
    '⚠️ 此對話目前仍在執行中。\n請先發送 <code>/stop</code> 停止 Agent，再執行 <code>/delete_topic</code>。',
  'bot.del.btnPerm': '🗑️ 永久刪除（本機 + Topic）',
  'bot.del.btnArch': '📦 改為封存（封存 + 刪 Topic）',
  'bot.del.confirmCard':
    '⚠️ <b>確定要刪除本機對話與此 Topic 嗎？</b>\n' +
    '• 專案：<b>[{project}]</b>\n' +
    '• 對話：<b>{title}</b>\n' +
    '• ID：<code>{convId}</code>\n\n' +
    '<i>「永久刪除」無法復原；若想保留紀錄僅移出清單，可選「改為封存」。（60 秒內有效）</i>',
  'bot.del.expired': '此刪除確認已過期或已處理。',
  'bot.del.cancelledToast': '已取消刪除',
  'bot.del.cancelledMsg': '❌ 已取消刪除（保留本機對話與此 Topic）。',
  'bot.del.timeoutToast': '已超過 60 秒，請重新執行 /delete_topic。',
  'bot.del.timeoutMsg': '⌛ 刪除確認已逾時，若仍需刪除請重新執行 <code>/delete_topic</code>。',
  'bot.del.runningToast': '對話執行中，請先 /stop。',
  'bot.del.permToast': '🗑️ 已永久刪除本機對話與 Topic',
  'bot.del.archToast': '📦 已封存本機對話並刪除 Topic',
  'bot.del.permKeptTopic':
    '🗑️ 已永久刪除本機對話 <b>[{project}] {title}</b>（因 Bot 權限不足未能自動刪除 Topic，您可手動刪除）。',
  'bot.del.archKeptTopic':
    '📦 已封存本機對話 <b>[{project}] {title}</b>（因 Bot 權限不足未能自動刪除 Topic，您可手動刪除）。',
  'bot.del.lobbyPerm': '🗑️ 已永久刪除對話與 Topic：<b>{label}</b> (<code>{shortId}</code>)',
  'bot.del.lobbyArch': '📦 已封存對話並刪除 Topic：<b>{label}</b> (<code>{shortId}</code>)',

  // Bot: Prompt & Photo Forwarding
  'bot.prompt.missedTurns':
    'ℹ️ 您在 IDLE 期間，電腦端新增了 <b>{count}</b> 輪對話（可輸入 <code>/sync</code> 檢視）。',
  'bot.prompt.unverified':
    '⚠️ 已送出至 IDE，但對話尚未進入執行狀態（<code>{detail}</code>）。\n請確認 Antigravity 對話面板已開啟，或檢查 <code>daemon.log</code>。',
  'bot.prompt.ack': '⏳ 已送出至 Antigravity IDE，等待 Agent 回覆中...',
  'bot.prompt.sendFail': '❌ 傳送至 Antigravity IDE 失敗：<code>{err}</code>',
  'bot.photo.withCaption': '[Telegram 圖片] 請先使用 read_file 檢視這張圖片：{path}\n\n用戶說明：{caption}',
  'bot.photo.noCaption': '[Telegram 圖片] 請使用 read_file 檢視這張圖片並回應：{path}',
  'bot.photo.ack': '🖼️ 已下載圖片至本機並送入對話',
  'bot.photo.fail': '❌ 接收圖片失敗：<code>{err}</code>',
  'bot.reply.truncated': '\n\n…（內容過長，完整回覆已附檔於下方）',
  'bot.reply.docCaption': '📄 完整 Agent 回覆 (.md)',

  // Bot: /diff & Review Cards
  'bot.diff.noChanges': '✅ 最近一輪尚未偵測到任何工作區檔案修改。',
  'bot.diff.header': '<b>📝 本輪程式碼變更</b> ({count} 個檔案 · <code>{delta}</code>)',
  'bot.diff.acceptedBadge': '\n\n✅ <b>已套用變更 (Accept All)</b>',
  'bot.diff.rejectedBadge': '\n\n❌ <b>已還原變更 (Reject All)</b>',
  'bot.diff.desktopBadge': '\n\n💻 <b>已在電腦端處理</b>',
  'bot.diff.btnDownload': '📄 下載本輪 Diff',
  'bot.diff.cacheExpired': '卡片快取已過期，請重新執行 /diff。',
  'bot.diff.noDiffContent': '無可下載的變更內容。',
  'bot.diff.sendingToast': '傳送變更檔案中...',
  'bot.diff.docCaption': '📄 本輪程式碼變更 ({count} 個檔案)',
  'bot.diff.noTopic': '找不到對應的 Topic。',
  'bot.diff.alreadyAccepted': '已套用',
  'bot.diff.alreadyRejected': '已還原',
  'bot.diff.alreadyHandled': '本輪變更已處理（{label}），略過重複操作。',
  'bot.diff.acceptToast': '✅ 已觸發 IDE Accept All',
  'bot.diff.rejectToast': '❌ 已觸發 IDE Reject All',

  // Bot: Native Approval & Question Interaction Cards
  'bot.ia.desktopDone': '💻 <b>已在電腦端處理</b>',
  'bot.ia.nextStep': '✅ <b>已進入下一步</b>',
  'bot.ia.titleApproval': '🔐 <b>需要授權審核</b>',
  'bot.ia.titleQuestion': '❓ <b>Agent 提問</b>{multi}',
  'bot.ia.multiSuffix': '（可複選）',
  'bot.ia.titleConfirm': '⚡ <b>需要確認操作</b>',
  'bot.ia.writeInNote': ' <i>（可附註）</i>',
  'bot.ia.btnWriteIn': '✍️ 選 {badge} 並附註',
  'bot.ia.btnConfirmDefault': '確認',
  'bot.ia.expired': '此確認卡片已過期或已處理。',
  'bot.ia.cancelWiToast': '已取消文字附註',
  'bot.ia.cancelWiMsg': '已取消文字附註輸入。您仍可直接點擊上方卡片按鈕。',
  'bot.ia.alreadyResolved': '此確認卡片已處理完成。',
  'bot.ia.noBinding': '找不到對應的對話綁定。',
  'bot.ia.noWriteInOpt': '找不到支援文字輸入的選項。',
  'bot.ia.writeInToast': '請直接輸入要傳送給 Agent 的內容',
  'bot.ia.btnCancelInput': '❌ 取消輸入',
  'bot.ia.writeInPrompt':
    '✍️ 已選擇 <b>{badge}. {label}</b>。\n請直接傳送您要回覆給 Agent 的文字說明（5 分鐘內有效）：',
  'bot.ia.skippedLabel': '⏭️ <b>已略過 (Skip)</b>',
  'bot.ia.skippedToast': '⏭️ 已觸發略過',
  'bot.ia.badOption': '找不到指定選項。',
  'bot.ia.selectedLabel': '✅ <b>已選擇：{badge}. {label}</b>',
  'bot.ia.selectedToast': '✅ 已送出選項 {badge}',
  'bot.ia.multiLabel': '✅ <b>已送出：</b>{labels}',
  'bot.ia.subLabel': '✅ <b>已送出 ({label})</b>',
  'bot.ia.multiToast': '✅ 已送出複選結果',
  'bot.ia.confirmLabel': '✅ <b>已確認 ({label})</b>',
  'bot.ia.confirmToast': '✅ 已確認',
  'bot.ia.respondFail': '操作失敗：{detail}',
  'bot.ia.closedFallback': 'IDE 互動視窗已關閉',
  'bot.ia.cardClosed': '⚠️ 該確認卡片已完成或已關閉。',
  'bot.ia.writeInFail': '❌ 送出附註失敗：<code>{err}</code>',
  'bot.ia.writeInDoneLabel': '✅ <b>已選擇：{badge}. {label}</b>\n<i>附註：{preview}</i>',
  'bot.ia.writeInAck': '⏳ 已送出回應，等待 Agent 繼續執行...',

  // Bot: /model
  'bot.model.step1':
    '<b>🤖 切換模型（Step 1/2：選擇模型）</b>\n' +
    '目前模型：<code>{current}</code>\n\n' +
    '{lines}\n\n' +
    '點擊下方數字選擇模型：',
  'bot.model.fetchFail': '❌ 無法讀取模型清單：<code>{err}</code>',
  'bot.model.unavailable': '⚠️ {err}',
  'bot.model.unavailableDefault': '無法取得模型清單（請確認已啟用 CDP 模式且對話面板已開啟）。',
  'bot.model.expired': '模型選單已過期，請重新執行 /model',
  'bot.model.invalidOpt': '無效的模型選項，請重新執行 /model',
  'bot.model.btnBack': '⬅️ 返回選擇模型',
  'bot.model.effortDefault': '思考強度',
  'bot.model.step2':
    '<b>🧠 切換模型（Step 2/2：選擇 {subTitle}）</b>\n' +
    '模型：<b>{model}</b>\n' +
    '目前：<code>{current}</code>\n\n' +
    '請選擇此模型支援的等級：',
  'bot.model.switchFail': '切換失敗：{err}',
  'bot.model.switchedToast': '✅ 已切換至 {name}',
  'bot.model.switchedMsg': '✅ <b>已切換模型為：</b><code>{name}</code>',

  // Bot: /agent_cmd
  'bot.acmd.pageHeader':
    '<b>⚡ 選擇 Antigravity 原生 / 指令</b>\n' +
    '<i>第 {page}/{totalPages} 頁（共 {total} 個可用）</i>\n\n' +
    '{lines}\n\n' +
    '點擊下方數字，即可將該指令附加至下一則訊息：',
  'bot.acmd.fetchFail': '❌ 無法讀取原生 / 指令清單：<code>{err}</code>',
  'bot.acmd.unavailableDefault': '無法取得原生 / 指令清單（請確認已啟用 CDP 模式且對話輸入框為空）。',
  'bot.acmd.cancelToast': '已取消待發送指令',
  'bot.acmd.cancelMsg': '❌ 已取消待發送的原生斜線指令，下一則訊息將正常發送。',
  'bot.acmd.runExpired': '待發送指令已過期或已執行。',
  'bot.acmd.runningToast': '正在執行 /{cmd}...',
  'bot.acmd.sentNow': '⚡ <b>已執行原生指令 <code>/{cmd}</code></b>',
  'bot.acmd.listExpired': '指令選單已過期，請重新執行 /agent_cmd',
  'bot.acmd.invalidCmd': '無效的指令選項，請重新執行 /agent_cmd',
  'bot.acmd.btnRunNow': '▶️ 不加文字直接執行 /{cmd}',
  'bot.acmd.armedMsg':
    '⚡ <b>已選定原生指令 <code>/{cmd}</code></b>{desc}\n\n' +
    '請直接輸入您的問題（將自動加上 <code>/{cmd}</code> 送出，5 分鐘內有效），或點下方按鈕操作：',
  'bot.acmd.pickedToast': '已選擇 /{cmd}',
  'bot.acmd.unverified':
    '⚠️ 已嘗試送出 <code>/{cmd}</code>，但對話尚未進入執行狀態（<code>{detail}</code>）。',
  'bot.acmd.ack': '⚡ 已透過原生指令 /{cmd} 送出至 Antigravity IDE，等待 Agent 回覆中...',
  'bot.acmd.sendFail': '❌ 執行 <code>/{cmd}</code> 失敗：<code>{err}</code>',

  // Bot: /remote_mode
  'bot.rmode.defaultRemote':
    '[遠端模式說明]\n' +
    '我目前是透過手機 Telegram 遠端操作本機 Antigravity IDE，人不在電腦前：\n' +
    '- 目前可以做：文字討論、讀寫與修改程式碼、執行終端指令、點擊指令審核／提問按鈕、檢視 Diff 與 Accept / Reject。\n' +
    '- 目前不方便做：操作瀏覽器或 IDE 以外的桌面視窗、手動重啟 IDE 或重新打包／安裝擴展（重啟會中斷目前的遠端連線）、進行需要本機 GUI 視覺操作或拖曳的步驟。\n' +
    '- 若有需要回電腦才能驗證或手動執行的項目，請記錄為待測／待辦項目即可，不要要求我現在立刻重啟或操作本機視窗。',
  'bot.rmode.defaultDesktop':
    '[操作模式更新]\n' +
    '我目前已回到電腦前直接操作 Antigravity IDE，先前的遠端操作限制已解除，可以正常執行本機視窗操作、重新打包／重載擴展與手動測試。',
  'bot.rmode.userInputHeader': '[用戶輸入]',
  'bot.rmode.btnRemote': '📱 進入遠端模式',
  'bot.rmode.btnDesktop': '💻 已回到電腦前',
  'bot.rmode.btnPreview': '👀 預覽遠端提示詞',
  'bot.rmode.sourceCustom': '自訂（VS Code 設定）',
  'bot.rmode.sourceDefault': '內建預設',
  'bot.rmode.menu':
    '📡 <b>遠端操作提示詞</b>\n' +
    '選擇要在下一則訊息前附帶給 Agent 的情境說明（或直接送出通知）。\n' +
    '• 遠端提示詞來源：<b>{source}</b>',
  'bot.rmode.cancelledMsg': '❌ 已取消遠端模式提示詞，下一則訊息將正常發送。',
  'bot.rmode.btnApplyRemote': '📱 套用此遠端提示詞',
  'bot.rmode.btnSwitchDesktop': '💻 改用「已回到電腦前」',
  'bot.rmode.previewMsg':
    '👀 <b>目前遠端模式提示詞內容</b>\n' +
    '<blockquote>{text}</blockquote>\n' +
    '<i>（可在 IDE 設定 <code>agyTgRemote.remoteModePrompt</code> 自訂內容）</i>',
  'bot.rmode.armedRemoteTitle': '📱 已掛載「遠端模式」提示詞',
  'bot.rmode.armedDesktopTitle': '💻 已掛載「已回到電腦前」提示詞',
  'bot.rmode.armedRemoteToast': '已掛載遠端模式提示詞',
  'bot.rmode.armedDesktopToast': '已掛載回到電腦提示詞',
  'bot.rmode.btnSendNow': '▶️ 不附文字直接送出',
  'bot.rmode.armedBody':
    '<b>{title}</b>\n\n' +
    '請直接輸入下一則訊息（將自動於開頭附上提示詞，5 分鐘內有效），或點下方直接送出／取消：',
  'bot.rmode.sendExpired': '待發送提示詞已過期或已送出。',
  'bot.rmode.labelRemote': '📱 遠端模式提示詞',
  'bot.rmode.labelDesktop': '💻 回到電腦模式提示詞',
  'bot.rmode.sendingToast': '正在送出{label}...',
  'bot.rmode.sentNow': '✅ <b>已送出{label}給 Agent</b>',
  'bot.rmode.sendAck': '📡 已送出{label}，等待 Agent 回覆中...',

  // Bot: /undo
  'bot.undo.runningGuard':
    '⚠️ Agent 目前正在執行中，無法使用 <code>/undo</code>。\n請先發送 <code>/stop</code> 後再試。',
  'bot.undo.loading': '⏳ 正在向 IDE 讀取可撤銷的對話節點...',
  'bot.undo.fetchFail': '❌ 讀取撤銷節點失敗：<code>{err}</code>',
  'bot.undo.unavailableDefault': '跨輪次撤銷（/undo）需要啟用 CDP 模式（請於 Step 3 開啟）。',
  'bot.undo.empty': 'ℹ️ 目前此對話中沒有可撤銷的歷史節點。',
  'bot.undo.listHeader':
    '<b>⏪ 請選擇要撤銷回到的對話節點</b>\n' +
    '<i>（由新到舊排列；選定後會先預覽受影響檔案並提供 60 秒二次確認）</i>\n\n' +
    '{lines}',
  'bot.undo.cancelledList': '❌ 已取消撤銷操作。',
  'bot.undo.cancelledConfirm': '❌ 已取消撤銷（對話與檔案皆未更動）。',
  'bot.undo.listExpired': '撤銷清單已過期，請重新執行 /undo',
  'bot.undo.runningToast': 'Agent 執行中，請先 /stop。',
  'bot.undo.previewToast': '正在預覽受影響檔案...',
  'bot.undo.previewLoading': '⏳ 正在向 IDE 讀取此節點的受影響檔案...',
  'bot.undo.previewFail': '❌ 預覽節點失敗：<code>{err}</code>',
  'bot.undo.previewFailDefault': '無法預覽此節點，請重新執行 /undo。',
  'bot.undo.affectedFiles': '\n<b>受影響檔案 ({count})：</b>\n<pre><code>{files}</code></pre>',
  'bot.undo.noFileChanges': '\n<i>（此節點之後無工作區檔案變更）</i>',
  'bot.undo.btnExecFiles': '⏪ 確認撤銷（對話 + 檔案）',
  'bot.undo.btnExecChatOnly': '💬 僅撤銷對話（保留檔案）',
  'bot.undo.btnExecSimple': '⏪ 確認撤銷至此節點',
  'bot.undo.confirmCard':
    '⚠️ <b>確定要撤銷至此節點嗎？</b>\n' +
    '• 目標訊息{time}：\n<blockquote>{preview}</blockquote>' +
    '{fileBlock}\n\n' +
    '<i>此節點之後的對話將被移除且無法還原（60 秒內有效）。</i>',
  'bot.undo.confirmExpired': '撤銷確認已過期或已處理。',
  'bot.undo.timeoutToast': '已超過 60 秒確認時限，請重新執行 /undo。',
  'bot.undo.timeoutMsg': '⌛ 撤銷確認已逾時，若仍需撤銷請重新執行 <code>/undo</code>。',
  'bot.undo.execToast': '正在執行原生撤銷...',
  'bot.undo.execLoading': '⏳ 正在 Antigravity IDE 中執行撤銷，請稍候...',
  'bot.undo.execFail': '❌ 執行撤銷失敗：<code>{err}</code>',
  'bot.undo.modeFiles': '已還原對話與檔案變更',
  'bot.undo.modeChatOnly': '僅撤銷對話、保留檔案',
  'bot.undo.modeSimple': '已撤銷對話',
  'bot.undo.clearedOk': '並已清空 IDE 輸入框以免影響下一則訊息',
  'bot.undo.clearedWarn': '（⚠️ 未能自動清空 IDE 輸入框草稿，建議送出前先留意）',
  'bot.undo.doneHeader':
    '✅ <b>撤銷完成（{mode}）</b>\n' +
    '<i>已重新對齊同步指標，{clearNote}。</i>',
  'bot.undo.restoredCopyHint': '📋 <b>已還原的原始提問（點擊下方區塊即可複製修改重送）：</b>',
  'bot.undo.restoredLongHint':
    '📋 <b>已還原的原始提問較長，以下完整顯示（點擊任一區塊即可複製修改重送）：</b>',
  'bot.undo.restoredPart': '📋 <b>原始提問 ({idx}/{total})</b>\n'
};
