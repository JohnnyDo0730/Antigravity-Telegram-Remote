export const en = {
  // Common
  'common.unknown': 'unknown',
  'common.unknownError': 'Unknown error',
  'common.cancel': '❌ Cancel',
  'common.cancelled': 'Cancelled',
  'common.gotIt': 'Got it',
  'common.done': 'Done',
  'common.general': 'General',
  'common.notSet': '(not set)',
  'common.prevPage': '⬅️ Prev',
  'common.nextPage': 'More ➡️ ({next}/{total})',
  'common.opFailed': 'Action failed: {err}',

  // Locale labels
  'locale.auto': 'Auto (Follow IDE)',
  'locale.current': 'Current language: {label}',

  // Extension: Status Bar
  'ext.sb.paused': '$(debug-pause) Agy-TGR (Paused)',
  'ext.sb.pendingBind': '$(key) Agy-TGR (Verify Code)',
  'ext.sb.awaitLobby': '$(key) Agy-TGR (Bind Lobby)',
  'ext.sb.notConfigured': '$(gear) Agy-TGR (Setup)',
  'ext.sb.cleaned': '$(circle-slash) Agy-TGR (Cleaned)',
  'ext.sb.tooltip.cleaned':
    'Local data and shortcuts have been cleaned up. You can safely uninstall the extension now, or click to restart Daemon / reload window to use it again.',
  'ext.sb.tooltip.disconnectedReason': 'Disconnected from local Daemon ({reason}). Click to open menu or restart Daemon.',
  'ext.sb.tooltip.connecting': 'Starting or connecting to local Daemon...',
  'ext.sb.tooltip.header': 'Antigravity-Telegram-Remote (Agy-TGR) v{version}',
  'ext.sb.tooltip.daemonLine': 'Daemon PID: {pid} (127.0.0.1:{port}) · Connected windows: {windows}',
  'ext.sb.tooltip.notifyLine': 'Notify-Once: {state}',
  'ext.sb.tooltip.notifyOn': '🔔 ON (next reply will @tag you)',
  'ext.sb.tooltip.notifyOff': '🔕 OFF',
  'ext.sb.tooltip.topicsLine': 'Topics: {active} active / {total} total',
  'ext.sb.tooltip.botPaused': 'Remote Service: ⏸️ Paused (Bot polling & watcher stopped; click menu to resume)',
  'ext.sb.tooltip.botPolling': 'Telegram Bot: 🟢 Polling (@{username}) · Lobby Topic: {lobby}',
  'ext.sb.tooltip.botStep2': 'Telegram Bot: 🟡 Online (@{username}), /whoami & /bind_lobby ready (complete Step 2)',
  'ext.sb.tooltip.botTokenErr': 'Telegram Bot: 🟡 Token set (connecting or error; check daemon log)',
  'ext.sb.tooltip.botUnset': 'Telegram Bot: ⚪ Not configured (click for Step 1: Bot Token)',
  'ext.sb.tooltip.cdpDisabled': 'Remote Input Mode: 📋 Clipboard mode (CDP disabled)',
  'ext.sb.tooltip.cdpReady': 'Remote Input Mode: ⚡ CDP Ready (127.0.0.1:{port})',
  'ext.sb.tooltip.cdpNotStarted': 'Remote Input Mode: ⚪ CDP Not Active (127.0.0.1:{port}) — click menu to configure',
  'ext.sb.tooltip.footer': 'Click to open Control Menu (Notify-Once, Pause/Resume, Settings)',

  // Extension: Commands & Notifications
  'ext.cmd.daemonNotConnected': 'Not connected to local Daemon yet. Please wait or retry.',
  'ext.cmd.servicePaused': '⏸️ Agy-TGR remote sync service paused (Telegram Bot & background watcher stopped).',
  'ext.cmd.serviceResumed': '▶️ Agy-TGR remote sync service resumed.',
  'ext.cmd.restartingDaemon': 'Restarting Agy-TGR Daemon...',
  'ext.cmd.daemonRestarted': 'Agy-TGR Daemon restarted.',
  'ext.cmd.noDaemonLog': 'No Daemon log file has been created yet.',
  'ext.client.daemonNotStartedTest': 'Daemon not running; cannot test connection.',
  'ext.client.daemonNotStartedBind': 'Daemon not running; cannot complete binding.',
  'ext.client.daemonNotStartedRelaunch': 'Daemon not running; cannot schedule relaunch.',

  // Extension: Control Menu
  'ext.menu.title': 'Antigravity-Telegram-Remote (Agy-TGR) Control Menu',
  'ext.menu.placeholderRunning': 'Daemon running (127.0.0.1:{port} · {windows} window(s))',
  'ext.menu.placeholderPaused': 'Daemon running (Remote sync paused · {windows} window(s))',
  'ext.menu.placeholderOffline': 'Daemon not connected',
  'ext.menu.notifyLabel': 'Toggle Notify-Once (force @tag on next reply)',
  'ext.menu.notifyOnDesc': '🔔 ON (click to turn off)',
  'ext.menu.notifyOffDesc': '🔕 OFF (click to turn on)',
  'ext.menu.resumeLabel': '$(play) Resume Remote Sync Service',
  'ext.menu.resumeDesc': '⏸️ Paused (click to resume Bot polling & background sync)',
  'ext.menu.pauseLabel': '$(debug-pause) Pause Remote Sync Service',
  'ext.menu.pauseDesc': '🟢 Running (pause Bot & sync without reloading IDE)',
  'ext.menu.step1Label': '$(rocket) Step 1: Set Bot Token',
  'ext.menu.step1SetDesc': '✅ Configured{user}',
  'ext.menu.step1UnsetDesc': 'Not set (enables /whoami & /bind_lobby right away)',
  'ext.menu.step2Label': '$(key) Step 2: Bind Control Lobby & Account',
  'ext.menu.step2PendingDesc': '🟢 Pending /bind_lobby code detected! Click to verify',
  'ext.menu.step2BoundDesc': '✅ Bound (Lobby Topic: {lobby})',
  'ext.menu.step2UnboundDesc': 'Run /bind_lobby in your Telegram Lobby first, then click here',
  'ext.menu.step3Label': '$(zap) Step 3: Remote Input Mode (CDP & Shortcut)',
  'ext.menu.cdpDisabledDesc': '📋 Disabled (clipboard fallback only)',
  'ext.menu.cdpReadyDesc': '🟢 Ready (127.0.0.1:{port})',
  'ext.menu.cdpOffDesc': '⚪ Not active (click to create shortcut or relaunch)',
  'ext.menu.testLabel': '$(plug) Test Telegram Bot Connection',
  'ext.menu.testUnsetDesc': 'Verify Bot Token & Supergroup Forum status',
  'ext.menu.langLabel': '$(globe) Language / 語言設定',
  'ext.menu.langDesc': 'Current: {current}',
  'ext.menu.settingsLabel': '$(sliders) Open VS Code Extension Settings',
  'ext.menu.settingsDesc': 'Active Timeout, Page Size, Ports, Custom Remote Prompt, etc.',
  'ext.menu.logLabel': '$(output) Open Local Daemon Log',
  'ext.menu.logOnlineDesc': 'PID {pid} · {windows} window(s) connected',
  'ext.menu.logOfflineDesc': 'Not connected',
  'ext.menu.restartLabel': '$(refresh) Restart Local Singleton Daemon',
  'ext.menu.restartDesc': 'Apply port changes or recover from connection issues',
  'ext.menu.resetLabel': '$(trash) Reset & Clean Up All Local Data (Pre-Uninstall)',
  'ext.menu.resetDesc': 'Stop Daemon, remove CDP shortcuts, clear settings & ~/.antigravity-tg-remote/',

  // Extension: Language Picker
  'ext.lang.title': 'Select Display Language (IDE & Telegram)',
  'ext.lang.placeholder': 'Current: {current} — changes apply immediately without reloading IDE',
  'ext.lang.autoDesc': 'Follow VS Code display language ({resolved})',
  'ext.lang.switched': '🌐 Display language updated to: {label} (IDE & Telegram synced).',

  // Extension: Setup Guide & Step 1 / 2 / 3
  'ext.guide.title': 'Telegram Group & Bot Setup Guide (4 Steps)',
  'ext.guide.botFallback': 'your Bot',
  'ext.guide.detail':
    '1. Disable Group Privacy in @BotFather:\n' +
    '   Send /setprivacy → select {botRef} → choose Disable (otherwise the Bot cannot read regular messages in Topics).\n\n' +
    '2. Create a private Telegram group and enable "Topics":\n' +
    '   Group Settings → Enable Topics (recommended: mute the group and use /notify when you want an alert).\n\n' +
    '3. Add {botRef} to the group and promote it to Admin:\n' +
    '   Enable at least "Manage Topics" so the Bot can create, rename, and delete conversation Topics.\n\n' +
    '4. Open the Topic you want as your #Control Lobby (e.g. General or a dedicated Topic):\n' +
    '   Send /bind_lobby to get a 6-digit code, then return to IDE → Step 2 to verify!',

  'ext.step1.title': 'Step 1/3: Set Telegram Bot Token',
  'ext.step1.promptExisting': 'Enter a new Bot Token (leave empty and press Enter to keep current token)',
  'ext.step1.promptNew': 'Enter Bot Token from @BotFather (ensure /setprivacy is disabled and Topics enabled)',
  'ext.step1.emptyWarn': 'No Bot Token entered.',
  'ext.step1.progress': 'Verifying Bot Token and starting Bot...',
  'ext.step1.success':
    '✅ Bot @{username} is online! Make sure Topics are enabled, the Bot is an Admin (Manage Topics), and @BotFather /setprivacy is Disabled, then run /bind_lobby in your Lobby and click Step 2.',
  'ext.step1.btnGuide': 'View Group Setup Guide',
  'ext.step1.fail': '❌ Bot Token verification failed: {err}',

  'ext.step2.needStep1': 'Please complete "Step 1: Set Bot Token" first.',
  'ext.step2.btnGoStep1': 'Go to Step 1',
  'ext.step2.title': 'Step 2/3: Bind Control Lobby & Account',
  'ext.step2.placeholder': 'Choose binding method',
  'ext.step2.optCodeLabel': '$(key) Enter 6-digit /bind_lobby code (Recommended)',
  'ext.step2.optCodePending': '🟢 Pending verification code detected',
  'ext.step2.optCodeHint': 'Run /bind_lobby in your Telegram Lobby first',
  'ext.step2.optGuideLabel': '$(book) View Telegram Group & Bot Setup Guide',
  'ext.step2.optGuideDesc': 'Enable Topics, promote Bot to Admin (Manage Topics), disable /setprivacy',
  'ext.step2.optManualLabel': '$(edit) Enter Chat ID / Username / User ID manually',
  'ext.step2.optManualDesc': 'Use values returned by /whoami in Telegram',
  'ext.step2.codeTitle': 'Enter /bind_lobby Verification Code',
  'ext.step2.codePrompt': 'Enter the 6-digit code returned by /bind_lobby in your Telegram #Control Lobby',
  'ext.step2.codePlaceholder': 'e.g. 482910',
  'ext.step2.verifying': 'Verifying and completing Lobby binding...',
  'ext.step2.bindFail': '❌ Binding failed: {err}',
  'ext.step2.bindOkAskStep3':
    '✅ Bound! Group "{group}" Lobby Topic {lobby} is active. Continue to "Step 3: CDP Remote Input Setup"?',
  'ext.step2.btnGoStep3Rec': 'Go to Step 3 (Recommended)',
  'ext.step2.btnLater': 'Later',
  'ext.step2.bindOkCdpReady': '✅ Bound! Group "{group}" Lobby Topic {lobby} is active (CDP ready).',
  'ext.step2.manual1Title': 'Step 2 (1/3): Supergroup Chat ID',
  'ext.step2.manual1Prompt': 'Paste the Chat ID from /whoami (usually starts with -100)',
  'ext.step2.manual2Title': 'Step 2 (2/3): Your Telegram Username',
  'ext.step2.manual2Prompt': 'Username to @mention when Notify-Once triggers (without @)',
  'ext.step2.manual3Title': 'Step 2 (3/3): Your Numeric User ID (Authorization Whitelist)',
  'ext.step2.manual3Prompt': 'Paste the User ID from /whoami',
  'ext.step2.manualSaved': '✅ Settings saved! Continue to "Step 3: Remote Input Mode (CDP)"?',
  'ext.step2.btnGoStep3': 'Go to Step 3',

  'ext.step3.relaunchConfirm':
    '{reason}\nRelaunch Antigravity IDE in CDP mode now? (Closes cleanly and reopens current workspaces; unsaved files will prompt to save.)',
  'ext.step3.btnRelaunchNow': '🔄 Relaunch in CDP Mode Now',
  'ext.step3.btnRelaunchLater': 'Relaunch Manually Later',
  'ext.step3.relaunchFail': '❌ Failed to schedule relaunch: {err}',
  'ext.step3.title': 'Step 3/3: Remote Input Mode (CDP Setup)',
  'ext.step3.optEnableLabel': '$(zap) Enable CDP Mode (Strongly Recommended)',
  'ext.step3.optEnableReady': '🟢 Ready (127.0.0.1:{port})',
  'ext.step3.optEnableShortcut': 'Creates standalone "{name}" shortcut without modifying original',
  'ext.step3.optEnableDetail':
    'Benefits: works on cold start, lock screen, and /new_topic without touching clipboard; enables remote approvals, /model, /agent_cmd, /undo, and exact sidebar projects. Localhost 127.0.0.1 only.',
  'ext.step3.optDisableLabel': '$(clippy) Disable CDP (Built-in Clipboard Mode Only)',
  'ext.step3.optDisableCurrent': '✅ Currently disabled',
  'ext.step3.optDisableHint': 'No launch flags needed',
  'ext.step3.optDisableDetail':
    'Limits: requires clicking the chat input box once after IDE restart; cannot use CDP approvals, /model, /agent_cmd, or /undo.',
  'ext.step3.optRelaunchLabel': '$(sync) Relaunch Antigravity IDE in CDP Mode Now',
  'ext.step3.optRelaunchDesc': 'Reopen current workspaces with --remote-debugging-port={port}',
  'ext.step3.optRelaunchDetail': 'Local Daemon automatically relaunches IDE once it exits.',
  'ext.step3.optRemoveLabel': '$(trash) Remove Standalone "{name}" Shortcut(s)',
  'ext.step3.optRemoveDesc': 'Found {count} shortcut(s) created by this extension',
  'ext.step3.statusReady': 'Status: ⚡ CDP Connected (127.0.0.1:{port})',
  'ext.step3.statusDisabled': 'Status: 📋 CDP Disabled (Clipboard mode)',
  'ext.step3.statusNotStarted': 'Status: ⚪ Not launched with CDP (Port {port})',
  'ext.step3.disabledDone': 'CDP disabled. Built-in clipboard mode will be used.',
  'ext.step3.removedDone': '🗑️ Removed {count} standalone CDP shortcut(s) (original shortcuts untouched).',
  'ext.step3.removedNone': 'No removable CDP shortcuts found.',
  'ext.step3.relaunchReason': 'IDE will relaunch with CDP port {port}.',
  'ext.step3.placeTitle': 'Create Standalone CDP Shortcut "{name}" (Original Untouched)',
  'ext.step3.placePlaceholder': 'Choose where to place the shortcut',
  'ext.step3.macDesktopLabel': '$(desktop-download) Create Desktop Launcher "{name}.command"',
  'ext.step3.macDesktopDesc': '~/Desktop (original App untouched)',
  'ext.step3.macSkipLabel': '$(debug-restart) Skip shortcut (enable & ask to relaunch only)',
  'ext.step3.menuWin': 'Start Menu',
  'ext.step3.menuLinux': 'Application Menu (pinnable to Dock)',
  'ext.step3.menuDesc': 'Standalone "{name}", original untouched',
  'ext.step3.desktopLabel': '$(desktop-download) Desktop',
  'ext.step3.desktopDesc': 'Create standalone "{name}" icon on Desktop',
  'ext.step3.bothLabel': '$(layers) Both ({combo})',
  'ext.step3.bothWin': 'Start Menu + Desktop',
  'ext.step3.bothLinux': 'Application Menu + Desktop',
  'ext.step3.bothDesc': 'Launch easily from either menu or desktop',
  'ext.step3.skipLabel': '$(debug-restart) Skip shortcut for now (launch manually or relaunch once)',
  'ext.step3.enabledSummary': '✅ CDP mode enabled (127.0.0.1:{port}).',
  'ext.step3.shortcutFail': '❌ Failed to create shortcut: {err}',
  'ext.step3.shortcutCreated': '✅ Created standalone shortcut "{name}" ({paths}).',
  'ext.step3.alreadyReachable': '{summary} CDP is already active — no relaunch needed!',

  // Extension: Connection Test
  'ext.test.progress': 'Testing Telegram Bot connection...',
  'ext.test.forumOn': 'Forum Topics enabled',
  'ext.test.forumOff': '⚠️ Forum Topics NOT enabled',
  'ext.test.chatPart': ' | Group: {title} ({forum})',
  'ext.test.unboundPart': ' (Supergroup not bound yet — run /bind_lobby in your group)',
  'ext.test.ok': '✅ Telegram connected: @{username}{chatPart}',
  'ext.test.fail': '❌ Telegram connection failed: {err}',

  // Extension: Reset Local Data
  'ext.reset.confirmTitle': 'Reset and clean up all Agy-TGR local data? (For pre-uninstall)',
  'ext.reset.shortcutLine': '\n• Remove {count} standalone CDP shortcut(s) ({name})',
  'ext.reset.detail':
    'This will:\n' +
    '• Stop the local singleton Daemon and disconnect remote sync{shortcutLine}\n' +
    '• Delete the Telegram Bot Token from SecretStorage and reset all agyTgRemote.* settings\n' +
    '• Delete local state directory: {homeDir} (config.json, sync_map.json, daemon.log)\n\n' +
    'Your Antigravity conversations and Telegram group history will NOT be deleted.',
  'ext.reset.btnConfirm': 'Confirm Full Cleanup',
  'ext.reset.progress': 'Cleaning up Agy-TGR local data and shortcuts...',
  'ext.reset.stepDaemon': 'Daemon stopped',
  'ext.reset.stepDaemonSkip': 'Daemon stop skipped',
  'ext.reset.stepShortcuts': 'Removed {count} CDP shortcut(s)',
  'ext.reset.stepToken': 'Bot Token cleared',
  'ext.reset.stepSettings': 'Settings reset',
  'ext.reset.stepDir': 'Local data directory deleted',
  'ext.reset.dirFail': '⚠️ Could not fully delete directory {homeDir}: {err}',
  'ext.reset.done':
    '✅ Local data cleanup complete ({summary})! You can safely uninstall the extension now. To use it again later, reload the window or click "Restart Local Singleton Daemon".',

  // Extension: IdeBridge / CDP Errors
  'cdp.disabled': 'CDP mode is not enabled',
  'cdp.noChatWindow': 'Antigravity chat window not found (ensure IDE was launched with CDP)',
  'cdp.slashRequiresCdp': 'Native / commands require CDP mode (enable CDP in Step 3)',
  'cdp.slashInjectFailed': 'Failed to inject native slash command',
  'cdp.interactionMissing': 'CDP interaction adapter unavailable or invalid arguments',
  'cdp.modelRequiresCdp': 'Model switching requires CDP mode',
  'cdp.slashListRequiresCdp': 'Native / command list requires CDP mode',
  'cdp.undoRequiresCdp': 'Cross-turn undo (/undo) requires CDP mode',
  'cdp.approval.noChatUi': 'Antigravity chat UI not found in target window',
  'cdp.approval.cardClosed': 'Confirmation card is closed or no longer visible in window',
  'cdp.model.noBtn': 'Model selector button not found',
  'cdp.model.expiredIdx': 'Model index expired. Please run /model again',
  'cdp.model.noSubOpt': 'Sub-option "{label}" not found',
  'cdp.model.clickFail': 'Unable to click target model item',
  'cdp.slash.noInput': 'Chat input box not found',
  'cdp.slash.hasDraft': 'Unsent draft detected in IDE input box — paused to avoid overwriting',
  'cdp.slash.focusFail': 'Unable to focus chat input box',
  'cdp.undo.noCheckpoints': 'No undo checkpoints available in this conversation',
  'cdp.undo.notFound': 'Matching undo checkpoint not found (conversation may have changed). Please run /undo again',
  'cdp.undo.btnDisabled': 'This undo checkpoint is currently disabled',
  'cdp.undo.targetMissing': 'Target undo checkpoint not found',
  'cdp.undo.noModal': 'Clicked Undo button, but confirmation modal did not appear',
  'cdp.undo.emptyPrompt': '(no text)',
  'cdp.undo.previewModalFail': 'Unable to open Undo preview dialog',
  'cdp.undo.confirmModalFail': 'Unable to open Confirm Undo dialog',
  'cdp.undo.checkboxFail': 'Could not safely toggle "Revert file changes" — cancelled to protect files',
  'cdp.undo.noConfirmBtn': 'Confirm button not found',
  'cdp.undo.confirmTimeout': 'Clicked Confirm, but confirmation dialog did not close in time',
  'cdp.shortcut.noDesktop':
    'Desktop folder not found (checked ~/.config/user-dirs.dirs, xdg-user-dir DESKTOP, ~/Desktop)',
  'cdp.shortcut.menuOnlyNoDesktop':
    'Created menu shortcut ({paths}), but Desktop folder was not found. Please select Application Menu instead.',
  'cdp.shortcut.noneCreated': 'No shortcut files were created',

  // Daemon: Probe & Mention
  'probe.noToken': 'Bot Token is not configured',
  'probe.chatReadFail': 'Bot Token is valid (@{username}), but could not read group {chatId}: {detail}',
  'mention.fallback': '🔔 Ping',

  // Daemon: SyncWatcher
  'watcher.idleTimeout':
    '💤 Inactivity timeout reached — automatically switched back to <b>IDLE</b> quiet mode (send a message or <code>/sync</code> to wake).',
  'watcher.toolRunning': '⚙️ Running: {tools}',

  // Bot: Command Menu Descriptions
  'bot.cmd.link_topic': '[Lobby] Link an existing local conversation as a Topic',
  'bot.cmd.new_topic': '[Lobby] Start a new conversation in a project',
  'bot.cmd.alias': '[Lobby] Set or reset a project alias',
  'bot.cmd.list': '[Lobby] View sync status of all Topics',
  'bot.cmd.status': '[Lobby] View local Daemon & IDE status',
  'bot.cmd.sync': '[Topic] Sync latest messages & enter ACTIVE',
  'bot.cmd.model': '[Topic] Switch model and thinking effort',
  'bot.cmd.agent_cmd': '[Topic] Pick a native Antigravity / command',
  'bot.cmd.remote_mode': '[Topic] Insert remote / desktop mode notice prompt',
  'bot.cmd.notify': '[Topic] Toggle Notify-Once alert tag',
  'bot.cmd.diff': '[Topic] View latest turn changes & Accept/Reject',
  'bot.cmd.undo': '[Topic] Revert conversation & file changes to a checkpoint',
  'bot.cmd.stop': '[Topic] Interrupt running Agent',
  'bot.cmd.idle': '[Topic] Switch back to IDLE quiet mode',
  'bot.cmd.unlink_topic': '[Topic] Unbind & delete this Topic (keeps local chat)',
  'bot.cmd.delete_topic': '[Topic] Permanently delete or archive chat & Topic',
  'bot.cmd.lang': '[Setup] Switch display language (IDE & Telegram)',
  'bot.cmd.bind_lobby': '[Setup] Bind current Topic as #Control Lobby',
  'bot.cmd.whoami': '[Setup] Show Chat ID, Topic ID, and User ID',
  'bot.cmd.help': 'Show command guide',
  'bot.cmd.unboundWhoami': 'Show current group Chat ID, Topic ID, and User ID',
  'bot.cmd.unboundBind': 'Bind current Topic as #Control Lobby (generate code)',

  // Bot: Lobby / Topic Guards & Setup
  'bot.guard.lobbyOnly': '⚠️ This command can only be used in <b>#Control Lobby</b>, not inside a conversation Topic.',
  'bot.guard.topicOnly': '⚠️ This command can only be used inside a <b>bound conversation Topic</b>, not in #Control Lobby.',
  'bot.guard.topicUnbound':
    '⚠️ This Topic is not bound to any Antigravity conversation (use <code>/link_topic</code> or <code>/new_topic</code> in #Control Lobby).',
  'bot.bind.noPending':
    'No pending bind request found (or expired after 5 min). Please run /bind_lobby in your Telegram Lobby first.',
  'bot.bind.badCode': 'Invalid 6-digit verification code. Please check the code returned by /bind_lobby in Telegram.',
  'bot.bind.complete':
    '✅ <b>Binding Complete!</b>\n' +
    '• Group: {group}\n' +
    '• Control Lobby Topic: <code>{lobby}</code>\n' +
    '• Authorized User: {user} (<code>{userId}</code>)\n\n' +
    'You can now use <code>/link_topic</code>, <code>/new_topic</code>, <code>/list</code>, and <code>/status</code> here!',
  'bot.whoami.body':
    '<b>Identity & Chat Info</b>\n' +
    '• Chat ID: <code>{chatId}</code>\n' +
    '• Topic ID: <code>{topicId}</code>\n' +
    '• User ID: <code>{userId}</code>\n' +
    '• Username: {username}',
  'bot.bind.needForum':
    '⚠️ Please run <code>/bind_lobby</code> inside a <b>Supergroup with Forum Topics enabled</b>.',
  'bot.bind.warnNotAdmin':
    '\n\n⚠️ <b>Bot is not a group administrator yet</b>:\n' +
    'Please promote the Bot to Admin and enable <b>Manage Topics</b>, otherwise it cannot create, rename, or delete Topics.',
  'bot.bind.warnNoManageTopics':
    '\n\n⚠️ <b>Bot is missing the "Manage Topics" permission</b>:\n' +
    'Please enable <b>Manage Topics</b> in the group administrator settings so the Bot can create, rename, and delete Topics.',
  'bot.bind.codeReply':
    '🔐 <b>Control Lobby Verification Code:</b> <code>{code}</code> (valid for 5 min)\n\n' +
    '• Chat ID: <code>{chatId}</code>\n' +
    '• Lobby Topic ID: <code>{lobby}</code>\n' +
    '• User ID: <code>{userId}</code>\n' +
    '• Username: {username}{permWarning}\n\n' +
    'Return to Antigravity IDE, click <b>Agy-TGR → Step 2: Bind Control Lobby</b> in the status bar, and enter the 6-digit code above!',

  // Bot: /help
  'bot.help.body':
    '<b>Antigravity-Telegram-Remote (Agy-TGR) Commands</b>\n\n' +
    '<b>📌 #Control Lobby Only</b>\n' +
    '• <code>/link_topic</code> — Pick an existing local conversation to link as a Topic\n' +
    '• <code>/new_topic</code> — Pick a project to start a brand-new conversation\n' +
    '• <code>/alias</code> — Pick a project to set or reset a short alias\n' +
    '• <code>/list</code> — View sync status of all Topics\n' +
    '• <code>/status</code> — View local Daemon & IDE connection status\n\n' +
    '<b>💬 Conversation Topic Only</b>\n' +
    '• Send text / photo — Forward to the conversation & enter ACTIVE\n' +
    '• <code>/sync</code> — Sync latest turns & enter ACTIVE\n' +
    '• <code>/model</code> — Switch active model & thinking effort interactively\n' +
    '• <code>/agent_cmd</code> — Pick a native Antigravity / command (e.g. /btw, /compact)\n' +
    '• <code>/remote_mode</code> — Insert remote / desktop mode notice prompt for Agent\n' +
    '• <code>/notify</code> — Toggle Notify-Once (synced with IDE status bar)\n' +
    '• <code>/diff</code> — View latest turn file changes with Accept/Reject buttons\n' +
    '• <code>/undo</code> — Revert conversation & file changes to a checkpoint (with preview)\n' +
    '• <code>/stop</code> — Interrupt running Agent\n' +
    '• <code>/idle</code> — Switch back to IDLE quiet mode\n' +
    '• <code>/unlink_topic</code> — Unbind & delete this Topic (keeps local chat)\n' +
    '• <code>/delete_topic</code> — Permanently delete or archive local chat & Topic\n\n' +
    '<b>⚙️ General Setup</b>\n' +
    '• <code>/lang</code> — Switch display language (IDE & Telegram synced)\n' +
    '• <code>/bind_lobby</code> — Bind / switch #Control Lobby\n' +
    '• <code>/whoami</code> — Show Chat ID / Topic ID / User ID',

  // Bot: /lang
  'bot.lang.title': '🌐 <b>Display Language Settings</b>',
  'bot.lang.body':
    '🌐 <b>Display Language Settings</b>\n' +
    'Current setting: <b>{setting}</b> (active: <b>{active}</b>)\n\n' +
    'Changes apply immediately to both Telegram and Antigravity IDE:',
  'bot.lang.updatedToast': 'Language switched to {label}',
  'bot.lang.updatedMsg':
    '✅ <b>Display language updated to {label}</b>\n' +
    '<i>Synced to both Telegram and Antigravity IDE. (If Telegram\'s "/" menu hasn\'t refreshed yet, exit and re-enter the group.)</i>',

  // Bot: /status & /list
  'bot.status.noWorkspace': '(no workspace)',
  'bot.status.noLsCreds': '⚠️ No LS creds',
  'bot.status.noWindows': '  (no connected Antigravity IDE windows)',
  'bot.status.body':
    '<b>🖥️ Agy-TGR Status</b>\n' +
    '• Daemon PID: <code>{pid}</code> (127.0.0.1:{port})\n' +
    '• Uptime: <code>{uptime}s</code>\n' +
    '• Bot: @{bot} ({botState})\n' +
    '• Global Notify-Once: {notify}\n' +
    '• Topics: <b>{active}</b> ACTIVE / {total} total\n' +
    '• Connected IDE Windows ({count}):\n{windows}',
  'bot.list.empty':
    'No conversation Topics bound yet. Use <code>/link_topic</code> or <code>/new_topic</code> in this Lobby.',
  'bot.list.remainMin': ' ({mins}m left)',
  'bot.list.header': '<b>📋 Synced Conversations ({count})</b>\n\n{lines}',

  // Bot: Relative Time
  'bot.time.unknown': 'unknown',
  'bot.time.justNow': 'just now',
  'bot.time.minsAgo': '{n}m ago',
  'bot.time.hoursAgo': '{n}h ago',
  'bot.time.daysAgo': '{n}d ago',

  // Bot: Workspace Warning & Open Workspace
  'bot.ws.btnOpen': '📂 Open Project in New IDE Window',
  'bot.ws.defaultNote':
    'The Agent still executes in the original workspace path, but window-dependent actions (like Accept/Reject) may be limited. Open the project window first before editing files.',
  'bot.ws.newTopicNote':
    'Tip: Click the button above to open the project window before sending your first prompt so turn-1 edits & approvals work smoothly.',
  'bot.ws.warnCard':
    '⚠️ <b>Target project is not open in any IDE window</b>\n' +
    '• Workspace: <code>{path}</code>\n' +
    '<i>{note}</i>',
  'bot.ws.btnExpired': 'This button has expired, please retry',
  'bot.ws.openingToast': 'Opening {project} in a new window...',
  'bot.ws.openedMsg':
    '📂 Opening project <b>{project}</b> (<code>{path}</code>) in a new Antigravity IDE window. It will connect automatically once loaded.',
  'bot.ws.openFailToast': 'Failed to open: {err}',

  // Bot: /link_topic
  'bot.link.filterNote': ' · Filter: <code>{filter}</code>',
  'bot.link.header':
    '<b>🔗 Select a Local Conversation to Link</b>\n' +
    '<i>Sorted by recent activity · Page {page}/{totalPages} ({total} unbound){filterNote}</i>\n\n' +
    '{lines}\n\n' +
    'Tap a number below to create a Topic:',
  'bot.link.fetchFail':
    '❌ Failed to list local conversations (make sure an Antigravity IDE window is open):\n<code>{err}</code>',
  'bot.link.emptyFilter': 'No unbound local conversations matched "<code>{filter}</code>".',
  'bot.link.emptyAll': 'All recent local conversations are already linked to Topics! (Check with <code>/list</code>)',
  'bot.link.expired': 'This list has expired. Please run /link_topic again.',
  'bot.link.alreadyBound': 'This conversation is already bound to Topic {topicId}',
  'bot.link.creatingToast': 'Creating Topic: {name}',
  'bot.link.welcome':
    '✅ Bound local conversation <b>[{project}] {title}</b>\n' +
    '• Conversation ID: <code>{convId}</code>\n' +
    '• State: 💤 <b>IDLE</b> (quiet by default)\n\n' +
    'Send <code>/sync</code> to sync recent messages & enter ACTIVE, or send a message directly!',
  'bot.link.latestSnapshot': '🔄 <b>Latest Turn Snapshot</b>',
  'bot.link.lobbyCreated': '✅ Created Topic: <b>{name}</b> (ID: <code>{topicId}</code>)',

  // Bot: /new_topic
  'bot.new.noProjects':
    'No known projects yet. Run <code>/link_topic</code> once in this Lobby (or open a workspace in IDE), then try <code>/new_topic</code>.',
  'bot.new.defaultProjWarn': '⚠️ (uses default project)',
  'bot.new.header': '<b>➕ Select a Project for the New Conversation</b>\n\n{lines}\n\nTap a number below to continue:',
  'bot.new.expired': 'Project list expired. Please run /new_topic again.',
  'bot.new.pickedToast': 'Selected {project}',
  'bot.new.enterPrompt':
    'Selected project <b>{project}</b>.\nPlease send the <b>initial prompt for the new conversation</b> (valid for 5 min):',
  'bot.new.creating': '⏳ Creating new conversation in <b>{project}</b>...',
  'bot.new.noConvId': 'CreateConversation did not return conversation.id',
  'bot.new.topicWelcome':
    '🚀 New conversation created & <b>ACTIVE</b> ({mins} min)\n' +
    '• Project: <b>{project}</b>\n' +
    '• Conversation ID: <code>{convId}</code>\n' +
    '• Initial prompt: <blockquote>{prompt}</blockquote>',
  'bot.new.lobbyCreated': '✅ Created new conversation & Topic in <b>{project}</b>: <b>{name}</b>',
  'bot.new.createFail': '❌ Failed to create conversation: <code>{err}</code>',

  // Bot: /alias
  'bot.alias.noProjects':
    'No known projects yet. Run <code>/link_topic</code> once or open a workspace in IDE first.',
  'bot.alias.notFound': 'Project "<code>{query}</code>" not found. Run <code>/alias</code> to see the list.',
  'bot.alias.origLabel': ' (original: {name})',
  'bot.alias.header':
    '<b>🏷️ Set Project Alias</b>\n\n{lines}\n\nTap a number below to rename (or reset to original name):',
  'bot.alias.expired': 'Project list expired. Please run /alias again.',
  'bot.alias.currentAlias': ' (current alias: <b>{alias}</b>)',
  'bot.alias.enterAlias':
    'Selected project <b>{original}</b>{current}.\nEnter a new alias (send <code>-</code> or <code>reset</code> to restore original name, valid for 5 min):',
  'bot.alias.renamedTopics': '\n• Updated <b>{count}</b> bound Topic title(s).',
  'bot.alias.restored': '✅ Restored project name to <b>{original}</b>.{note}',
  'bot.alias.updated': '✅ Set alias of <code>{original}</code> to <b>{alias}</b>!{note}',

  // Bot: /sync, /notify, /idle, /stop, /unlink_topic
  'bot.sync.badCount': '⚠️ Please enter a valid turn count, e.g. <code>/sync</code> or <code>/sync 3</code> (max 10).',
  'bot.sync.empty': '💬 Entered <b>ACTIVE</b> sync mode ({mins} min). No messages in this conversation yet.',
  'bot.sync.turnHeader': '🔄 <b>Synced Turn ({idx}/{total})</b>',
  'bot.sync.hostLabel': '💻 <b>You (Desktop):</b>',
  'bot.sync.tgLabel': '📱 <b>You:</b>',
  'bot.notify.on': '🔔 <b>Notify-Once ON</b> (synced with IDE status bar). Next Agent reply will @tag you.',
  'bot.notify.off': '🔕 <b>Notify-Once OFF</b> (synced with IDE status bar).',
  'bot.idle.done': '💤 Switched to <b>IDLE</b> quiet mode. Send a message or <code>/sync</code> to wake again.',
  'bot.stop.done': '🛑 Sent interrupt signal to Antigravity Agent.',
  'bot.stop.fail': '❌ Interrupt failed: <code>{err}</code>',
  'bot.unlink.notBound': 'Topic <code>{topicId}</code> is not bound to any conversation.',
  'bot.unlink.keptTopic':
    '🔓 Unbound <b>[{project}] {title}</b> (local conversation kept; Bot lacks permission to auto-delete this Topic — you may delete it manually).',

  // Bot: /delete_topic
  'bot.del.runningGuard':
    '⚠️ The Agent is still running in this conversation.\nPlease run <code>/stop</code> first, then run <code>/delete_topic</code>.',
  'bot.del.btnPerm': '🗑️ Delete Permanently (Local + Topic)',
  'bot.del.btnArch': '📦 Archive Instead (Archive + Delete Topic)',
  'bot.del.confirmCard':
    '⚠️ <b>Confirm deleting local conversation & this Topic?</b>\n' +
    '• Project: <b>[{project}]</b>\n' +
    '• Chat: <b>{title}</b>\n' +
    '• ID: <code>{convId}</code>\n\n' +
    '<i>"Delete Permanently" cannot be undone. Choose "Archive" to hide it from lists while keeping the transcript. (Valid for 60s)</i>',
  'bot.del.expired': 'This deletion confirmation has expired or was already handled.',
  'bot.del.cancelledToast': 'Deletion cancelled',
  'bot.del.cancelledMsg': '❌ Deletion cancelled (local conversation and Topic were kept).',
  'bot.del.timeoutToast': '60s confirmation expired. Please run /delete_topic again.',
  'bot.del.timeoutMsg': '⌛ Deletion confirmation timed out. Run <code>/delete_topic</code> again if needed.',
  'bot.del.runningToast': 'Conversation is still running; please /stop first.',
  'bot.del.permToast': '🗑️ Permanently deleted local chat & Topic',
  'bot.del.archToast': '📦 Archived local chat & deleted Topic',
  'bot.del.permKeptTopic':
    '🗑️ Permanently deleted <b>[{project}] {title}</b> (Bot lacks permission to auto-delete this Topic — you may delete it manually).',
  'bot.del.archKeptTopic':
    '📦 Archived <b>[{project}] {title}</b> (Bot lacks permission to auto-delete this Topic — you may delete it manually).',
  'bot.del.lobbyPerm': '🗑️ Permanently deleted chat & Topic: <b>{label}</b> (<code>{shortId}</code>)',
  'bot.del.lobbyArch': '📦 Archived chat & deleted Topic: <b>{label}</b> (<code>{shortId}</code>)',

  // Bot: Prompt & Photo Forwarding
  'bot.prompt.missedTurns':
    'ℹ️ <b>{count}</b> turn(s) were added on desktop while IDLE (run <code>/sync</code> to review).',
  'bot.prompt.unverified':
    '⚠️ Sent to IDE, but conversation did not enter running state yet (<code>{detail}</code>).\nMake sure the Antigravity chat panel is open or check <code>daemon.log</code>.',
  'bot.prompt.ack': '⏳ Sent to Antigravity IDE, waiting for Agent reply...',
  'bot.prompt.sendFail': '❌ Failed to send to Antigravity IDE: <code>{err}</code>',
  'bot.photo.withCaption': '[Telegram Photo] Please read the image file with read_file first: {path}\n\nUser caption: {caption}',
  'bot.photo.noCaption': '[Telegram Photo] Please read the image file with read_file and respond: {path}',
  'bot.photo.ack': '🖼️ Photo downloaded locally and sent to conversation',
  'bot.photo.fail': '❌ Failed to receive photo: <code>{err}</code>',
  'bot.reply.truncated': '\n\n…(content too long — full reply attached below)',
  'bot.reply.docCaption': '📄 Full Agent Reply (.md)',

  // Bot: /diff & Review Cards
  'bot.diff.noChanges': '✅ No workspace files were modified in the latest turn.',
  'bot.diff.header': '<b>📝 Latest Turn Changes</b> ({count} files · <code>{delta}</code>)',
  'bot.diff.acceptedBadge': '\n\n✅ <b>Changes accepted (Accept All)</b>',
  'bot.diff.rejectedBadge': '\n\n❌ <b>Changes reverted (Reject All)</b>',
  'bot.diff.desktopBadge': '\n\n💻 <b>Handled on desktop</b>',
  'bot.diff.btnDownload': '📄 Download Turn Diff',
  'bot.diff.cacheExpired': 'Card cache expired. Run /diff to reload.',
  'bot.diff.noDiffContent': 'No diff content available for download.',
  'bot.diff.sendingToast': 'Sending diff file...',
  'bot.diff.docCaption': '📄 Latest Turn Code Changes ({count} files)',
  'bot.diff.noTopic': 'Corresponding Topic not found.',
  'bot.diff.alreadyAccepted': 'accepted',
  'bot.diff.alreadyRejected': 'reverted',
  'bot.diff.alreadyHandled': 'Already handled ({label}); skipping.',
  'bot.diff.acceptToast': '✅ Triggered IDE Accept All',
  'bot.diff.rejectToast': '❌ Triggered IDE Reject All',

  // Bot: Native Approval & Question Interaction Cards
  'bot.ia.desktopDone': '💻 <b>Handled on desktop</b>',
  'bot.ia.nextStep': '✅ <b>Moved to next step</b>',
  'bot.ia.titleApproval': '🔐 <b>Permission Approval Required</b>',
  'bot.ia.titleQuestion': '❓ <b>Agent Question</b>{multi}',
  'bot.ia.multiSuffix': ' (multi-select)',
  'bot.ia.titleConfirm': '⚡ <b>Confirmation Required</b>',
  'bot.ia.writeInNote': ' <i>(with note)</i>',
  'bot.ia.btnWriteIn': '✍️ Pick {badge} + Note',
  'bot.ia.btnConfirmDefault': 'Confirm',
  'bot.ia.expired': 'This confirmation card has expired or was already handled.',
  'bot.ia.cancelWiToast': 'Text input cancelled',
  'bot.ia.cancelWiMsg': 'Cancelled note input. You can still tap any button on the card above.',
  'bot.ia.alreadyResolved': 'This confirmation card was already handled.',
  'bot.ia.noBinding': 'Bound conversation not found.',
  'bot.ia.noWriteInOpt': 'No write-in option found.',
  'bot.ia.writeInToast': 'Type your note for the Agent',
  'bot.ia.btnCancelInput': '❌ Cancel Input',
  'bot.ia.writeInPrompt':
    '✍️ Selected <b>{badge}. {label}</b>.\nSend your note for the Agent now (valid for 5 min):',
  'bot.ia.skippedLabel': '⏭️ <b>Skipped</b>',
  'bot.ia.skippedToast': '⏭️ Triggered Skip',
  'bot.ia.badOption': 'Option not found.',
  'bot.ia.selectedLabel': '✅ <b>Selected: {badge}. {label}</b>',
  'bot.ia.selectedToast': '✅ Submitted option {badge}',
  'bot.ia.multiLabel': '✅ <b>Submitted:</b> {labels}',
  'bot.ia.subLabel': '✅ <b>Submitted ({label})</b>',
  'bot.ia.multiToast': '✅ Submitted multi-select',
  'bot.ia.confirmLabel': '✅ <b>Confirmed ({label})</b>',
  'bot.ia.confirmToast': '✅ Confirmed',
  'bot.ia.respondFail': 'Action failed: {detail}',
  'bot.ia.closedFallback': 'IDE interaction widget already closed',
  'bot.ia.cardClosed': '⚠️ That confirmation card is already completed or closed.',
  'bot.ia.writeInFail': '❌ Failed to submit note: <code>{err}</code>',
  'bot.ia.writeInDoneLabel': '✅ <b>Selected: {badge}. {label}</b>\n<i>Note: {preview}</i>',
  'bot.ia.writeInAck': '⏳ Response sent, waiting for Agent to continue...',

  // Bot: /model
  'bot.model.step1':
    '<b>🤖 Switch Model (Step 1/2: Choose Model)</b>\n' +
    'Current model: <code>{current}</code>\n\n' +
    '{lines}\n\n' +
    'Tap a number to select a model:',
  'bot.model.fetchFail': '❌ Failed to read model list: <code>{err}</code>',
  'bot.model.unavailable': '⚠️ {err}',
  'bot.model.unavailableDefault': 'Unable to fetch models (ensure CDP mode is enabled and chat panel is open).',
  'bot.model.expired': 'Model menu expired. Please run /model again.',
  'bot.model.invalidOpt': 'Invalid option. Please run /model again.',
  'bot.model.btnBack': '⬅️ Back to Models',
  'bot.model.effortDefault': 'Thinking Effort',
  'bot.model.step2':
    '<b>🧠 Switch Model (Step 2/2: Choose {subTitle})</b>\n' +
    'Model: <b>{model}</b>\n' +
    'Current: <code>{current}</code>\n\n' +
    'Select a supported level:',
  'bot.model.switchFail': 'Switch failed: {err}',
  'bot.model.switchedToast': '✅ Switched to {name}',
  'bot.model.switchedMsg': '✅ <b>Model switched to:</b> <code>{name}</code>',

  // Bot: /agent_cmd
  'bot.acmd.pageHeader':
    '<b>⚡ Choose Native Antigravity / Command</b>\n' +
    '<i>Page {page}/{totalPages} ({total} available)</i>\n\n' +
    '{lines}\n\n' +
    'Tap a number to attach the command to your next prompt:',
  'bot.acmd.fetchFail': '❌ Failed to read native / commands: <code>{err}</code>',
  'bot.acmd.unavailableDefault': 'Unable to fetch native / commands (ensure CDP mode is enabled and chat input is empty).',
  'bot.acmd.cancelToast': 'Cancelled armed command',
  'bot.acmd.cancelMsg': '❌ Cancelled armed slash command. Next message will be sent normally.',
  'bot.acmd.runExpired': 'Armed command expired or already executed.',
  'bot.acmd.runningToast': 'Running /{cmd}...',
  'bot.acmd.sentNow': '⚡ <b>Sent native command <code>/{cmd}</code></b>',
  'bot.acmd.listExpired': 'Command list expired. Please run /agent_cmd again.',
  'bot.acmd.invalidCmd': 'Invalid command. Please run /agent_cmd again.',
  'bot.acmd.btnRunNow': '▶️ Run /{cmd} Without Text',
  'bot.acmd.armedMsg':
    '⚡ <b>Armed native command <code>/{cmd}</code></b>{desc}\n\n' +
    'Send your next prompt now (automatically prefixed with <code>/{cmd}</code>, valid for 5 min), or use the buttons below:',
  'bot.acmd.pickedToast': 'Selected /{cmd}',
  'bot.acmd.unverified':
    '⚠️ Attempted to send <code>/{cmd}</code>, but conversation did not enter running state yet (<code>{detail}</code>).',
  'bot.acmd.ack': '⚡ Sent /{cmd} to Antigravity IDE, waiting for Agent reply...',
  'bot.acmd.sendFail': '❌ Failed to send <code>/{cmd}</code>: <code>{err}</code>',

  // Bot: /remote_mode
  'bot.rmode.defaultRemote':
    '[Remote Mode Notice]\n' +
    'I am currently operating my local Antigravity IDE remotely via Telegram on mobile and am away from my computer:\n' +
    '- Available right now: text discussion, reading/editing code, running terminal commands, tapping approval/question buttons, reviewing diffs & Accept/Reject.\n' +
    '- Not convenient right now: operating browsers or desktop windows outside the IDE, manually restarting IDE or rebuilding/reinstalling extensions (restarting drops this remote link), or performing local GUI/drag actions.\n' +
    '- For items requiring desktop verification or manual GUI/restart steps, please record them as a pending test/todo list instead of asking me to run them right now.',
  'bot.rmode.defaultDesktop':
    '[Operation Mode Update]\n' +
    'I am back at my computer using Antigravity IDE directly. Previous remote operation constraints are lifted — local window operations, extension packaging/reloading, and manual testing are available again.',
  'bot.rmode.userInputHeader': '[User Input]',
  'bot.rmode.btnRemote': '📱 Enter Remote Mode',
  'bot.rmode.btnDesktop': '💻 Back at Desktop',
  'bot.rmode.btnPreview': '👀 Preview Remote Prompt',
  'bot.rmode.sourceCustom': 'Custom (VS Code Setting)',
  'bot.rmode.sourceDefault': 'Built-in Default',
  'bot.rmode.menu':
    '📡 <b>Remote Mode Notice Prompt</b>\n' +
    'Pick a notice to prepend to your next message for the Agent (or send it immediately).\n' +
    '• Remote prompt source: <b>{source}</b>',
  'bot.rmode.cancelledMsg': '❌ Cancelled remote mode prompt. Next message will be sent normally.',
  'bot.rmode.btnApplyRemote': '📱 Arm This Remote Prompt',
  'bot.rmode.btnSwitchDesktop': '💻 Use "Back at Desktop" Instead',
  'bot.rmode.previewMsg':
    '👀 <b>Current Remote Mode Prompt</b>\n' +
    '<blockquote>{text}</blockquote>\n' +
    '<i>(Customize via IDE setting <code>agyTgRemote.remoteModePrompt</code>)</i>',
  'bot.rmode.armedRemoteTitle': '📱 Armed "Remote Mode" Prompt',
  'bot.rmode.armedDesktopTitle': '💻 Armed "Back at Desktop" Prompt',
  'bot.rmode.armedRemoteToast': 'Armed remote mode prompt',
  'bot.rmode.armedDesktopToast': 'Armed desktop mode prompt',
  'bot.rmode.btnSendNow': '▶️ Send Immediately Without Text',
  'bot.rmode.armedBody':
    '<b>{title}</b>\n\n' +
    'Send your next message now (notice will be prepended automatically, valid for 5 min), or tap below to send directly / cancel:',
  'bot.rmode.sendExpired': 'Armed prompt expired or already sent.',
  'bot.rmode.labelRemote': '📱 Remote Mode Notice',
  'bot.rmode.labelDesktop': '💻 Back at Desktop Notice',
  'bot.rmode.sendingToast': 'Sending {label}...',
  'bot.rmode.sentNow': '✅ <b>Sent {label} to Agent</b>',
  'bot.rmode.sendAck': '📡 Sent {label}, waiting for Agent reply...',

  // Bot: /undo
  'bot.undo.runningGuard':
    '⚠️ Agent is currently running — cannot run <code>/undo</code>.\nPlease run <code>/stop</code> first and retry.',
  'bot.undo.loading': '⏳ Reading undo checkpoints from IDE...',
  'bot.undo.fetchFail': '❌ Failed to read undo checkpoints: <code>{err}</code>',
  'bot.undo.unavailableDefault': 'Cross-turn undo (/undo) requires CDP mode (enable CDP in Step 3).',
  'bot.undo.empty': 'ℹ️ No undo checkpoints available in this conversation.',
  'bot.undo.listHeader':
    '<b>⏪ Select a Checkpoint to Revert To</b>\n' +
    '<i>(Most recent first; selecting previews affected files with a 60s confirmation before reverting)</i>\n\n' +
    '{lines}',
  'bot.undo.cancelledList': '❌ Undo cancelled.',
  'bot.undo.cancelledConfirm': '❌ Undo cancelled (conversation and files unchanged).',
  'bot.undo.listExpired': 'Checkpoint list expired. Please run /undo again.',
  'bot.undo.runningToast': 'Agent is running; please /stop first.',
  'bot.undo.previewToast': 'Previewing affected files...',
  'bot.undo.previewLoading': '⏳ Loading affected files for this checkpoint...',
  'bot.undo.previewFail': '❌ Failed to preview checkpoint: <code>{err}</code>',
  'bot.undo.previewFailDefault': 'Could not preview this checkpoint. Please run /undo again.',
  'bot.undo.affectedFiles': '\n<b>Affected files ({count}):</b>\n<pre><code>{files}</code></pre>',
  'bot.undo.noFileChanges': '\n<i>(No workspace file changes after this checkpoint)</i>',
  'bot.undo.btnExecFiles': '⏪ Confirm Undo (Chat + Files)',
  'bot.undo.btnExecChatOnly': '💬 Undo Chat Only (Keep Files)',
  'bot.undo.btnExecSimple': '⏪ Confirm Undo to This Point',
  'bot.undo.confirmCard':
    '⚠️ <b>Confirm reverting to this checkpoint?</b>\n' +
    '• Target message{time}:\n<blockquote>{preview}</blockquote>' +
    '{fileBlock}\n\n' +
    '<i>Messages after this point will be discarded and cannot be undone (valid for 60s).</i>',
  'bot.undo.confirmExpired': 'Undo confirmation expired or already handled.',
  'bot.undo.timeoutToast': '60s confirmation timed out. Please run /undo again.',
  'bot.undo.timeoutMsg': '⌛ Undo confirmation timed out. Run <code>/undo</code> again if needed.',
  'bot.undo.execToast': 'Executing native Undo...',
  'bot.undo.execLoading': '⏳ Reverting in Antigravity IDE, please wait...',
  'bot.undo.execFail': '❌ Undo failed: <code>{err}</code>',
  'bot.undo.modeFiles': 'Chat + file changes reverted',
  'bot.undo.modeChatOnly': 'Chat reverted (files kept)',
  'bot.undo.modeSimple': 'Chat reverted',
  'bot.undo.clearedOk': 'and cleared IDE input box so it will not affect your next message',
  'bot.undo.clearedWarn': '(⚠️ could not auto-clear draft in IDE input box — please check before sending)',
  'bot.undo.doneHeader':
    '✅ <b>Undo Complete ({mode})</b>\n' +
    '<i>Sync cursor realigned, {clearNote}.</i>',
  'bot.undo.restoredCopyHint': '📋 <b>Restored original prompt (tap block to copy & resend):</b>',
  'bot.undo.restoredLongHint':
    '📋 <b>Restored original prompt is long — displayed in full below (tap any block to copy & resend):</b>',
  'bot.undo.restoredPart': '📋 <b>Original prompt ({idx}/{total})</b>\n'
} as const;
