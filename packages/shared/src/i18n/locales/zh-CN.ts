import type { I18nDictionary } from '../types.js';

export const zhCN: I18nDictionary = {
  // Common
  'common.unknown': '未知',
  'common.unknownError': '未知错误',
  'common.cancel': '❌ 取消',
  'common.cancelled': '已取消',
  'common.gotIt': '知道了',
  'common.done': '完成',
  'common.general': 'General',
  'common.notSet': '（未设置）',
  'common.prevPage': '⬅️ 上一页',
  'common.nextPage': '更多 ➡️ ({next}/{total})',
  'common.opFailed': '操作失败：{err}',

  // Locale labels
  'locale.auto': '自动（跟随 IDE 语言）',
  'locale.current': '当前语言：{label}',

  // Extension: Status Bar
  'ext.sb.paused': '$(debug-pause) Agy-TGR (已暂停)',
  'ext.sb.pendingBind': '$(key) Agy-TGR (请输入验证码)',
  'ext.sb.awaitLobby': '$(key) Agy-TGR (请绑定大厅)',
  'ext.sb.notConfigured': '$(gear) Agy-TGR (待配置)',
  'ext.sb.cleaned': '$(circle-slash) Agy-TGR (已清理)',
  'ext.sb.tooltip.cleaned':
    '已完成本地数据与快捷方式清理。现在可以直接卸载扩展；如需重新启用，点击此处重启 Daemon 或重新加载窗口即可。',
  'ext.sb.tooltip.disconnectedReason': '尚未连接到本地 Daemon（{reason}）。点击打开菜单或重启 Daemon。',
  'ext.sb.tooltip.connecting': '正在启动或连接到本地 Daemon...',
  'ext.sb.tooltip.header': 'Antigravity-Telegram-Remote (Agy-TGR) v{version}',
  'ext.sb.tooltip.daemonLine': 'Daemon PID: {pid} (127.0.0.1:{port}) · 已连接窗口: {windows}',
  'ext.sb.tooltip.notifyLine': '单次强制提醒: {state}',
  'ext.sb.tooltip.notifyOn': '🔔 已开启（下一轮回复将 @提醒你）',
  'ext.sb.tooltip.notifyOff': '🔕 关闭',
  'ext.sb.tooltip.topicsLine': 'Topics: {active} ACTIVE / {total} 总计',
  'ext.sb.tooltip.botPaused': '远程服务: ⏸️ 已手动暂停（Bot 轮询与监听均已停止；点击菜单可恢复）',
  'ext.sb.tooltip.botPolling': 'Telegram Bot: 🟢 轮询中 (@{username}) · 大厅 Topic: {lobby}',
  'ext.sb.tooltip.botStep2': 'Telegram Bot: 🟡 已上线 (@{username})，支持 /whoami 与 /bind_lobby（请完成 Step 2）',
  'ext.sb.tooltip.botTokenErr': 'Telegram Bot: 🟡 已配置 Token（连接中或异常，请查看 Daemon 日志）',
  'ext.sb.tooltip.botUnset': 'Telegram Bot: ⚪ 尚未配置（点击开启 Step 1 设置 Bot Token）',
  'ext.sb.tooltip.cdpDisabled': '远程输入模式: 📋 剪贴板模式（CDP 已关闭）',
  'ext.sb.tooltip.cdpReady': '远程输入模式: ⚡ CDP 就绪 (127.0.0.1:{port})',
  'ext.sb.tooltip.cdpNotStarted': '远程输入模式: ⚪ CDP 未启动 (127.0.0.1:{port}) — 点击菜单可快速配置',
  'ext.sb.tooltip.footer': '点击打开控制菜单（单次提醒、暂停／恢复、配置向导）',

  // Extension: Commands & Notifications
  'ext.cmd.daemonNotConnected': '尚未连接至本地 Daemon，请稍后再试。',
  'ext.cmd.servicePaused': '⏸️ 已暂停 Agy-TGR 远程同步服务（Telegram Bot 与后台监听均已停止）。',
  'ext.cmd.serviceResumed': '▶️ 已恢复 Agy-TGR 远程同步服务。',
  'ext.cmd.restartingDaemon': '正在重启 Agy-TGR Daemon...',
  'ext.cmd.daemonRestarted': 'Agy-TGR Daemon 已重启完成。',
  'ext.cmd.noDaemonLog': '尚未生成 Daemon 日志文件。',
  'ext.client.daemonNotStartedTest': 'Daemon 尚未启动，无法测试连接。',
  'ext.client.daemonNotStartedBind': 'Daemon 尚未启动，无法完成绑定。',
  'ext.client.daemonNotStartedRelaunch': 'Daemon 尚未启动，无法安排重启。',

  // Extension: Control Menu
  'ext.menu.title': 'Antigravity-Telegram-Remote (Agy-TGR) 控制菜单',
  'ext.menu.placeholderRunning': 'Daemon 运行中 (127.0.0.1:{port} · {windows} 个窗口)',
  'ext.menu.placeholderPaused': 'Daemon 运行中（远程同步已暂停 · {windows} 个窗口）',
  'ext.menu.placeholderOffline': 'Daemon 未连接',
  'ext.menu.notifyLabel': '切换「单次强制提醒」(下一轮回复 @提醒)',
  'ext.menu.notifyOnDesc': '🔔 当前开启（点击关闭）',
  'ext.menu.notifyOffDesc': '🔕 当前关闭（点击开启）',
  'ext.menu.resumeLabel': '$(play) 恢复远程同步服务',
  'ext.menu.resumeDesc': '⏸️ 当前已暂停（点击恢复 Telegram Bot 轮询与后台监听）',
  'ext.menu.pauseLabel': '$(debug-pause) 暂停远程同步服务',
  'ext.menu.pauseDesc': '🟢 运行中（点击可暂停 Bot 与监听，无需重载 IDE）',
  'ext.menu.step1Label': '$(rocket) Step 1: 设置 Bot Token',
  'ext.menu.step1SetDesc': '✅ 已配置{user}',
  'ext.menu.step1UnsetDesc': '尚未配置（设完即可用 /whoami 与 /bind_lobby）',
  'ext.menu.step2Label': '$(key) Step 2: 绑定控制大厅与账号',
  'ext.menu.step2PendingDesc': '🟢 检测到待验证的 /bind_lobby 验证码！点击完成绑定',
  'ext.menu.step2BoundDesc': '✅ 已绑定（大厅 Topic: {lobby}）',
  'ext.menu.step2UnboundDesc': '先在 Telegram 大厅发送 /bind_lobby，再点此输入验证码',
  'ext.menu.step3Label': '$(zap) Step 3: 远程输入模式（CDP 与快捷方式）',
  'ext.menu.cdpDisabledDesc': '📋 已关闭（仅使用剪贴板模式）',
  'ext.menu.cdpReadyDesc': '🟢 就绪 (127.0.0.1:{port})',
  'ext.menu.cdpOffDesc': '⚪ 未启动（点此创建快捷方式或一键重启）',
  'ext.menu.testLabel': '$(plug) 测试 Telegram Bot 连接',
  'ext.menu.testUnsetDesc': '检查 Bot Token 与 Supergroup Forum 状态',
  'ext.menu.langLabel': '$(globe) Language / 语言设置',
  'ext.menu.langDesc': '当前：{current}',
  'ext.menu.settingsLabel': '$(sliders) 打开 VS Code 扩展设置',
  'ext.menu.settingsDesc': 'Active 超时时间、每页数量、端口、自定义远程提示词等',
  'ext.menu.logLabel': '$(output) 打开本地 Daemon 日志',
  'ext.menu.logOnlineDesc': 'PID {pid} · {windows} 个窗口已连接',
  'ext.menu.logOfflineDesc': '未连接',
  'ext.menu.restartLabel': '$(refresh) 重启本地单例 Daemon',
  'ext.menu.restartDesc': '修改端口或连接异常时使用',
  'ext.menu.resetLabel': '$(trash) 重置并清理所有本地数据（卸载前专用）',
  'ext.menu.resetDesc': '停止 Daemon、删除 CDP 快捷方式、清除设置与 ~/.antigravity-tg-remote/',

  // Extension: Language Picker
  'ext.lang.title': '选择显示语言（同步应用于 IDE 与 Telegram）',
  'ext.lang.placeholder': '当前：{current} — 切换后立即生效，无需重载 IDE',
  'ext.lang.autoDesc': '跟随 VS Code 界面语言（当前解析为 {resolved}）',
  'ext.lang.switched': '🌐 显示语言已切换为：{label}（IDE 与 Telegram 已同步更新）。',

  // Extension: Setup Guide & Step 1 / 2 / 3
  'ext.guide.title': 'Telegram 群组与 Bot 前置配置指南（4 步骤）',
  'ext.guide.botFallback': '你的 Bot',
  'ext.guide.detail':
    '1. 前往 @BotFather 关闭群组隐私模式：\n' +
    '   发送 /setprivacy → 选择 {botRef} → 选择 Disable（否则 Bot 在 Topic 中无法读取普通对话消息）。\n\n' +
    '2. 创建一个私人 Telegram 群组并开启「话题 (Topics)」：\n' +
    '   群组设置 → 开启「话题 / Topics」（建议将群组静音，需要提醒时再用 /notify）。\n\n' +
    '3. 将 {botRef} 拉入群组并设为管理员：\n' +
    '   至少勾选「管理话题 (Manage Topics)」权限，Bot 才能自动创建、重命名与删除对话 Topic。\n\n' +
    '4. 进入想作为 #Control Lobby（控制大厅）的话题（如 General 或专用话题）：\n' +
    '   输入 /bind_lobby 获取 6 位验证码，再回到 IDE 点击 Step 2 输入即可完成绑定！',

  'ext.step1.title': 'Step 1/3: 设置 Telegram Bot Token',
  'ext.step1.promptExisting': '请输入新的 Bot Token（留空按 Enter 可保留当前配置）',
  'ext.step1.promptNew': '请输入从 @BotFather 获取的 Bot Token（记得关闭 /setprivacy 并开启群组 Topics）',
  'ext.step1.emptyWarn': '未输入 Bot Token。',
  'ext.step1.progress': '正在验证 Bot Token 并启动 Bot...',
  'ext.step1.success':
    '✅ Bot @{username} 已上线！请确认群组已开启「话题 (Topics)」、已将 Bot 加群并设为管理员（管理话题权限），且已在 @BotFather 关闭 /setprivacy，接着在大厅发送 /bind_lobby 并点击 Step 2。',
  'ext.step1.btnGuide': '查看群组配置指南',
  'ext.step1.fail': '❌ Bot Token 验证失败：{err}',

  'ext.step2.needStep1': '请先完成「Step 1: 设置 Bot Token」。',
  'ext.step2.btnGoStep1': '前往 Step 1',
  'ext.step2.title': 'Step 2/3: 绑定控制大厅与账号',
  'ext.step2.placeholder': '选择绑定方式',
  'ext.step2.optCodeLabel': '$(key) 输入 /bind_lobby 的 6 位验证码（推荐）',
  'ext.step2.optCodePending': '🟢 已检测到待验证的验证码',
  'ext.step2.optCodeHint': '先在 Telegram 大厅发送 /bind_lobby',
  'ext.step2.optGuideLabel': '$(book) 查看 Telegram 群组与 Bot 前置配置指南',
  'ext.step2.optGuideDesc': '开启 Topics、将 Bot 设为管理员（管理话题）、关闭 /setprivacy',
  'ext.step2.optManualLabel': '$(edit) 手动输入 Chat ID / Username / User ID',
  'ext.step2.optManualDesc': '可通过在 Telegram 发送 /whoami 获取',
  'ext.step2.codeTitle': '输入 /bind_lobby 验证码',
  'ext.step2.codePrompt': '请输入在 Telegram #Control Lobby 发送 /bind_lobby 后收到的 6 位验证码',
  'ext.step2.codePlaceholder': '例如 482910',
  'ext.step2.verifying': '正在验证并完成大厅绑定...',
  'ext.step2.bindFail': '❌ 绑定失败：{err}',
  'ext.step2.bindOkAskStep3':
    '✅ 绑定成功！群组「{group}」大厅 Topic {lobby} 已启用。要继续配置「Step 3: CDP 远程输入模式」吗？',
  'ext.step2.btnGoStep3Rec': '前往 Step 3（推荐）',
  'ext.step2.btnLater': '稍后再说',
  'ext.step2.bindOkCdpReady': '✅ 绑定成功！群组「{group}」大厅 Topic {lobby} 已启用（CDP 已就绪）。',
  'ext.step2.manual1Title': 'Step 2 (1/3): Supergroup Chat ID',
  'ext.step2.manual1Prompt': '请粘贴 /whoami 返回的 Chat ID（通常以 -100 开头）',
  'ext.step2.manual2Title': 'Step 2 (2/3): 你的 Telegram Username',
  'ext.step2.manual2Prompt': '单次强制提醒触发时要 @ 提醒的 Username（免填 @）',
  'ext.step2.manual3Title': 'Step 2 (3/3): 你的数字 User ID（授权白名单）',
  'ext.step2.manual3Prompt': '请粘贴 /whoami 返回的 User ID',
  'ext.step2.manualSaved': '✅ 已保存配置！要继续配置「Step 3: 远程输入模式 (CDP)」吗？',
  'ext.step2.btnGoStep3': '前往 Step 3',

  'ext.step3.relaunchConfirm':
    '{reason}\n要现在以 CDP 模式重启 Antigravity IDE 吗？（会安全关闭并重新打开当前工作区，未保存文件会提示保存）',
  'ext.step3.btnRelaunchNow': '🔄 立即以 CDP 模式重启',
  'ext.step3.btnRelaunchLater': '稍后手动重启',
  'ext.step3.relaunchFail': '❌ 安排重启失败：{err}',
  'ext.step3.title': 'Step 3/3: 远程输入模式（CDP 配置）',
  'ext.step3.optEnableLabel': '$(zap) 启用 CDP 模式（强烈推荐）',
  'ext.step3.optEnableReady': '🟢 已就绪 (127.0.0.1:{port})',
  'ext.step3.optEnableShortcut': '创建独立「{name}」快捷方式，不修改原快捷方式',
  'ext.step3.optEnableDetail':
    '优点：冷启动／锁屏／新建对话全自动输入且不碰剪贴板，并支持远程审批按钮、/model、/agent_cmd、/undo 与侧边栏项目读取。仅限本机 127.0.0.1。',
  'ext.step3.optDisableLabel': '$(clippy) 关闭 CDP（仅使用内置剪贴板模式）',
  'ext.step3.optDisableCurrent': '✅ 当前已关闭',
  'ext.step3.optDisableHint': '免改动任何启动参数',
  'ext.step3.optDisableDetail':
    '限制：每次重启 IDE 后须先手动点一下对话输入框，且无法使用 CDP 审批、/model、/agent_cmd 与 /undo。',
  'ext.step3.optRelaunchLabel': '$(sync) 立即以 CDP 模式重启 Antigravity IDE',
  'ext.step3.optRelaunchDesc': '以 --remote-debugging-port={port} 重开当前工作区',
  'ext.step3.optRelaunchDetail': '将由本地 Daemon 在 IDE 关闭后自动带 CDP 参数重新拉起。',
  'ext.step3.optRemoveLabel': '$(trash) 移除独立「{name}」快捷方式',
  'ext.step3.optRemoveDesc': '检测到 {count} 个由本扩展创建的快捷方式',
  'ext.step3.statusReady': '当前状态：⚡ CDP 已连接 (127.0.0.1:{port})',
  'ext.step3.statusDisabled': '当前状态：📋 CDP 已关闭（剪贴板模式）',
  'ext.step3.statusNotStarted': '当前状态：⚪ 尚未以 CDP 启动 (Port {port})',
  'ext.step3.disabledDone': '已关闭 CDP 模式，将使用内置剪贴板模式。',
  'ext.step3.removedDone': '🗑️ 已移除 {count} 个独立 CDP 快捷方式（原版快捷方式未受影响）。',
  'ext.step3.removedNone': '未找到可移除的独立 CDP 快捷方式。',
  'ext.step3.relaunchReason': '即将以 CDP 端口 {port} 重启 IDE。',
  'ext.step3.placeTitle': '创建独立 CDP 快捷方式「{name}」（不动原始快捷方式）',
  'ext.step3.placePlaceholder': '选择创建快捷方式的位置',
  'ext.step3.macDesktopLabel': '$(desktop-download) 创建桌面启动脚本「{name}.command」',
  'ext.step3.macDesktopDesc': '~/Desktop（不修改原版 App）',
  'ext.step3.macSkipLabel': '$(debug-restart) 暂不创建快捷方式（仅启用并询问立即重启）',
  'ext.step3.menuWin': '开始菜单',
  'ext.step3.menuLinux': '应用程序菜单（可固定至 Dock）',
  'ext.step3.menuDesc': '独立「{name}」，不改动原版',
  'ext.step3.desktopLabel': '$(desktop-download) 桌面',
  'ext.step3.desktopDesc': '在桌面创建独立「{name}」图标',
  'ext.step3.bothLabel': '$(layers) 两者都创建（{combo}）',
  'ext.step3.bothWin': '开始菜单 + 桌面',
  'ext.step3.bothLinux': '应用程序菜单 + 桌面',
  'ext.step3.bothDesc': '之后从任一处启动都自动具备 CDP',
  'ext.step3.skipLabel': '$(debug-restart) 暂不创建快捷方式（自行启动或仅本次重启）',
  'ext.step3.enabledSummary': '✅ 已启用 CDP 模式 (127.0.0.1:{port})。',
  'ext.step3.shortcutFail': '❌ 创建快捷方式失败：{err}',
  'ext.step3.shortcutCreated': '✅ 已创建独立快捷方式「{name}」（{paths}）。',
  'ext.step3.alreadyReachable': '{summary} 当前已检测到 CDP 运行中，无需重启！',

  // Extension: Connection Test
  'ext.test.progress': '正在测试 Telegram Bot 连接...',
  'ext.test.forumOn': 'Forum Topics 已启用',
  'ext.test.forumOff': '⚠️ 尚未启用 Forum Topics',
  'ext.test.chatPart': ' | 群组: {title} ({forum})',
  'ext.test.unboundPart': '（尚未绑定 Supergroup，请在群组发送 /bind_lobby）',
  'ext.test.ok': '✅ Telegram 连接成功：@{username}{chatPart}',
  'ext.test.fail': '❌ Telegram 连接失败：{err}',

  // Extension: Reset Local Data
  'ext.reset.confirmTitle': '确定要重置并清理所有 Agy-TGR 本地数据吗？（卸载前专用）',
  'ext.reset.shortcutLine': '\n• 删除 {count} 个独立 CDP 启动快捷方式（{name}）',
  'ext.reset.detail':
    '此操作将会：\n' +
    '• 立即停止本地单例 Daemon 并中断远程同步{shortcutLine}\n' +
    '• 删除 SecretStorage 中的 Telegram Bot Token 并重置所有 agyTgRemote.* 设置\n' +
    '• 删除本地状态目录：{homeDir}（包含 config.json、sync_map.json、daemon.log）\n\n' +
    '不会删除您的 Antigravity 对话记录，也不会删除 Telegram 群组消息。',
  'ext.reset.btnConfirm': '确认全部清理',
  'ext.reset.progress': '正在清理 Agy-TGR 本地数据与快捷方式...',
  'ext.reset.stepDaemon': '已停止 Daemon',
  'ext.reset.stepDaemonSkip': '停止 Daemon 已跳过',
  'ext.reset.stepShortcuts': '已删除 {count} 个 CDP 快捷方式',
  'ext.reset.stepToken': '已清除 Bot Token',
  'ext.reset.stepSettings': '已重置扩展设置',
  'ext.reset.stepDir': '已删除本地数据目录',
  'ext.reset.dirFail': '⚠️ 无法完整删除数据目录 {homeDir}：{err}',
  'ext.reset.done':
    '✅ 本地数据清理完成（{summary}）！您现在可以直接卸载本扩展。若之后要重新使用，重新加载窗口或点击「重启本地单例 Daemon」即可。',

  // Extension: IdeBridge / CDP Errors
  'cdp.disabled': '未启用 CDP 模式',
  'cdp.noChatWindow': '找不到 Antigravity 对话窗口（请确认已以 CDP 模式启动 IDE）',
  'cdp.slashRequiresCdp': '原生 / 命令需要启用 CDP 模式（请于 Step 3 开启）',
  'cdp.slashInjectFailed': '无法自动注入原生斜杠命令',
  'cdp.interactionMissing': 'CDP 交互适配器未加载或参数无效',
  'cdp.modelRequiresCdp': '切换模型需要启用 CDP 模式',
  'cdp.slashListRequiresCdp': '读取原生 / 命令列表需要启用 CDP 模式',
  'cdp.undoRequiresCdp': '跨轮次撤销（/undo）需要启用 CDP 模式',
  'cdp.approval.noChatUi': '找不到对应窗口的 Antigravity 聊天界面',
  'cdp.approval.cardClosed': '确认卡片已关闭或不在当前窗口画面中',
  'cdp.model.noBtn': '找不到模型选择器按钮',
  'cdp.model.expiredIdx': '模型索引已过期，请重新输入 /model',
  'cdp.model.noSubOpt': '找不到子选项「{label}」',
  'cdp.model.clickFail': '无法点击目标模型项',
  'cdp.slash.noInput': '找不到聊天输入框',
  'cdp.slash.hasDraft': '电脑端输入框当前有未发送的草稿，为免覆盖暂停读取',
  'cdp.slash.focusFail': '无法聚焦输入框',
  'cdp.undo.noCheckpoints': '此对话当前没有可还原的 Checkpoint',
  'cdp.undo.notFound': '找不到对应的还原点（对话内容可能已变动），请重新输入 /undo',
  'cdp.undo.btnDisabled': '此还原点当前不可用（按钮已禁用）',
  'cdp.undo.targetMissing': '找不到目标还原点',
  'cdp.undo.noModal': '已点击 Undo 按钮，但未检测到确认弹窗（可能此对话当前不支持还原）',
  'cdp.undo.emptyPrompt': '（无文字内容）',
  'cdp.undo.previewModalFail': '无法打开 Undo 预览弹窗',
  'cdp.undo.confirmModalFail': '无法打开 Confirm Undo 弹窗',
  'cdp.undo.checkboxFail': '无法安全切换「Revert file changes」勾选状态，已自动取消以保护文件',
  'cdp.undo.noConfirmBtn': '找不到 Confirm 确认按钮',
  'cdp.undo.confirmTimeout': '已点击 Confirm，但确认弹窗超时未关闭',
  'cdp.shortcut.noDesktop':
    '找不到桌面文件夹（已检查 ~/.config/user-dirs.dirs、xdg-user-dir DESKTOP、~/Desktop 与 ~/桌面）',
  'cdp.shortcut.menuOnlyNoDesktop':
    '已创建菜单快捷方式（{paths}），但找不到系统桌面文件夹，请改选「应用程序菜单」。',
  'cdp.shortcut.noneCreated': '未创建任何快捷方式文件',

  // Daemon: Probe & Mention
  'probe.noToken': 'Bot Token 尚未配置',
  'probe.chatReadFail': 'Bot Token 有效 (@{username})，但无法读取群组 {chatId}: {detail}',
  'mention.fallback': '🔔 提醒',

  // Daemon: SyncWatcher
  'watcher.idleTimeout':
    '💤 已达无活动超时，自动切换回 <b>IDLE</b> 静默模式（发送消息或 <code>/sync</code> 可重新唤醒）。',
  'watcher.toolRunning': '⚙️ 正在执行：{tools}',

  // Bot: Command Menu Descriptions
  'bot.cmd.link_topic': '[大厅] 绑定已有的本地对话为 Topic',
  'bot.cmd.new_topic': '[大厅] 在指定项目中新建对话',
  'bot.cmd.alias': '[大厅] 设置或重置项目别名',
  'bot.cmd.list': '[大厅] 查看所有 Topic 同步状态',
  'bot.cmd.status': '[大厅] 查看本地 Daemon 与 IDE 状态',
  'bot.cmd.sync': '[对话] 同步最新进度并进入 ACTIVE',
  'bot.cmd.model': '[对话] 切换模型与思考强度',
  'bot.cmd.agent_cmd': '[对话] 选择 Antigravity 原生 / 命令',
  'bot.cmd.remote_mode': '[对话] 插入远程／回到电脑提示词',
  'bot.cmd.notify': '[对话] 切换单次强制 @提醒',
  'bot.cmd.diff': '[对话] 查看本轮文件变更与 Accept/Reject',
  'bot.cmd.undo': '[对话] 撤销对话与文件变更至指定节点',
  'bot.cmd.stop': '[对话] 中断运行中的 Agent',
  'bot.cmd.idle': '[对话] 切回 IDLE 静默模式',
  'bot.cmd.unlink_topic': '[对话] 解绑并删除本 Topic（保留本地对话）',
  'bot.cmd.delete_topic': '[对话] 永久删除或归档本地对话与 Topic',
  'bot.cmd.lang': '[设置] 切换显示语言（同步 IDE 与 Telegram）',
  'bot.cmd.bind_lobby': '[设置] 绑定当前 Topic 为 #Control Lobby',
  'bot.cmd.whoami': '[设置] 查询 Chat ID、Topic ID 与 User ID',
  'bot.cmd.help': '显示命令说明',
  'bot.cmd.unboundWhoami': '查询当前群组 Chat ID、Topic ID 与 User ID',
  'bot.cmd.unboundBind': '绑定当前 Topic 为 #Control Lobby（生成验证码）',

  // Bot: Lobby / Topic Guards & Setup
  'bot.guard.lobbyOnly': '⚠️ 此命令仅限在 <b>#Control Lobby（控制大厅）</b> 中使用，无法在普通对话 Topic 内执行。',
  'bot.guard.topicOnly': '⚠️ 此命令仅限在<b>已绑定的对话 Topic</b> 内使用，请勿在 #Control Lobby 执行。',
  'bot.guard.topicUnbound':
    '⚠️ 此 Topic 尚未绑定任何 Antigravity 对话（请前往 #Control Lobby 使用 <code>/link_topic</code> 或 <code>/new_topic</code>）。',
  'bot.bind.noPending':
    '找不到待验证的绑定请求（或已超过 5 分钟过期）。请先在 Telegram 大厅发送 /bind_lobby。',
  'bot.bind.badCode': '验证码不正确，请确认 Telegram 中 /bind_lobby 返回的 6 位验证码。',
  'bot.bind.complete':
    '✅ <b>绑定完成！</b>\n' +
    '• 群组：{group}\n' +
    '• 控制大厅 Topic：<code>{lobby}</code>\n' +
    '• 授权用户：{user} (<code>{userId}</code>)\n\n' +
    '现在可以直接在此使用 <code>/link_topic</code>、<code>/new_topic</code>、<code>/list</code>、<code>/status</code>！',
  'bot.whoami.body':
    '<b>身份与群组信息</b>\n' +
    '• Chat ID: <code>{chatId}</code>\n' +
    '• Topic ID: <code>{topicId}</code>\n' +
    '• User ID: <code>{userId}</code>\n' +
    '• Username: {username}',
  'bot.bind.needForum':
    '⚠️ 请在已开启<b>话题 (Forum Topics)</b> 的 <b>Supergroup 群组</b>内发送 <code>/bind_lobby</code>。',
  'bot.bind.warnNotAdmin':
    '\n\n⚠️ <b>检测到 Bot 当前尚未设为群组管理员</b>：\n' +
    '请到群组设置将 Bot 设为管理员并勾选<b>「管理话题 (Manage Topics)」</b>权限，否则后续无法自动创建、重命名或删除对话 Topic。',
  'bot.bind.warnNoManageTopics':
    '\n\n⚠️ <b>检测到 Bot 缺少「管理话题 (Manage Topics)」权限</b>：\n' +
    '请到群组管理员设置中为 Bot 勾选<b>「管理话题」</b>，否则无法自动创建、重命名或删除对话 Topic。',
  'bot.bind.codeReply':
    '🔐 <b>控制大厅绑定验证码：</b><code>{code}</code>（5 分钟内有效）\n\n' +
    '• 群组 Chat ID：<code>{chatId}</code>\n' +
    '• 大厅 Topic ID：<code>{lobby}</code>\n' +
    '• 您的 User ID：<code>{userId}</code>\n' +
    '• 您的 Username：{username}{permWarning}\n\n' +
    '请回到 Antigravity IDE，点击状态栏 <b>Agy-TGR → Step 2: 绑定控制大厅</b>，输入上方 6 位验证码即可完成！',

  // Bot: /help
  'bot.help.body':
    '<b>Antigravity-Telegram-Remote (Agy-TGR) 命令一览</b>\n\n' +
    '<b>📌 #Control Lobby（控制大厅限定）</b>\n' +
    '• <code>/link_topic</code> — 选择已有的本地对话绑定为 Topic\n' +
    '• <code>/new_topic</code> — 选择项目开启全新对话\n' +
    '• <code>/alias</code> — 选择项目设置或重置别名\n' +
    '• <code>/list</code> — 查看所有 Topic 同步状态\n' +
    '• <code>/status</code> — 查看本地 Daemon 与 IDE 连接状态\n\n' +
    '<b>💬 普通对话 Topic 限定</b>\n' +
    '• 直接发文字／图片 — 转发至该对话并进入 ACTIVE\n' +
    '• <code>/sync</code> — 同步最新对话并进入 ACTIVE\n' +
    '• <code>/model</code> — 交互式切换当前模型与思考强度\n' +
    '• <code>/agent_cmd</code> — 选择 Antigravity 原生 / 命令（如 /btw、/compact）\n' +
    '• <code>/remote_mode</code> — 插入远程／回到电脑场景提示词给 Agent\n' +
    '• <code>/notify</code> — 切换单次强制提醒（与 IDE 状态栏同步）\n' +
    '• <code>/diff</code> — 查看最近一轮文件变更并提供 Accept/Reject\n' +
    '• <code>/undo</code> — 撤销对话与文件变更至指定节点（含变更预览）\n' +
    '• <code>/stop</code> — 中断运行中的 Agent\n' +
    '• <code>/idle</code> — 切回 IDLE 静默模式\n' +
    '• <code>/unlink_topic</code> — 解绑并删除本 Topic（保留本地对话）\n' +
    '• <code>/delete_topic</code> — 永久删除或归档本地对话与 Topic\n\n' +
    '<b>⚙️ 通用设置</b>\n' +
    '• <code>/lang</code> — 切换显示语言（同步 IDE 与 Telegram）\n' +
    '• <code>/bind_lobby</code> — 绑定／更换 #Control Lobby\n' +
    '• <code>/whoami</code> — 查询 Chat ID / Topic ID / User ID',

  // Bot: /lang
  'bot.lang.title': '🌐 <b>显示语言设置</b>',
  'bot.lang.body':
    '🌐 <b>显示语言设置</b>\n' +
    '当前设置：<b>{setting}</b>（实际生效：<b>{active}</b>）\n\n' +
    '切换后会立即同步应用于 Telegram 与 Antigravity IDE：',
  'bot.lang.updatedToast': '语言已切换为 {label}',
  'bot.lang.updatedMsg':
    '✅ <b>显示语言已切换为：{label}</b>\n' +
    '<i>已实时同步应用于 Telegram 与 Antigravity IDE。（若 Telegram 左下角「/」命令菜单尚未刷新，退出并重新进入群组即可看到最新翻译）</i>',

  // Bot: /status & /list
  'bot.status.noWorkspace': '（无工作区）',
  'bot.status.noLsCreds': '⚠️ 无 LS 凭证',
  'bot.status.noWindows': '  （当前无已连接的 Antigravity IDE 窗口）',
  'bot.status.body':
    '<b>🖥️ Agy-TGR 状态</b>\n' +
    '• Daemon PID: <code>{pid}</code> (127.0.0.1:{port})\n' +
    '• 运行时间: <code>{uptime}s</code>\n' +
    '• Bot: @{bot} ({botState})\n' +
    '• 全局单次强制提醒: {notify}\n' +
    '• Topics: <b>{active}</b> ACTIVE / {total} 总计\n' +
    '• 已连接 IDE 窗口 ({count}):\n{windows}',
  'bot.list.empty':
    '当前尚未绑定任何对话 Topic。请在本大厅使用 <code>/link_topic</code> 或 <code>/new_topic</code>。',
  'bot.list.remainMin': ' (剩 {mins}m)',
  'bot.list.header': '<b>📋 已同步对话列表 ({count})</b>\n\n{lines}',

  // Bot: Relative Time
  'bot.time.unknown': '未知时间',
  'bot.time.justNow': '刚刚',
  'bot.time.minsAgo': '{n}分钟前',
  'bot.time.hoursAgo': '{n}小时前',
  'bot.time.daysAgo': '{n}天前',

  // Bot: Workspace Warning & Open Workspace
  'bot.ws.btnOpen': '📂 在新窗口打开此项目',
  'bot.ws.defaultNote':
    'Agent 仍会在原本项目目录执行，但涉及窗口操作（如 Accept/Reject）可能受限，建议先打开项目窗口再修改文件。',
  'bot.ws.newTopicNote':
    '提示：建议先点上方按钮打开此项目窗口再发送第一条消息，可避免第一轮修改文件或审批时因窗口未打开而受限。',
  'bot.ws.warnCard':
    '⚠️ <b>目标项目当前未在 IDE 中打开</b>\n' +
    '• 项目路径：<code>{path}</code>\n' +
    '<i>{note}</i>',
  'bot.ws.btnExpired': '此按钮已过期，请重新操作',
  'bot.ws.openingToast': '正在新窗口打开 {project}...',
  'bot.ws.openedMsg':
    '📂 已为您在新窗口打开项目 <b>{project}</b>（<code>{path}</code>），加载完成后会自动连接。',
  'bot.ws.openFailToast': '打开失败：{err}',

  // Bot: /link_topic
  'bot.link.filterNote': ' · 筛选: <code>{filter}</code>',
  'bot.link.header':
    '<b>🔗 请选择要绑定的本地对话</b>\n' +
    '<i>按最近活跃排序 · 第 {page}/{totalPages} 页（共 {total} 条未绑定）{filterNote}</i>\n\n' +
    '{lines}\n\n' +
    '请点击下方数字创建 Topic：',
  'bot.link.fetchFail': '❌ 无法读取本地对话列表（请确认 Antigravity IDE 窗口已打开）：\n<code>{err}</code>',
  'bot.link.emptyFilter': '找不到符合「<code>{filter}</code>」的未绑定本地对话。',
  'bot.link.emptyAll': '近期本地对话均已绑定至 Topic！（可用 <code>/list</code> 查看）',
  'bot.link.expired': '此列表已过期，请重新执行 /link_topic',
  'bot.link.alreadyBound': '此对话已绑定至 Topic {topicId}',
  'bot.link.creatingToast': '创建 Topic：{name}',
  'bot.link.welcome':
    '✅ 已绑定本地对话 <b>[{project}] {title}</b>\n' +
    '• Conversation ID: <code>{convId}</code>\n' +
    '• 状态：💤 <b>IDLE</b>（默认静默）\n\n' +
    '请输入 <code>/sync</code> 同步最新进度并进入 ACTIVE，或直接发送消息继续对话！',
  'bot.link.latestSnapshot': '🔄 <b>最新一轮快照</b>',
  'bot.link.lobbyCreated': '✅ 已创建 Topic：<b>{name}</b> (ID: <code>{topicId}</code>)',

  // Bot: /new_topic
  'bot.new.noProjects':
    '当前尚未记录任何项目。请先在本大厅执行一次 <code>/link_topic</code>（或在 IDE 打开项目窗口），再使用 <code>/new_topic</code>。',
  'bot.new.defaultProjWarn': '⚠️ (将使用默认项目)',
  'bot.new.header': '<b>➕ 请选择要新建对话的项目</b>\n\n{lines}\n\n点击下方数字继续：',
  'bot.new.expired': '项目列表已过期，请重新执行 /new_topic',
  'bot.new.pickedToast': '已选择 {project}',
  'bot.new.enterPrompt':
    '已选择项目 <b>{project}</b>。\n请直接输入<b>新对话的第一条指令</b>（5 分钟内有效）：',
  'bot.new.creating': '⏳ 正在 <b>{project}</b> 中创建新对话...',
  'bot.new.noConvId': 'CreateConversation 未返回 conversation.id',
  'bot.new.topicWelcome':
    '🚀 已创建新对话并进入 <b>ACTIVE</b>（{mins} 分钟）\n' +
    '• 项目：<b>{project}</b>\n' +
    '• Conversation ID：<code>{convId}</code>\n' +
    '• 初始指令：<blockquote>{prompt}</blockquote>',
  'bot.new.lobbyCreated': '✅ 已在 <b>{project}</b> 创建新对话与 Topic：<b>{name}</b>',
  'bot.new.createFail': '❌ 创建新对话失败：<code>{err}</code>',

  // Bot: /alias
  'bot.alias.noProjects': '当前尚未记录任何项目。请先执行一次 <code>/link_topic</code> 或在 IDE 打开项目窗口。',
  'bot.alias.notFound': '找不到项目「<code>{query}</code>」，请先执行 <code>/alias</code> 查看列表。',
  'bot.alias.origLabel': '（原名：{name}）',
  'bot.alias.header': '<b>🏷️ 设置项目别名</b>\n\n{lines}\n\n点击下方数字进行改名（或恢复原名）：',
  'bot.alias.expired': '项目列表已过期，请重新执行 /alias',
  'bot.alias.currentAlias': '（当前别名：<b>{alias}</b>）',
  'bot.alias.enterAlias':
    '已选择项目 <b>{original}</b>{current}。\n请输入新的别名（输入 <code>-</code> 或 <code>reset</code> 可恢复原名，5 分钟内有效）：',
  'bot.alias.renamedTopics': '\n• 已同步更新 <b>{count}</b> 个已绑定 Topic 的名称。',
  'bot.alias.restored': '✅ 已将项目名称恢复为原名 <b>{original}</b>。{note}',
  'bot.alias.updated': '✅ 已将 <code>{original}</code> 的别名设置为 <b>{alias}</b>！{note}',

  // Bot: /sync, /notify, /idle, /stop, /unlink_topic
  'bot.sync.badCount': '⚠️ 请输入有效的轮数，例如 <code>/sync</code> 或 <code>/sync 3</code>（最多 10 轮）。',
  'bot.sync.empty': '💬 已进入 <b>ACTIVE</b> 同步模式（{mins} 分钟），当前此对话尚无消息记录。',
  'bot.sync.turnHeader': '🔄 <b>同步轮次 ({idx}/{total})</b>',
  'bot.sync.hostLabel': '💻 <b>你（电脑端）：</b>',
  'bot.sync.tgLabel': '📱 <b>你：</b>',
  'bot.notify.on': '🔔 <b>已开启单次强制提醒</b>（与 IDE 状态栏同步），下一轮 Agent 回复将 @提醒你。',
  'bot.notify.off': '🔕 <b>已关闭单次强制提醒</b>（与 IDE 状态栏同步）。',
  'bot.idle.done': '💤 已切换至 <b>IDLE</b> 静默模式。下次发送消息或 <code>/sync</code> 会重新唤醒。',
  'bot.stop.done': '🛑 已发送中断信号给 Antigravity Agent。',
  'bot.stop.fail': '❌ 中断失败：<code>{err}</code>',
  'bot.unlink.notBound': 'Topic <code>{topicId}</code> 当前未绑定任何对话。',
  'bot.unlink.keptTopic':
    '🔓 已解除绑定 <b>[{project}] {title}</b>（保留本地对话；因 Bot 权限不足未能自动删除 Topic，您可手动删除）。',

  // Bot: /delete_topic
  'bot.del.runningGuard':
    '⚠️ 此对话当前仍在运行中。\n请先发送 <code>/stop</code> 停止 Agent，再执行 <code>/delete_topic</code>。',
  'bot.del.btnPerm': '🗑️ 永久删除（本地 + Topic）',
  'bot.del.btnArch': '📦 改为归档（归档 + 删 Topic）',
  'bot.del.confirmCard':
    '⚠️ <b>确定要删除本地对话与此 Topic 吗？</b>\n' +
    '• 项目：<b>[{project}]</b>\n' +
    '• 对话：<b>{title}</b>\n' +
    '• ID：<code>{convId}</code>\n\n' +
    '<i>「永久删除」无法恢复；若想保留记录仅移出列表，可选「改为归档」。（60 秒内有效）</i>',
  'bot.del.expired': '此删除确认已过期或已处理。',
  'bot.del.cancelledToast': '已取消删除',
  'bot.del.cancelledMsg': '❌ 已取消删除（保留本地对话与此 Topic）。',
  'bot.del.timeoutToast': '已超过 60 秒，请重新执行 /delete_topic。',
  'bot.del.timeoutMsg': '⌛ 删除确认已超时，若仍需删除请重新执行 <code>/delete_topic</code>。',
  'bot.del.runningToast': '对话运行中，请先 /stop。',
  'bot.del.permToast': '🗑️ 已永久删除本地对话与 Topic',
  'bot.del.archToast': '📦 已归档本地对话并删除 Topic',
  'bot.del.permKeptTopic':
    '🗑️ 已永久删除本地对话 <b>[{project}] {title}</b>（因 Bot 权限不足未能自动删除 Topic，您可手动删除）。',
  'bot.del.archKeptTopic':
    '📦 已归档本地对话 <b>[{project}] {title}</b>（因 Bot 权限不足未能自动删除 Topic，您可手动删除）。',
  'bot.del.lobbyPerm': '🗑️ 已永久删除对话与 Topic：<b>{label}</b> (<code>{shortId}</code>)',
  'bot.del.lobbyArch': '📦 已归档对话并删除 Topic：<b>{label}</b> (<code>{shortId}</code>)',

  // Bot: Prompt & Photo Forwarding
  'bot.prompt.missedTurns':
    'ℹ️ 您在 IDLE 期间，电脑端新增了 <b>{count}</b> 轮对话（可输入 <code>/sync</code> 查看）。',
  'bot.prompt.unverified':
    '⚠️ 已发送至 IDE，但对话尚未进入运行状态（<code>{detail}</code>）。\n请确认 Antigravity 对话面板已打开，或检查 <code>daemon.log</code>。',
  'bot.prompt.ack': '⏳ 已发送至 Antigravity IDE，等待 Agent 回复中...',
  'bot.prompt.sendFail': '❌ 发送至 Antigravity IDE 失败：<code>{err}</code>',
  'bot.photo.withCaption': '[Telegram 图片] 请先使用 read_file 查看这张图片：{path}\n\n用户说明：{caption}',
  'bot.photo.noCaption': '[Telegram 图片] 请使用 read_file 查看这张图片并回复：{path}',
  'bot.photo.ack': '🖼️ 已下载图片至本地并送入对话',
  'bot.photo.fail': '❌ 接收图片失败：<code>{err}</code>',
  'bot.reply.truncated': '\n\n…（内容过长，完整回复已作为附件发送于下方）',
  'bot.reply.docCaption': '📄 完整 Agent 回复 (.md)',

  // Bot: /diff & Review Cards
  'bot.diff.noChanges': '✅ 最近一轮尚未检测到任何工作区文件修改。',
  'bot.diff.header': '<b>📝 本轮代码变更</b> ({count} 个文件 · <code>{delta}</code>)',
  'bot.diff.acceptedBadge': '\n\n✅ <b>已应用变更 (Accept All)</b>',
  'bot.diff.rejectedBadge': '\n\n❌ <b>已还原变更 (Reject All)</b>',
  'bot.diff.desktopBadge': '\n\n💻 <b>已在电脑端处理</b>',
  'bot.diff.btnDownload': '📄 下载本轮 Diff',
  'bot.diff.cacheExpired': '卡片缓存已过期，请重新执行 /diff。',
  'bot.diff.noDiffContent': '无可下载的变更内容。',
  'bot.diff.sendingToast': '正在发送变更文件...',
  'bot.diff.docCaption': '📄 本轮代码变更 ({count} 个文件)',
  'bot.diff.noTopic': '找不到对应的 Topic。',
  'bot.diff.alreadyAccepted': '已应用',
  'bot.diff.alreadyRejected': '已还原',
  'bot.diff.alreadyHandled': '本轮变更已处理（{label}），跳过重复操作。',
  'bot.diff.acceptToast': '✅ 已触发 IDE Accept All',
  'bot.diff.rejectToast': '❌ 已触发 IDE Reject All',

  // Bot: Native Approval & Question Interaction Cards
  'bot.ia.desktopDone': '💻 <b>已在电脑端处理</b>',
  'bot.ia.nextStep': '✅ <b>已进入下一步</b>',
  'bot.ia.titleApproval': '🔐 <b>需要权限审批</b>',
  'bot.ia.titleQuestion': '❓ <b>Agent 提问</b>{multi}',
  'bot.ia.multiSuffix': '（可多选）',
  'bot.ia.titleConfirm': '⚡ <b>需要确认操作</b>',
  'bot.ia.writeInNote': ' <i>（可附注）</i>',
  'bot.ia.btnWriteIn': '✍️ 选 {badge} 并附注',
  'bot.ia.btnConfirmDefault': '确认',
  'bot.ia.expired': '此确认卡片已过期或已处理。',
  'bot.ia.cancelWiToast': '已取消文字附注',
  'bot.ia.cancelWiMsg': '已取消文字附注输入。您仍可直接点击上方卡片按钮。',
  'bot.ia.alreadyResolved': '此确认卡片已处理完成。',
  'bot.ia.noBinding': '找不到对应的对话绑定。',
  'bot.ia.noWriteInOpt': '找不到支持文字输入的选项。',
  'bot.ia.writeInToast': '请直接输入要发送给 Agent 的内容',
  'bot.ia.btnCancelInput': '❌ 取消输入',
  'bot.ia.writeInPrompt':
    '✍️ 已选择 <b>{badge}. {label}</b>。\n请直接发送您要回复给 Agent 的文字说明（5 分钟内有效）：',
  'bot.ia.skippedLabel': '⏭️ <b>已跳过 (Skip)</b>',
  'bot.ia.skippedToast': '⏭️ 已触发跳过',
  'bot.ia.badOption': '找不到指定选项。',
  'bot.ia.selectedLabel': '✅ <b>已选择：{badge}. {label}</b>',
  'bot.ia.selectedToast': '✅ 已提交选项 {badge}',
  'bot.ia.multiLabel': '✅ <b>已提交：</b>{labels}',
  'bot.ia.subLabel': '✅ <b>已提交 ({label})</b>',
  'bot.ia.multiToast': '✅ 已提交多选结果',
  'bot.ia.confirmLabel': '✅ <b>已确认 ({label})</b>',
  'bot.ia.confirmToast': '✅ 已确认',
  'bot.ia.respondFail': '操作失败：{detail}',
  'bot.ia.closedFallback': 'IDE 交互弹窗已关闭',
  'bot.ia.cardClosed': '⚠️ 该确认卡片已完成或已关闭。',
  'bot.ia.writeInFail': '❌ 提交附注失败：<code>{err}</code>',
  'bot.ia.writeInDoneLabel': '✅ <b>已选择：{badge}. {label}</b>\n<i>附注：{preview}</i>',
  'bot.ia.writeInAck': '⏳ 已提交回复，等待 Agent 继续执行...',

  // Bot: /model
  'bot.model.step1':
    '<b>🤖 切换模型（Step 1/2：选择模型）</b>\n' +
    '当前模型：<code>{current}</code>\n\n' +
    '{lines}\n\n' +
    '点击下方数字选择模型：',
  'bot.model.fetchFail': '❌ 无法读取模型列表：<code>{err}</code>',
  'bot.model.unavailable': '⚠️ {err}',
  'bot.model.unavailableDefault': '无法获取模型列表（请确认已启用 CDP 模式且对话面板已打开）。',
  'bot.model.expired': '模型菜单已过期，请重新执行 /model',
  'bot.model.invalidOpt': '无效的模型选项，请重新执行 /model',
  'bot.model.btnBack': '⬅️ 返回选择模型',
  'bot.model.effortDefault': '思考强度',
  'bot.model.step2':
    '<b>🧠 切换模型（Step 2/2：选择 {subTitle}）</b>\n' +
    '模型：<b>{model}</b>\n' +
    '当前：<code>{current}</code>\n\n' +
    '请选择此模型支持的等级：',
  'bot.model.switchFail': '切换失败：{err}',
  'bot.model.switchedToast': '✅ 已切换至 {name}',
  'bot.model.switchedMsg': '✅ <b>已切换模型为：</b><code>{name}</code>',

  // Bot: /agent_cmd
  'bot.acmd.pageHeader':
    '<b>⚡ 选择 Antigravity 原生 / 命令</b>\n' +
    '<i>第 {page}/{totalPages} 页（共 {total} 个可用）</i>\n\n' +
    '{lines}\n\n' +
    '点击下方数字，即可将该命令附加至下一条消息：',
  'bot.acmd.fetchFail': '❌ 无法读取原生 / 命令列表：<code>{err}</code>',
  'bot.acmd.unavailableDefault': '无法获取原生 / 命令列表（请确认已启用 CDP 模式且对话输入框为空）。',
  'bot.acmd.cancelToast': '已取消待发送命令',
  'bot.acmd.cancelMsg': '❌ 已取消待发送的原生斜杠命令，下一条消息将正常发送。',
  'bot.acmd.runExpired': '待发送命令已过期或已执行。',
  'bot.acmd.runningToast': '正在执行 /{cmd}...',
  'bot.acmd.sentNow': '⚡ <b>已执行原生命令 <code>/{cmd}</code></b>',
  'bot.acmd.listExpired': '命令菜单已过期，请重新执行 /agent_cmd',
  'bot.acmd.invalidCmd': '无效的命令选项，请重新执行 /agent_cmd',
  'bot.acmd.btnRunNow': '▶️ 不加文字直接执行 /{cmd}',
  'bot.acmd.armedMsg':
    '⚡ <b>已选定原生命令 <code>/{cmd}</code></b>{desc}\n\n' +
    '请直接输入您的问题（将自动加上 <code>/{cmd}</code> 发送，5 分钟内有效），或点下方按钮操作：',
  'bot.acmd.pickedToast': '已选择 /{cmd}',
  'bot.acmd.unverified':
    '⚠️ 已尝试发送 <code>/{cmd}</code>，但对话尚未进入运行状态（<code>{detail}</code>）。',
  'bot.acmd.ack': '⚡ 已通过原生命令 /{cmd} 发送至 Antigravity IDE，等待 Agent 回复中...',
  'bot.acmd.sendFail': '❌ 执行 <code>/{cmd}</code> 失败：<code>{err}</code>',

  // Bot: /remote_mode
  'bot.rmode.defaultRemote':
    '[远程模式说明]\n' +
    '我目前是通过手机 Telegram 远程操作本机 Antigravity IDE，人不在电脑前：\n' +
    '- 目前可以做：文字讨论、读写与修改代码、执行终端命令、点击命令审批／提问按钮、查看 Diff 与 Accept / Reject。\n' +
    '- 目前不方便做：操作浏览器或 IDE 以外的桌面窗口、手动重启 IDE 或重新打包／安装扩展（重启会中断当前的远程连接）、进行需要本机 GUI 视觉操作或拖拽的步骤。\n' +
    '- 若有需要回电脑才能验证或手动执行的项目，请记录为待测／待办清单即可，不要要求我现在立刻重启或操作本机窗口。',
  'bot.rmode.defaultDesktop':
    '[操作模式更新]\n' +
    '我目前已回到电脑前直接操作 Antigravity IDE，先前的远程操作限制已解除，可以正常执行本机窗口操作、重新打包／重载扩展与手动测试。',
  'bot.rmode.userInputHeader': '[用户输入]',
  'bot.rmode.btnRemote': '📱 进入远程模式',
  'bot.rmode.btnDesktop': '💻 已回到电脑前',
  'bot.rmode.btnPreview': '👀 预览远程提示词',
  'bot.rmode.sourceCustom': '自定义（VS Code 设置）',
  'bot.rmode.sourceDefault': '内置默认',
  'bot.rmode.menu':
    '📡 <b>远程操作提示词</b>\n' +
    '选择要在下一条消息前附带给 Agent 的场景说明（或直接发送通知）。\n' +
    '• 远程提示词来源：<b>{source}</b>',
  'bot.rmode.cancelledMsg': '❌ 已取消远程模式提示词，下一条消息将正常发送。',
  'bot.rmode.btnApplyRemote': '📱 应用此远程提示词',
  'bot.rmode.btnSwitchDesktop': '💻 改用「已回到电脑前」',
  'bot.rmode.previewMsg':
    '👀 <b>当前远程模式提示词内容</b>\n' +
    '<blockquote>{text}</blockquote>\n' +
    '<i>（可在 IDE 设置 <code>agyTgRemote.remoteModePrompt</code> 自定义内容）</i>',
  'bot.rmode.armedRemoteTitle': '📱 已挂载「远程模式」提示词',
  'bot.rmode.armedDesktopTitle': '💻 已挂载「已回到电脑前」提示词',
  'bot.rmode.armedRemoteToast': '已挂载远程模式提示词',
  'bot.rmode.armedDesktopToast': '已挂载回到电脑提示词',
  'bot.rmode.btnSendNow': '▶️ 不附文字直接发送',
  'bot.rmode.armedBody':
    '<b>{title}</b>\n\n' +
    '请直接输入下一条消息（将自动在开头附上提示词，5 分钟内有效），或点下方直接发送／取消：',
  'bot.rmode.sendExpired': '待发送提示词已过期或已发送。',
  'bot.rmode.labelRemote': '📱 远程模式提示词',
  'bot.rmode.labelDesktop': '💻 回到电脑模式提示词',
  'bot.rmode.sendingToast': '正在发送{label}...',
  'bot.rmode.sentNow': '✅ <b>已发送{label}给 Agent</b>',
  'bot.rmode.sendAck': '📡 已发送{label}，等待 Agent 回复中...',

  // Bot: /undo
  'bot.undo.runningGuard':
    '⚠️ Agent 当前正在运行中，无法使用 <code>/undo</code>。\n请先发送 <code>/stop</code> 后再试。',
  'bot.undo.loading': '⏳ 正在向 IDE 读取可撤销的对话节点...',
  'bot.undo.fetchFail': '❌ 读取撤销节点失败：<code>{err}</code>',
  'bot.undo.unavailableDefault': '跨轮次撤销（/undo）需要启用 CDP 模式（请于 Step 3 开启）。',
  'bot.undo.empty': 'ℹ️ 当前此对话中没有可撤销的历史节点。',
  'bot.undo.listHeader':
    '<b>⏪ 请选择要撤销回到的对话节点</b>\n' +
    '<i>（由新到旧排列；选定后会先预览受影响文件并提供 60 秒二次确认）</i>\n\n' +
    '{lines}',
  'bot.undo.cancelledList': '❌ 已取消撤销操作。',
  'bot.undo.cancelledConfirm': '❌ 已取消撤销（对话与文件均未变动）。',
  'bot.undo.listExpired': '撤销列表已过期，请重新执行 /undo',
  'bot.undo.runningToast': 'Agent 运行中，请先 /stop。',
  'bot.undo.previewToast': '正在预览受影响文件...',
  'bot.undo.previewLoading': '⏳ 正在向 IDE 读取此节点的受影响文件...',
  'bot.undo.previewFail': '❌ 预览节点失败：<code>{err}</code>',
  'bot.undo.previewFailDefault': '无法预览此节点，请重新执行 /undo。',
  'bot.undo.affectedFiles': '\n<b>受影响文件 ({count})：</b>\n<pre><code>{files}</code></pre>',
  'bot.undo.noFileChanges': '\n<i>（此节点之后无工作区文件变更）</i>',
  'bot.undo.btnExecFiles': '⏪ 确认撤销（对话 + 文件）',
  'bot.undo.btnExecChatOnly': '💬 仅撤销对话（保留文件）',
  'bot.undo.btnExecSimple': '⏪ 确认撤销至此节点',
  'bot.undo.confirmCard':
    '⚠️ <b>确定要撤销至此节点吗？</b>\n' +
    '• 目标消息{time}：\n<blockquote>{preview}</blockquote>' +
    '{fileBlock}\n\n' +
    '<i>此节点之后的对话将被移除且无法恢复（60 秒内有效）。</i>',
  'bot.undo.confirmExpired': '撤销确认已过期或已处理。',
  'bot.undo.timeoutToast': '已超过 60 秒确认时限，请重新执行 /undo。',
  'bot.undo.timeoutMsg': '⌛ 撤销确认已超时，若仍需撤销请重新执行 <code>/undo</code>。',
  'bot.undo.execToast': '正在执行原生撤销...',
  'bot.undo.execLoading': '⏳ 正在 Antigravity IDE 中执行撤销，请稍候...',
  'bot.undo.execFail': '❌ 执行撤销失败：<code>{err}</code>',
  'bot.undo.modeFiles': '已还原对话与文件变更',
  'bot.undo.modeChatOnly': '仅撤销对话、保留文件',
  'bot.undo.modeSimple': '已撤销对话',
  'bot.undo.clearedOk': '并已清空 IDE 输入框以免影响下一条消息',
  'bot.undo.clearedWarn': '（⚠️ 未能自动清空 IDE 输入框草稿，建议发送前先留意）',
  'bot.undo.doneHeader':
    '✅ <b>撤销完成（{mode}）</b>\n' +
    '<i>已重新对齐同步游标，{clearNote}。</i>',
  'bot.undo.restoredCopyHint': '📋 <b>已还原的原始提问（点击下方区块即可复制修改重发）：</b>',
  'bot.undo.restoredLongHint':
    '📋 <b>已还原的原始提问较长，以下完整显示（点击任一区块即可复制修改重发）：</b>',
  'bot.undo.restoredPart': '📋 <b>原始提问 ({idx}/{total})</b>\n'
};
