import fs from 'node:fs';
import * as vscode from 'vscode';
import {
  SUPPORTED_LOCALES,
  formatLocaleSettingLabel,
  getLocaleMeta,
  isLocaleSetting,
  resolveLocale,
  t,
  type DaemonConfig,
  type LocaleSetting,
  type SupportedLocale
} from '@agy-tg/shared';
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

export async function readExtensionConfig(
  context: vscode.ExtensionContext,
  options?: { includeUnsetLanguage?: boolean }
): Promise<Partial<DaemonConfig>> {
  const cfg = vscode.workspace.getConfiguration('agyTgRemote');
  const botToken = (await context.secrets.get(BOT_TOKEN_SECRET_KEY)) || '';

  const patch: Partial<DaemonConfig> = {
    telegramBotToken: botToken,
    telegramChatId: cfg.get<string>('telegramChatId', '').trim(),
    telegramUsername: cfg.get<string>('telegramUsername', '').trim().replace(/^@/, ''),
    telegramUserId: cfg.get<string>('telegramUserId', '').trim(),
    activeTimeoutMinutes: cfg.get<number>('activeTimeoutMinutes', 30),
    pullPageSize: cfg.get<number>('pullPageSize', 8),
    daemonPort: cfg.get<number>('daemonPort', 48921),
    remoteModePrompt: cfg.get<string>('remoteModePrompt', '').trim(),
    ideLanguage: vscode.env.language || ''
  };

  const inspectedLang = cfg.inspect<string>('language');
  const hasExplicitLang =
    inspectedLang?.globalValue !== undefined || inspectedLang?.workspaceValue !== undefined;
  if (options?.includeUnsetLanguage || hasExplicitLang) {
    const rawLang = cfg.get<string>('language', 'auto');
    patch.language = isLocaleSetting(rawLang) ? rawLang : 'auto';
  }

  return patch;
}

export async function showTelegramGroupSetupGuide(
  locale: SupportedLocale,
  botUsername?: string
): Promise<void> {
  const botRef = botUsername ? `@${botUsername}` : t(locale, 'ext.guide.botFallback');
  await vscode.window.showInformationMessage(
    t(locale, 'ext.guide.title'),
    {
      modal: true,
      detail: t(locale, 'ext.guide.detail', { botRef })
    },
    t(locale, 'common.gotIt')
  );
}

export async function runLanguagePicker(
  client: DaemonClient,
  onSyncLocalSetting?: (lang: LocaleSetting) => Promise<void>
): Promise<void> {
  const locale = client.getEffectiveLocale();
  const currentSetting = client.getLanguageSetting();
  const currentLabel = formatLocaleSettingLabel(currentSetting, locale);
  const autoResolved = resolveLocale('auto', vscode.env.language);
  const autoResolvedMeta = getLocaleMeta(autoResolved);

  interface LangItem extends vscode.QuickPickItem {
    value: LocaleSetting;
  }

  const items: LangItem[] = [
    {
      label: `${currentSetting === 'auto' ? '$(check) ' : '$(globe) '}${t(locale, 'locale.auto')}`,
      description: t(locale, 'ext.lang.autoDesc', { resolved: autoResolvedMeta.nativeName }),
      value: 'auto'
    },
    ...SUPPORTED_LOCALES.map((meta) => ({
      label: `${currentSetting === meta.code ? '$(check) ' : '$(symbol-string) '}${meta.nativeName}`,
      description: meta.englishName === meta.nativeName ? meta.code : `${meta.englishName} (${meta.code})`,
      value: meta.code as LocaleSetting
    }))
  ];

  const picked = await vscode.window.showQuickPick(items, {
    title: t(locale, 'ext.lang.title'),
    placeHolder: t(locale, 'ext.lang.placeholder', { current: currentLabel })
  });
  if (!picked) return;

  // Always notify Daemon first so config.json, Telegram, and all connected IDE windows switch immediately.
  client.setLanguage(picked.value, vscode.env.language);

  if (onSyncLocalSetting) {
    await onSyncLocalSetting(picked.value);
  } else {
    try {
      const cfg = vscode.workspace.getConfiguration('agyTgRemote');
      await cfg.update('language', picked.value, vscode.ConfigurationTarget.Global);
    } catch {
      // Ignore if VS Code configuration registry hasn't reloaded the newly added setting schema yet.
    }
  }

  const nextEffective = resolveLocale(picked.value, vscode.env.language);
  const nextLabel = formatLocaleSettingLabel(picked.value, nextEffective);
  vscode.window.showInformationMessage(t(nextEffective, 'ext.lang.switched', { label: nextLabel }));
}

/**
 * Step 1: Only enter Bot Token -> Bot immediately comes online with /whoami & /bind_lobby
 */
export async function runStep1BotToken(
  context: vscode.ExtensionContext,
  client: DaemonClient
): Promise<void> {
  const locale = client.getEffectiveLocale();
  const existingToken = (await context.secrets.get(BOT_TOKEN_SECRET_KEY)) || '';

  const tokenInput = await vscode.window.showInputBox({
    title: t(locale, 'ext.step1.title'),
    prompt: existingToken
      ? t(locale, 'ext.step1.promptExisting')
      : t(locale, 'ext.step1.promptNew'),
    password: true,
    ignoreFocusOut: true
  });
  if (tokenInput === undefined) return;

  const finalToken = tokenInput.trim() || existingToken;
  if (!finalToken) {
    vscode.window.showWarningMessage(t(locale, 'ext.step1.emptyWarn'));
    return;
  }
  if (tokenInput.trim()) {
    await context.secrets.store(BOT_TOKEN_SECRET_KEY, finalToken);
  }

  client.pushConfig({ telegramBotToken: finalToken });

  const testRes = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: t(locale, 'ext.step1.progress') },
    () => client.testTelegram(finalToken, '')
  );

  if (testRes.ok) {
    const btnGuide = t(locale, 'ext.step1.btnGuide');
    const picked = await vscode.window.showInformationMessage(
      t(locale, 'ext.step1.success', { username: testRes.botUsername || '' }),
      btnGuide,
      t(locale, 'common.gotIt')
    );
    if (picked === btnGuide) {
      await showTelegramGroupSetupGuide(locale, testRes.botUsername);
    }
  } else {
    vscode.window.showErrorMessage(
      t(locale, 'ext.step1.fail', { err: testRes.error || t(locale, 'common.unknownError') })
    );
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
  const locale = client.getEffectiveLocale();
  const status = client.getLastStatus();
  if (!status?.botTokenConfigured) {
    const btnGoStep1 = t(locale, 'ext.step2.btnGoStep1');
    const goStep1 = await vscode.window.showWarningMessage(t(locale, 'ext.step2.needStep1'), btnGoStep1);
    if (goStep1 === btnGoStep1) {
      await runStep1BotToken(context, client);
    }
    return;
  }

  const mode = await vscode.window.showQuickPick(
    [
      {
        label: t(locale, 'ext.step2.optCodeLabel'),
        description: status.pendingBindAvailable
          ? t(locale, 'ext.step2.optCodePending')
          : t(locale, 'ext.step2.optCodeHint'),
        id: 'code'
      },
      {
        label: t(locale, 'ext.step2.optGuideLabel'),
        description: t(locale, 'ext.step2.optGuideDesc'),
        id: 'guide'
      },
      {
        label: t(locale, 'ext.step2.optManualLabel'),
        description: t(locale, 'ext.step2.optManualDesc'),
        id: 'manual'
      }
    ],
    {
      title: t(locale, 'ext.step2.title'),
      placeHolder: t(locale, 'ext.step2.placeholder')
    }
  );
  if (!mode) return;

  if (mode.id === 'guide') {
    await showTelegramGroupSetupGuide(locale, status.botUsername);
    return;
  }

  const cfg = vscode.workspace.getConfiguration('agyTgRemote');

  if (mode.id === 'code') {
    const code = await vscode.window.showInputBox({
      title: t(locale, 'ext.step2.codeTitle'),
      prompt: t(locale, 'ext.step2.codePrompt'),
      placeHolder: t(locale, 'ext.step2.codePlaceholder'),
      ignoreFocusOut: true
    });
    if (!code || !code.trim()) return;

    const res = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: t(locale, 'ext.step2.verifying') },
      () => client.confirmLobbyBind(code.trim())
    );

    if (!res.ok) {
      vscode.window.showErrorMessage(
        t(locale, 'ext.step2.bindFail', { err: res.error || t(locale, 'common.unknownError') })
      );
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

    const group = res.chatTitle || res.chatId || '';
    const lobby = res.lobbyTopicId ?? t(locale, 'common.general');
    const cdp = await bridge.checkCdpStatus();
    if (!cdp.reachable) {
      const btnStep3 = t(locale, 'ext.step2.btnGoStep3Rec');
      const next = await vscode.window.showInformationMessage(
        t(locale, 'ext.step2.bindOkAskStep3', { group, lobby }),
        btnStep3,
        t(locale, 'ext.step2.btnLater')
      );
      if (next === btnStep3) {
        await runStep3CdpSetup(client, bridge);
      }
    } else {
      vscode.window.showInformationMessage(t(locale, 'ext.step2.bindOkCdpReady', { group, lobby }));
    }
    return;
  }

  // Manual entry mode
  const chatIdInput = await vscode.window.showInputBox({
    title: t(locale, 'ext.step2.manual1Title'),
    prompt: t(locale, 'ext.step2.manual1Prompt'),
    value: cfg.get<string>('telegramChatId', ''),
    ignoreFocusOut: true
  });
  if (chatIdInput === undefined) return;

  const usernameInput = await vscode.window.showInputBox({
    title: t(locale, 'ext.step2.manual2Title'),
    prompt: t(locale, 'ext.step2.manual2Prompt'),
    value: cfg.get<string>('telegramUsername', ''),
    ignoreFocusOut: true
  });
  if (usernameInput === undefined) return;

  const userIdInput = await vscode.window.showInputBox({
    title: t(locale, 'ext.step2.manual3Title'),
    prompt: t(locale, 'ext.step2.manual3Prompt'),
    value: cfg.get<string>('telegramUserId', ''),
    ignoreFocusOut: true
  });
  if (userIdInput === undefined) return;

  await cfg.update('telegramChatId', chatIdInput.trim(), vscode.ConfigurationTarget.Global);
  await cfg.update('telegramUsername', usernameInput.trim().replace(/^@/, ''), vscode.ConfigurationTarget.Global);
  await cfg.update('telegramUserId', userIdInput.trim(), vscode.ConfigurationTarget.Global);

  const patch = await readExtensionConfig(context);
  client.pushConfig(patch);

  const btnStep3 = t(locale, 'ext.step2.btnGoStep3');
  const next = await vscode.window.showInformationMessage(
    t(locale, 'ext.step2.manualSaved'),
    btnStep3,
    t(locale, 'common.done')
  );
  if (next === btnStep3) {
    await runStep3CdpSetup(client, bridge);
  }
}

async function promptRelaunchWithCdp(
  client: DaemonClient,
  bridge: IdeBridge,
  cdpPort: number,
  reasonText: string
): Promise<void> {
  const locale = client.getEffectiveLocale();
  const btnNow = t(locale, 'ext.step3.btnRelaunchNow');
  const choice = await vscode.window.showInformationMessage(
    t(locale, 'ext.step3.relaunchConfirm', { reason: reasonText }),
    { modal: false },
    btnNow,
    t(locale, 'ext.step3.btnRelaunchLater')
  );
  if (choice !== btnNow) return;

  const execPath = resolveIdeExecPath();
  const res = await client.requestIdeCdpRelaunch(execPath, cdpPort, bridge.getWorkspacePaths());
  if (!res.ok) {
    vscode.window.showErrorMessage(
      t(locale, 'ext.step3.relaunchFail', { err: res.error || t(locale, 'common.unknownError') })
    );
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
  const locale = client.getEffectiveLocale();
  const cfg = vscode.workspace.getConfiguration('agyTgRemote');
  const currentPort = cfg.get<number>('cdpPort', 9222);
  const cdpStatus = await bridge.checkCdpStatus();
  const existingShortcuts = listExistingCdpShortcuts();

  interface CdpChoice extends vscode.QuickPickItem {
    action: 'enable' | 'disable' | 'relaunch' | 'remove';
  }

  const items: CdpChoice[] = [
    {
      label: t(locale, 'ext.step3.optEnableLabel'),
      description: cdpStatus.reachable
        ? t(locale, 'ext.step3.optEnableReady', { port: cdpStatus.port })
        : t(locale, 'ext.step3.optEnableShortcut', { name: SHORTCUT_DISPLAY_NAME }),
      detail: t(locale, 'ext.step3.optEnableDetail'),
      action: 'enable'
    },
    {
      label: t(locale, 'ext.step3.optDisableLabel'),
      description:
        currentPort <= 0 ? t(locale, 'ext.step3.optDisableCurrent') : t(locale, 'ext.step3.optDisableHint'),
      detail: t(locale, 'ext.step3.optDisableDetail'),
      action: 'disable'
    }
  ];

  if (currentPort > 0 && !cdpStatus.reachable) {
    items.push({
      label: t(locale, 'ext.step3.optRelaunchLabel'),
      description: t(locale, 'ext.step3.optRelaunchDesc', { port: currentPort }),
      detail: t(locale, 'ext.step3.optRelaunchDetail'),
      action: 'relaunch'
    });
  }

  if (existingShortcuts.length > 0) {
    items.push({
      label: t(locale, 'ext.step3.optRemoveLabel', { name: SHORTCUT_DISPLAY_NAME }),
      description: t(locale, 'ext.step3.optRemoveDesc', { count: existingShortcuts.length }),
      detail: existingShortcuts.join(' · '),
      action: 'remove'
    });
  }

  const picked = await vscode.window.showQuickPick(items, {
    title: t(locale, 'ext.step3.title'),
    placeHolder: cdpStatus.reachable
      ? t(locale, 'ext.step3.statusReady', { port: cdpStatus.port })
      : currentPort <= 0
        ? t(locale, 'ext.step3.statusDisabled')
        : t(locale, 'ext.step3.statusNotStarted', { port: currentPort })
  });

  if (!picked) return;

  if (picked.action === 'disable') {
    await cfg.update('cdpPort', 0, vscode.ConfigurationTarget.Global);
    onStatusRefresh?.();
    vscode.window.showInformationMessage(t(locale, 'ext.step3.disabledDone'));
    return;
  }

  if (picked.action === 'remove') {
    const removed = await removeCdpShortcuts();
    vscode.window.showInformationMessage(
      removed.length > 0
        ? t(locale, 'ext.step3.removedDone', { count: removed.length })
        : t(locale, 'ext.step3.removedNone')
    );
    return;
  }

  const targetPort = currentPort > 0 ? currentPort : 9222;
  if (currentPort <= 0) {
    await cfg.update('cdpPort', targetPort, vscode.ConfigurationTarget.Global);
    onStatusRefresh?.();
  }

  if (picked.action === 'relaunch') {
    await promptRelaunchWithCdp(
      client,
      bridge,
      targetPort,
      t(locale, 'ext.step3.relaunchReason', { port: targetPort })
    );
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
          label: t(locale, 'ext.step3.macDesktopLabel', { name: SHORTCUT_DISPLAY_NAME }),
          description: t(locale, 'ext.step3.macDesktopDesc'),
          placement: 'desktop'
        },
        {
          label: t(locale, 'ext.step3.macSkipLabel'),
          placement: 'skip'
        }
      ]
    : [
        {
          label: `$(menu) ${isWin ? t(locale, 'ext.step3.menuWin') : t(locale, 'ext.step3.menuLinux')}`,
          description: t(locale, 'ext.step3.menuDesc', { name: SHORTCUT_DISPLAY_NAME }),
          placement: 'menu'
        },
        {
          label: t(locale, 'ext.step3.desktopLabel'),
          description: t(locale, 'ext.step3.desktopDesc', { name: SHORTCUT_DISPLAY_NAME }),
          placement: 'desktop'
        },
        {
          label: t(locale, 'ext.step3.bothLabel', {
            combo: isWin ? t(locale, 'ext.step3.bothWin') : t(locale, 'ext.step3.bothLinux')
          }),
          description: t(locale, 'ext.step3.bothDesc'),
          placement: 'both'
        },
        {
          label: t(locale, 'ext.step3.skipLabel'),
          placement: 'skip'
        }
      ];

  const placePicked = await vscode.window.showQuickPick(placeItems, {
    title: t(locale, 'ext.step3.placeTitle', { name: SHORTCUT_DISPLAY_NAME }),
    placeHolder: t(locale, 'ext.step3.placePlaceholder')
  });
  if (!placePicked) return;

  let summaryMsg = t(locale, 'ext.step3.enabledSummary', { port: targetPort });
  if (placePicked.placement !== 'skip') {
    const created = await createCdpShortcuts(targetPort, placePicked.placement, locale);
    if (!created.ok) {
      vscode.window.showErrorMessage(
        t(locale, 'ext.step3.shortcutFail', { err: created.error || t(locale, 'common.unknownError') })
      );
      return;
    }
    summaryMsg = t(locale, 'ext.step3.shortcutCreated', {
      name: SHORTCUT_DISPLAY_NAME,
      paths: created.createdPaths.join(', ')
    });
  }

  const latestCdp = await bridge.checkCdpStatus();
  onStatusRefresh?.();

  if (latestCdp.reachable) {
    vscode.window.showInformationMessage(t(locale, 'ext.step3.alreadyReachable', { summary: summaryMsg }));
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
  const locale = client.getEffectiveLocale();
  const cfg = await readExtensionConfig(context);
  const res = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: t(locale, 'ext.test.progress') },
    () => client.testTelegram(cfg.telegramBotToken, cfg.telegramChatId)
  );

  if (res.ok) {
    const chatPart = res.chatTitle
      ? t(locale, 'ext.test.chatPart', {
          title: res.chatTitle,
          forum: res.isForum ? t(locale, 'ext.test.forumOn') : t(locale, 'ext.test.forumOff')
        })
      : t(locale, 'ext.test.unboundPart');
    vscode.window.showInformationMessage(
      t(locale, 'ext.test.ok', { username: res.botUsername || '', chatPart })
    );
  } else {
    vscode.window.showErrorMessage(
      t(locale, 'ext.test.fail', { err: res.error || t(locale, 'common.unknownError') })
    );
  }
}

export async function runResetLocalData(
  context: vscode.ExtensionContext,
  client: DaemonClient
): Promise<void> {
  const locale = client.getEffectiveLocale();
  const homeDir = client.getHomeDir();
  const existingShortcuts = listExistingCdpShortcuts();
  const shortcutLine =
    existingShortcuts.length > 0
      ? t(locale, 'ext.reset.shortcutLine', {
          count: existingShortcuts.length,
          name: SHORTCUT_DISPLAY_NAME
        })
      : '';

  const btnConfirm = t(locale, 'ext.reset.btnConfirm');
  const confirm = await vscode.window.showWarningMessage(
    t(locale, 'ext.reset.confirmTitle'),
    {
      modal: true,
      detail: t(locale, 'ext.reset.detail', { shortcutLine, homeDir })
    },
    btnConfirm
  );

  if (confirm !== btnConfirm) return;

  const settingKeys = [
    'language',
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
    { location: vscode.ProgressLocation.Notification, title: t(locale, 'ext.reset.progress') },
    async () => {
      // 1. Stop Daemon & suppress auto-reconnect so ~/.antigravity-tg-remote isn't recreated
      try {
        await client.stopAndDetachForCleanup();
        results.push(t(locale, 'ext.reset.stepDaemon'));
      } catch {
        results.push(t(locale, 'ext.reset.stepDaemonSkip'));
      }

      // 2. Remove all standalone CDP shortcuts
      try {
        const removedPaths = await removeCdpShortcuts();
        if (removedPaths.length > 0) {
          results.push(t(locale, 'ext.reset.stepShortcuts', { count: removedPaths.length }));
        }
      } catch {
        // Ignore shortcut cleanup error
      }

      // 3. Clear Bot Token from SecretStorage
      try {
        await context.secrets.delete(BOT_TOKEN_SECRET_KEY);
        results.push(t(locale, 'ext.reset.stepToken'));
      } catch {
        // Ignore secret delete error
      }

      // 4. Reset all agyTgRemote.* settings (Global + Workspace only if explicitly set)
      const cfg = vscode.workspace.getConfiguration('agyTgRemote');
      for (const key of settingKeys) {
        try {
          const inspected = cfg.inspect(key);
          if (inspected?.globalValue !== undefined) {
            await cfg.update(key, undefined, vscode.ConfigurationTarget.Global);
          }
          if (inspected?.workspaceValue !== undefined) {
            await cfg.update(key, undefined, vscode.ConfigurationTarget.Workspace);
          }
        } catch {
          // Ignore unregistered setting keys during pre-reload cleanup
        }
      }
      results.push(t(locale, 'ext.reset.stepSettings'));

      // 5. Remove ~/.antigravity-tg-remote/ directory
      try {
        if (fs.existsSync(homeDir)) {
          fs.rmSync(homeDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
          results.push(t(locale, 'ext.reset.stepDir'));
        }
      } catch (err) {
        vscode.window.showWarningMessage(
          t(locale, 'ext.reset.dirFail', {
            homeDir,
            err: err instanceof Error ? err.message : String(err)
          })
        );
      }
    }
  );

  vscode.window.showInformationMessage(t(locale, 'ext.reset.done', { summary: results.join(' · ') }));
}

export async function openControlMenu(
  context: vscode.ExtensionContext,
  client: DaemonClient,
  bridge: IdeBridge,
  onStatusRefresh?: () => void,
  onSyncLocalLanguage?: (lang: LocaleSetting) => Promise<void>
): Promise<void> {
  const locale = client.getEffectiveLocale();
  const status = client.getLastStatus();
  const cdp = await bridge.checkCdpStatus();
  const notifyLabel = status?.globalNotifyOnce
    ? t(locale, 'ext.menu.notifyOnDesc')
    : t(locale, 'ext.menu.notifyOffDesc');
  const isPaused = Boolean(status?.servicePaused);
  const currentLangLabel = formatLocaleSettingLabel(client.getLanguageSetting(), locale);

  const cdpDesc =
    cdp.port <= 0
      ? t(locale, 'ext.menu.cdpDisabledDesc')
      : cdp.reachable
        ? t(locale, 'ext.menu.cdpReadyDesc', { port: cdp.port })
        : t(locale, 'ext.menu.cdpOffDesc');

  interface MenuItem extends vscode.QuickPickItem {
    action: string;
  }

  const items: MenuItem[] = [
    {
      label: `${status?.globalNotifyOnce ? '$(bell-dot)' : '$(bell-slash)'} ${t(locale, 'ext.menu.notifyLabel')}`,
      description: notifyLabel,
      action: 'toggleNotifyOnce'
    },
    {
      label: t(locale, 'ext.menu.langLabel'),
      description: t(locale, 'ext.menu.langDesc', { current: currentLangLabel }),
      action: 'selectLanguage'
    },
    {
      label: t(locale, 'ext.menu.step1Label'),
      description: status?.botTokenConfigured
        ? t(locale, 'ext.menu.step1SetDesc', {
            user: status.botUsername ? ` (@${status.botUsername})` : ''
          })
        : t(locale, 'ext.menu.step1UnsetDesc'),
      action: 'step1'
    },
    {
      label: t(locale, 'ext.menu.step2Label'),
      description: status?.pendingBindAvailable
        ? t(locale, 'ext.menu.step2PendingDesc')
        : status?.lobbyBound
          ? t(locale, 'ext.menu.step2BoundDesc', {
              lobby: status.lobbyTopicId ?? t(locale, 'common.general')
            })
          : t(locale, 'ext.menu.step2UnboundDesc'),
      action: 'step2'
    },
    {
      label: t(locale, 'ext.menu.step3Label'),
      description: cdpDesc,
      action: 'step3'
    },
    {
      label: t(locale, 'ext.menu.testLabel'),
      description: status?.botUsername ? `@${status.botUsername}` : t(locale, 'ext.menu.testUnsetDesc'),
      action: 'test'
    },
    {
      label: t(locale, 'ext.menu.settingsLabel'),
      description: t(locale, 'ext.menu.settingsDesc'),
      action: 'openSettings'
    },
    {
      label: t(locale, 'ext.menu.logLabel'),
      description: status
        ? t(locale, 'ext.menu.logOnlineDesc', { pid: status.pid, windows: status.connectedWindows })
        : t(locale, 'ext.menu.logOfflineDesc'),
      action: 'openLog'
    },
    {
      label: isPaused ? t(locale, 'ext.menu.resumeLabel') : t(locale, 'ext.menu.pauseLabel'),
      description: isPaused ? t(locale, 'ext.menu.resumeDesc') : t(locale, 'ext.menu.pauseDesc'),
      action: 'toggleService'
    },
    {
      label: t(locale, 'ext.menu.restartLabel'),
      description: t(locale, 'ext.menu.restartDesc'),
      action: 'restart'
    },
    {
      label: t(locale, 'ext.menu.resetLabel'),
      description: t(locale, 'ext.menu.resetDesc'),
      action: 'resetLocalData'
    }
  ];

  const picked = await vscode.window.showQuickPick(items, {
    title: t(locale, 'ext.menu.title'),
    placeHolder: status
      ? isPaused
        ? t(locale, 'ext.menu.placeholderPaused', { windows: status.connectedWindows })
        : t(locale, 'ext.menu.placeholderRunning', { port: status.port, windows: status.connectedWindows })
      : t(locale, 'ext.menu.placeholderOffline')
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
    case 'selectLanguage':
      await runLanguagePicker(client, onSyncLocalLanguage);
      break;
    case 'openSettings':
      await vscode.commands.executeCommand(
        'workbench.action.openSettings',
        '@ext:JohnnyDo0730.antigravity-telegram-remote'
      );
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
