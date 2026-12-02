import fs from 'node:fs';
import * as vscode from 'vscode';
import type { DaemonConfig } from '@agy-tg/shared';
import {
  SHORTCUT_DISPLAY_NAME,
  createCdpShortcuts,
  listExistingCdpShortcuts,
  removeCdpShortcuts,
  resolveIdeExecPath,
  type ShortcutPlacement
} from './adapters/cdp-shortcut.js';
import type { DaemonClient } from './daemon-client.js';
import type { IdeBridge } from './ide-bridge.js';

export const BOT_TOKEN_SECRET_KEY = 'agyTgRemote.telegramBotToken';

export async function readExtensionConfig(context: vscode.ExtensionContext): Promise<Partial<DaemonConfig>> {
  const cfg = vscode.workspace.getConfiguration('agyTgRemote');
  const botToken = (await context.secrets.get(BOT_TOKEN_SECRET_KEY)) || '';

  return {
    telegramBotToken: botToken,
    telegramChatId: cfg.get<string>('telegramChatId', '').trim(),
    telegramUsername: cfg.get<string>('telegramUsername', '').trim().replace(/^@/, ''),
    telegramUserId: cfg.get<string>('telegramUserId', '').trim(),
    activeTimeoutMinutes: cfg.get<number>('activeTimeoutMinutes', 30),
    pullPageSize: cfg.get<number>('pullPageSize', 8),
    daemonPort: cfg.get<number>('daemonPort', 48921),
    remoteModePrompt: cfg.get<string>('remoteModePrompt', '').trim()
  };
}

export async function showTelegramGroupSetupGuide(botUsername?: string): Promise<void> {
  const botRef = botUsername ? `@${botUsername}` : '你的 Bot';
  await vscode.window.showInformationMessage(
    'Telegram 群組與 Bot 前置設定指引（4 步驟）',
    {
      modal: true,
      detail:
        `1. 在 @BotFather 關閉 Group Privacy：\n` +
        `   傳送 /setprivacy → 選擇 ${botRef} → 選 Disable（否則 Bot 收不到你在對話 Topic 傳的一般文字）\n\n` +
        `2. 建立私人 Telegram 群組並開啟「Topics（主題模式）」：\n` +
        `   群組設定 → 開啟 Topics（建議同時將群組設為靜音，需要提醒時再用 /notify 穿透靜音）\n\n` +
        `3. 將 ${botRef} 加入群組並設為管理員（Admin）：\n` +
        `   至少開啟「管理主題（Manage Topics）」權限，讓 Bot 能自動建立、更名與刪除對話 Topic\n\n` +
        `4. 進入你想作為「#控制大廳」的主題（如 General 或自建主題）：\n` +
        `   輸入 /bind_lobby 取得 6 位驗證碼，再回到 IDE 點選「步驟 2：綁定控制大廳」輸入驗證碼即可！`
    },
    '知道了'
  );
}

/**
 * Step 1: Only enter Bot Token -> Bot immediately comes online with /whoami & /bind_lobby
 */
export async function runStep1BotToken(
  context: vscode.ExtensionContext,
  client: DaemonClient
): Promise<void> {
  const existingToken = (await context.secrets.get(BOT_TOKEN_SECRET_KEY)) || '';

  const tokenInput = await vscode.window.showInputBox({
    title: '步驟 1/3：設定 Telegram Bot Token',
    prompt: existingToken
      ? '輸入新的 Bot Token（留空按 Enter 保留目前 Token）'
      : '輸入從 @BotFather 取得的 Bot Token（完成後請確認已關閉 /setprivacy 並於群組開啟 Topics）',
    password: true,
    ignoreFocusOut: true
  });
  if (tokenInput === undefined) return;

  const finalToken = tokenInput.trim() || existingToken;
  if (!finalToken) {
    vscode.window.showWarningMessage('未輸入 Bot Token。');
    return;
  }
  if (tokenInput.trim()) {
    await context.secrets.store(BOT_TOKEN_SECRET_KEY, finalToken);
  }

  client.pushConfig({ telegramBotToken: finalToken });

  const testRes = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: '正在驗證 Bot Token 並啟動 Bot...' },
    () => client.testTelegram(finalToken, '')
  );

  if (testRes.ok) {
    const picked = await vscode.window.showInformationMessage(
      `✅ Bot @${testRes.botUsername} 已上線！請確認群組已開啟 Topics、已將 Bot 設為管理員（Manage Topics）且於 @BotFather 關閉 /setprivacy，接著在大廳輸入 /bind_lobby 並回來點「步驟 2」。`,
      '查看群組前置設定',
      '知道了'
    );
    if (picked === '查看群組前置設定') {
      await showTelegramGroupSetupGuide(testRes.botUsername);
    }
  } else {
    vscode.window.showErrorMessage(`❌ Bot Token 驗證失敗：${testRes.error || '未知錯誤'}`);
  }
}

/**
 * Step 2: Bind Supergroup Lobby & User via /bind_lobby 6-digit code OR manual /whoami IDs
 */
export async function runStep2BindLobby(
  context: vscode.ExtensionContext,
  client: DaemonClient,
  bridge: IdeBridge
): Promise<void> {
  const status = client.getLastStatus();
  if (!status?.botTokenConfigured) {
    const goStep1 = await vscode.window.showWarningMessage(
      '請先完成「步驟 1：設定 Bot Token」。',
      '前往步驟 1'
    );
    if (goStep1 === '前往步驟 1') {
      await runStep1BotToken(context, client);
    }
    return;
  }

  const mode = await vscode.window.showQuickPick(
    [
      {
        label: '$(key) 輸入 /bind_lobby 的 6 位驗證碼（推薦・一鍵完成）',
        description: status.pendingBindAvailable ? '🟢 偵測到待確認驗證碼' : '先在 Telegram 大廳執行 /bind_lobby',
        id: 'code'
      },
      {
        label: '$(book) 查看 Telegram 群組與 Bot 前置設定指引',
        description: '開啟 Topics、加 Bot 設管理員 (Manage Topics)、@BotFather 關閉 /setprivacy',
        id: 'guide'
      },
      {
        label: '$(edit) 手動輸入 Chat ID / Username / User ID',
        description: '搭配 Telegram 的 /whoami 查詢結果手動填入',
        id: 'manual'
      }
    ],
    {
      title: '步驟 2/3：綁定控制大廳與授權帳號',
      placeHolder: '選擇綁定方式'
    }
  );
  if (!mode) return;

  if (mode.id === 'guide') {
    await showTelegramGroupSetupGuide(status.botUsername);
    return;
  }

  const cfg = vscode.workspace.getConfiguration('agyTgRemote');

  if (mode.id === 'code') {
    const code = await vscode.window.showInputBox({
      title: '輸入 /bind_lobby 驗證碼',
      prompt: '請輸入你在 Telegram 群組 #控制大廳 執行 /bind_lobby 後收到的 6 位數字驗證碼',
      placeHolder: '例如 482910',
      ignoreFocusOut: true
    });
    if (!code || !code.trim()) return;

    const res = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: '正在驗證並完成控制大廳綁定...' },
      () => client.confirmLobbyBind(code.trim())
    );

    if (!res.ok) {
      vscode.window.showErrorMessage(`❌ 綁定失敗：${res.error || '未知錯誤'}`);
      return;
    }

    if (res.chatId) {
      await cfg.update('telegramChatId', res.chatId, vscode.ConfigurationTarget.Global);
    }
    if (res.username !== undefined) {
      await cfg.update('telegramUsername', res.username, vscode.ConfigurationTarget.Global);
    }
    if (res.userId) {
      await cfg.update('telegramUserId', res.userId, vscode.ConfigurationTarget.Global);
    }

    const cdp = await bridge.checkCdpStatus();
    if (!cdp.reachable) {
      const next = await vscode.window.showInformationMessage(
        `✅ 綁定完成！群組「${res.chatTitle || res.chatId}」大廳 Topic ${res.lobbyTopicId ?? 'General'} 已啟用。要接著進行「步驟 3：CDP 遠端輸入模式設定」嗎？`,
        '前往步驟 3 (推薦)',
        '稍後設定'
      );
      if (next === '前往步驟 3 (推薦)') {
        await runStep3CdpSetup(client, bridge);
      }
    } else {
      vscode.window.showInformationMessage(
        `✅ 綁定完成！群組「${res.chatTitle || res.chatId}」大廳 Topic ${res.lobbyTopicId ?? 'General'} 已啟用（CDP 已就緒）。`
      );
    }
    return;
  }

  // Manual entry mode
  const chatIdInput = await vscode.window.showInputBox({
    title: '步驟 2 (1/3): Supergroup Chat ID',
    prompt: '貼上 /whoami 顯示的 Chat ID（通常為 -100 開頭）',
    value: cfg.get<string>('telegramChatId', ''),
    ignoreFocusOut: true
  });
  if (chatIdInput === undefined) return;

  const usernameInput = await vscode.window.showInputBox({
    title: '步驟 2 (2/3): 你的 Telegram Username',
    prompt: 'Notify-Once 觸發時要 @tag 的使用者名稱（不含 @）',
    value: cfg.get<string>('telegramUsername', ''),
    ignoreFocusOut: true
  });
  if (usernameInput === undefined) return;

  const userIdInput = await vscode.window.showInputBox({
    title: '步驟 2 (3/3): 你的數字 User ID（白名單授權用）',
    prompt: '貼上 /whoami 顯示的 User ID',
    value: cfg.get<string>('telegramUserId', ''),
    ignoreFocusOut: true
  });
  if (userIdInput === undefined) return;

  await cfg.update('telegramChatId', chatIdInput.trim(), vscode.ConfigurationTarget.Global);
  await cfg.update('telegramUsername', usernameInput.trim().replace(/^@/, ''), vscode.ConfigurationTarget.Global);
  await cfg.update('telegramUserId', userIdInput.trim(), vscode.ConfigurationTarget.Global);

  const patch = await readExtensionConfig(context);
  client.pushConfig(patch);

  const next = await vscode.window.showInformationMessage(
    '✅ 設定已儲存！要接著設定「步驟 3：遠端輸入模式（CDP）」嗎？',
    '前往步驟 3',
    '完成'
  );
  if (next === '前往步驟 3') {
    await runStep3CdpSetup(client, bridge);
  }
}

async function promptRelaunchWithCdp(
  client: DaemonClient,
  bridge: IdeBridge,
  cdpPort: number,
  reasonText: string
): Promise<void> {
  const choice = await vscode.window.showInformationMessage(
    `${reasonText}\n是否現在立即以 CDP 模式重啟 Antigravity IDE？（會正常關閉並自動重開目前工作區；若有未存檔檔案會先提示存檔）`,
    { modal: false },
    '🔄 立即以 CDP 模式重啟',
    '稍後手動重開'
  );
  if (choice !== '🔄 立即以 CDP 模式重啟') return;

  const execPath = resolveIdeExecPath();
  const res = await client.requestIdeCdpRelaunch(execPath, cdpPort, bridge.getWorkspacePaths());
  if (!res.ok) {
    vscode.window.showErrorMessage(`❌ 無法安排重啟：${res.error || '未知錯誤'}`);
    return;
  }

  await vscode.commands.executeCommand('workbench.action.quit');
}

/**
 * Step 3: Explain CDP vs Clipboard impact, create non-destructive shortcut, and offer 1-click relaunch
 */
export async function runStep3CdpSetup(
  client: DaemonClient,
  bridge: IdeBridge,
  onStatusRefresh?: () => void
): Promise<void> {
  const cfg = vscode.workspace.getConfiguration('agyTgRemote');
  const currentPort = cfg.get<number>('cdpPort', 9222);
  const cdpStatus = await bridge.checkCdpStatus();
  const existingShortcuts = listExistingCdpShortcuts();

  interface CdpChoice extends vscode.QuickPickItem {
    action: 'enable' | 'disable' | 'relaunch' | 'remove';
  }

  const items: CdpChoice[] = [
    {
      label: '$(zap) 啟用 CDP 模式（強烈推薦）',
      description: cdpStatus.reachable
        ? `🟢 目前已就緒 (127.0.0.1:${cdpStatus.port})`
        : `建立獨立捷徑「${SHORTCUT_DISPLAY_NAME}」，不動原檔`,
      detail:
        '優點：支援遠端 /new_topic 新對話接續、冷啟動免先點輸入框、鎖屏可用、不碰剪貼簿，並啟用遠端權限審批與互動提問卡片同步。僅綁定本機 127.0.0.1。',
      action: 'enable'
    },
    {
      label: '$(clippy) 停用 CDP（僅使用內建剪貼簿模式）',
      description: currentPort <= 0 ? '✅ 目前已選擇停用' : '免改任何啟動方式',
      detail:
        '限制：每次重開 IDE 後必須先手動點過目標對話輸入框一次才能收訊，且無法對 /new_topic 新對話接續回覆；鎖屏或動滑鼠可能失敗。',
      action: 'disable'
    }
  ];

  if (currentPort > 0 && !cdpStatus.reachable) {
    items.push({
      label: '$(sync) 立即以 CDP 模式重啟 Antigravity IDE',
      description: `使用 --remote-debugging-port=${currentPort} 重新開啟目前工作區`,
      detail: '不需手動全關重開，由本機 Daemon 於 IDE 退出後自動重啟。',
      action: 'relaunch'
    });
  }

  if (existingShortcuts.length > 0) {
    items.push({
      label: `$(trash) 移除獨立捷徑「${SHORTCUT_DISPLAY_NAME}」`,
      description: `已找到 ${existingShortcuts.length} 支由本擴展建立的捷徑`,
      detail: existingShortcuts.join(' · '),
      action: 'remove'
    });
  }

  const picked = await vscode.window.showQuickPick(items, {
    title: '步驟 3/3：遠端輸入模式（CDP 設定）',
    placeHolder: cdpStatus.reachable
      ? `目前狀態：⚡ CDP 已連線 (127.0.0.1:${cdpStatus.port})`
      : currentPort <= 0
        ? '目前狀態：📋 已停用 CDP（剪貼簿模式）'
        : `目前狀態：⚪ 尚未以 CDP 模式啟動 (Port ${currentPort})`
  });

  if (!picked) return;

  if (picked.action === 'disable') {
    await cfg.update('cdpPort', 0, vscode.ConfigurationTarget.Global);
    onStatusRefresh?.();
    vscode.window.showInformationMessage('已停用 CDP，之後將一律使用內建剪貼簿模式。');
    return;
  }

  if (picked.action === 'remove') {
    const removed = await removeCdpShortcuts();
    vscode.window.showInformationMessage(
      removed.length > 0
        ? `🗑️ 已移除 ${removed.length} 支獨立 CDP 捷徑（未動到任何原始捷徑）。`
        : '沒有找到可移除的 CDP 捷徑。'
    );
    return;
  }

  const targetPort = currentPort > 0 ? currentPort : 9222;
  if (currentPort <= 0) {
    await cfg.update('cdpPort', targetPort, vscode.ConfigurationTarget.Global);
    onStatusRefresh?.();
  }

  if (picked.action === 'relaunch') {
    await promptRelaunchWithCdp(client, bridge, targetPort, `將以 CDP Port ${targetPort} 重啟 IDE。`);
    return;
  }

  // action === 'enable': ask user where to place the distinct non-destructive shortcut
  const isWin = process.platform === 'win32';
  const isMac = process.platform === 'darwin';

  interface PlaceChoice extends vscode.QuickPickItem {
    placement: ShortcutPlacement | 'skip';
  }

  const placeItems: PlaceChoice[] = isMac
    ? [
        {
          label: `$(desktop-download) 建立桌面啟動捷徑「${SHORTCUT_DISPLAY_NAME}.command」`,
          description: '~/Desktop（不動原 App）',
          placement: 'desktop'
        },
        {
          label: '$(debug-restart) 暫不建立捷徑（僅啟用並詢問重啟）',
          placement: 'skip'
        }
      ]
    : [
        {
          label: `$(menu) ${isWin ? '開始選單（Start Menu）' : '應用程式選單（可釘選左側 Dock）'}`,
          description: `獨立名稱「${SHORTCUT_DISPLAY_NAME}」，不動原捷徑`,
          placement: 'menu'
        },
        {
          label: '$(desktop-download) 桌面（Desktop）',
          description: `在桌面建立獨立圖示「${SHORTCUT_DISPLAY_NAME}」`,
          placement: 'desktop'
        },
        {
          label: `$(layers) 兩者都要（${isWin ? '開始選單＋桌面' : '應用程式選單＋桌面'}）`,
          description: '方便隨時從選單或桌面啟動',
          placement: 'both'
        },
        {
          label: '$(debug-restart) 暫不建立捷徑（稍後自行啟動或僅本次重啟）',
          placement: 'skip'
        }
      ];

  const placePicked = await vscode.window.showQuickPick(placeItems, {
    title: `建立獨立 CDP 捷徑「${SHORTCUT_DISPLAY_NAME}」（不會修改原本的 Antigravity 捷徑）`,
    placeHolder: '選擇新捷徑的存放位置'
  });
  if (!placePicked) return;

  let summaryMsg = `✅ 已啟用 CDP 模式 (127.0.0.1:${targetPort})。`;
  if (placePicked.placement !== 'skip') {
    const created = await createCdpShortcuts(targetPort, placePicked.placement);
    if (!created.ok) {
      vscode.window.showErrorMessage(`❌ 建立捷徑失敗：${created.error || '未知錯誤'}`);
      return;
    }
    summaryMsg = `✅ 已建立獨立捷徑「${SHORTCUT_DISPLAY_NAME}」（${created.createdPaths.join('、')}）。`;
  }

  const latestCdp = await bridge.checkCdpStatus();
  onStatusRefresh?.();

  if (latestCdp.reachable) {
    vscode.window.showInformationMessage(`${summaryMsg} 目前 IDE 已啟用 CDP，不需重啟！`);
  } else {
    await promptRelaunchWithCdp(client, bridge, targetPort, summaryMsg);
  }
}

export async function runConfigureWizard(
  context: vscode.ExtensionContext,
  client: DaemonClient,
  bridge: IdeBridge
): Promise<void> {
  const status = client.getLastStatus();
  if (!status?.botTokenConfigured) {
    await runStep1BotToken(context, client);
  } else if (!status.lobbyBound) {
    await runStep2BindLobby(context, client, bridge);
  } else {
    await runStep3CdpSetup(client, bridge);
  }
}

export async function runConnectionTest(
  context: vscode.ExtensionContext,
  client: DaemonClient
): Promise<void> {
  const cfg = await readExtensionConfig(context);
  const res = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: '正在測試 Telegram Bot 連線...' },
    () => client.testTelegram(cfg.telegramBotToken, cfg.telegramChatId)
  );

  if (res.ok) {
    const chatPart = res.chatTitle
      ? `｜群組：${res.chatTitle} (${res.isForum ? 'Forum Topics 已開啟' : '⚠️ 尚未開啟 Forum Topics'})`
      : '（尚未綁定 Supergroup，請在群組打 /bind_lobby）';
    vscode.window.showInformationMessage(`✅ Telegram 連線成功：@${res.botUsername}${chatPart}`);
  } else {
    vscode.window.showErrorMessage(`❌ Telegram 連線失敗：${res.error || '未知錯誤'}`);
  }
}

export async function runResetLocalData(
  context: vscode.ExtensionContext,
  client: DaemonClient
): Promise<void> {
  const homeDir = client.getHomeDir();
  const existingShortcuts = listExistingCdpShortcuts();
  const shortcutSummary =
    existingShortcuts.length > 0
      ? `\n• 移除 ${existingShortcuts.length} 個獨立 CDP 捷徑（${SHORTCUT_DISPLAY_NAME}）`
      : '';

  const confirm = await vscode.window.showWarningMessage(
    '確定要徹底重置並清理所有 Agy-TGR 本機資料嗎？（反安裝前使用）',
    {
      modal: true,
      detail:
        `此操作將會：\n` +
        `• 停止本機單例 Daemon 並中斷遠端同步${shortcutSummary}\n` +
        `• 清除系統金鑰圈中的 Telegram Bot Token 與 VS Code 內所有 agyTgRemote.* 設定\n` +
        `• 刪除本機狀態目錄：${homeDir}（含 config.json、sync_map.json、daemon.log）\n\n` +
        `不會刪除任何 Antigravity 對話紀錄或 Telegram 群組歷史訊息。`
    },
    '確認徹底清理'
  );

  if (confirm !== '確認徹底清理') return;

  const settingKeys = [
    'telegramChatId',
    'telegramUsername',
    'telegramUserId',
    'activeTimeoutMinutes',
    'pullPageSize',
    'daemonPort',
    'cdpPort',
    'remoteModePrompt'
  ];

  const results: string[] = [];

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: '正在清理 Agy-TGR 本機資料與捷徑...' },
    async () => {
      // 1. Stop Daemon & suppress auto-reconnect so ~/.antigravity-tg-remote isn't recreated
      try {
        await client.stopAndDetachForCleanup();
        results.push('已停止 Daemon');
      } catch {
        results.push('Daemon 停止略過');
      }

      // 2. Remove all standalone CDP shortcuts
      try {
        const removedPaths = await removeCdpShortcuts();
        if (removedPaths.length > 0) {
          results.push(`已移除 ${removedPaths.length} 個 CDP 捷徑`);
        }
      } catch {
        // Ignore shortcut cleanup error
      }

      // 3. Clear Bot Token from SecretStorage
      try {
        await context.secrets.delete(BOT_TOKEN_SECRET_KEY);
        results.push('已清除 Bot Token');
      } catch {
        // Ignore secret delete error
      }

      // 4. Reset all agyTgRemote.* settings (Global + Workspace only if explicitly set)
      const cfg = vscode.workspace.getConfiguration('agyTgRemote');
      for (const key of settingKeys) {
        const inspected = cfg.inspect(key);
        if (inspected?.globalValue !== undefined) {
          await cfg.update(key, undefined, vscode.ConfigurationTarget.Global);
        }
        if (inspected?.workspaceValue !== undefined) {
          await cfg.update(key, undefined, vscode.ConfigurationTarget.Workspace);
        }
      }
      results.push('已重設擴展設定');

      // 5. Remove ~/.antigravity-tg-remote/ directory
      try {
        if (fs.existsSync(homeDir)) {
          fs.rmSync(homeDir, { recursive: true, force: true });
          results.push('已刪除本機資料目錄');
        }
      } catch (err) {
        vscode.window.showWarningMessage(
          `⚠️ 無法完整刪除目錄 ${homeDir}：${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  );

  vscode.window.showInformationMessage(
    `✅ 本機資料清理完成（${results.join('、')}）！現在可直接解除安裝擴展；若未來要重新使用，請重載視窗或於控制選單點「重啟本機單例 Daemon」。`
  );
}

export async function openControlMenu(
  context: vscode.ExtensionContext,
  client: DaemonClient,
  bridge: IdeBridge,
  onStatusRefresh?: () => void
): Promise<void> {
  const status = client.getLastStatus();
  const cdp = await bridge.checkCdpStatus();
  const notifyLabel = status?.globalNotifyOnce ? '🔔 開啟中（點擊關閉）' : '🔕 關閉中（點擊開啟）';
  const isPaused = Boolean(status?.servicePaused);

  const cdpDesc =
    cdp.port <= 0
      ? '📋 已停用（僅用剪貼簿模式）'
      : cdp.reachable
        ? `🟢 已就緒 (127.0.0.1:${cdp.port})`
        : `⚪ 未啟用（點擊可建立捷徑或一鍵重啟）`;

  interface MenuItem extends vscode.QuickPickItem {
    action: string;
  }

  const items: MenuItem[] = [
    {
      label: `${status?.globalNotifyOnce ? '$(bell-dot)' : '$(bell-slash)'} 切換 Notify-Once（下次強制 @tag 通知）`,
      description: notifyLabel,
      action: 'toggleNotifyOnce'
    },
    {
      label: isPaused ? '$(play) 恢復遠端同步服務' : '$(debug-pause) 暫停遠端同步服務',
      description: isPaused
        ? '⏸️ 目前已暫停（點擊立刻恢復 Bot Polling 與背景同步）'
        : '🟢 運行中（點擊可免重載 IDE 暫停 Bot 與同步）',
      action: 'toggleService'
    },
    {
      label: '$(rocket) 步驟 1：設定 Bot Token',
      description: status?.botTokenConfigured
        ? `✅ 已設定${status.botUsername ? ` (@${status.botUsername})` : ''}`
        : '尚未設定（填 Token 即啟用 /whoami 與 /bind_lobby）',
      action: 'step1'
    },
    {
      label: '$(key) 步驟 2：綁定控制大廳與帳號',
      description: status?.pendingBindAvailable
        ? '🟢 已有待確認的 /bind_lobby 驗證碼！點擊輸入'
        : status?.lobbyBound
          ? `✅ 已綁定 (大廳 Topic: ${status.lobbyTopicId ?? 'General'})`
          : '先在群組大廳執行 /bind_lobby 再點此完成',
      action: 'step2'
    },
    {
      label: '$(zap) 步驟 3：遠端輸入模式（CDP 設定與捷徑）',
      description: cdpDesc,
      action: 'step3'
    },
    {
      label: '$(plug) 測試 Telegram Bot 連線',
      description: status?.botUsername ? `@${status.botUsername}` : '驗證 Token 與 Supergroup Forum',
      action: 'test'
    },
    {
      label: '$(sliders) 開啟 VS Code 擴展設定頁面',
      description: 'Active Timeout / link_topic 每頁筆數 / Port 等進階設定',
      action: 'openSettings'
    },
    {
      label: '$(output) 查看本機 Daemon 日誌',
      description: status ? `PID ${status.pid} · ${status.connectedWindows} 視窗連線中` : '未連線',
      action: 'openLog'
    },
    {
      label: '$(refresh) 重啟本機單例 Daemon',
      description: '套用 Port 變更或排除連線異常',
      action: 'restart'
    },
    {
      label: '$(trash) 徹底重置並清理本機資料（反安裝前用）',
      description: '停止 Daemon、移除 CDP 捷徑、清除設定與 ~/.antigravity-tg-remote/',
      action: 'resetLocalData'
    }
  ];

  const picked = await vscode.window.showQuickPick(items, {
    title: 'Antigravity-Telegram-Remote (Agy-TGR) 控制選單',
    placeHolder: status
      ? isPaused
        ? `Daemon 運行中（遠端同步已暫停 · ${status.connectedWindows} 個視窗）`
        : `Daemon 運行中 (127.0.0.1:${status.port} · ${status.connectedWindows} 個視窗)`
      : 'Daemon 尚未連線'
  });

  if (!picked) return;

  switch (picked.action) {
    case 'toggleNotifyOnce':
      client.toggleNotifyOnce();
      break;
    case 'toggleService':
      await vscode.commands.executeCommand('agyTgRemote.toggleRemoteService');
      break;
    case 'step1':
      await runStep1BotToken(context, client);
      break;
    case 'step2':
      await runStep2BindLobby(context, client, bridge);
      break;
    case 'step3':
      await runStep3CdpSetup(client, bridge, onStatusRefresh);
      break;
    case 'test':
      await runConnectionTest(context, client);
      break;
    case 'openSettings':
      await vscode.commands.executeCommand('workbench.action.openSettings', '@ext:johnnydo.antigravity-telegram-remote');
      break;
    case 'openLog':
      await vscode.commands.executeCommand('agyTgRemote.openDaemonLog');
      break;
    case 'restart':
      await vscode.commands.executeCommand('agyTgRemote.restartDaemon');
      break;
    case 'resetLocalData':
      await runResetLocalData(context, client);
      break;
  }
}
