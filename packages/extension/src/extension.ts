import fs from 'node:fs';
import * as vscode from 'vscode';
import {
  isLocaleSetting,
  resolveLocale,
  t,
  type DaemonStatusSnapshot,
  type LocaleSetting,
  type SupportedLocale
} from '@agy-tg/shared';
import { DaemonClient } from './daemon-client.js';
import { IdeBridge } from './ide-bridge.js';
import {
  openControlMenu,
  readExtensionConfig,
  runConfigureWizard,
  runConnectionTest,
  runLanguagePicker,
  runResetLocalData,
  runStep3CdpSetup
} from './settings-ui.js';
import { StatusBarController } from './status-bar.js';

let client: DaemonClient | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const pkg = context.extension.packageJSON as { version?: string };
  const extensionVersion = pkg.version || '0.7.1';

  const getFallbackLanguageSetting = (): LocaleSetting => {
    const raw = vscode.workspace.getConfiguration('agyTgRemote').get<string>('language', 'auto');
    return isLocaleSetting(raw) ? raw : 'auto';
  };

  const getLocale = (): SupportedLocale =>
    client?.getEffectiveLocale() ?? resolveLocale(getFallbackLanguageSetting(), vscode.env.language);

  const bridge = new IdeBridge({
    extensionPath: context.extensionPath,
    getCdpPort: () => vscode.workspace.getConfiguration('agyTgRemote').get<number>('cdpPort', 9222),
    getLocale
  });
  const statusBar = new StatusBarController(getLocale);

  let cachedCdpInfo: { port: number; reachable: boolean } | undefined;
  let lastSeenDaemonLanguage: LocaleSetting | null = null;
  let syncingLanguageSetting = false;

  const syncLocalLanguageSetting = async (lang: LocaleSetting): Promise<void> => {
    const cfg = vscode.workspace.getConfiguration('agyTgRemote');
    const current = cfg.get<string>('language', 'auto');
    if (current === lang) return;
    syncingLanguageSetting = true;
    try {
      await cfg.update('language', lang, vscode.ConfigurationTarget.Global);
    } catch {
      // VS Code's configuration registry may not have reloaded newly added schema keys until Reload Window.
      // Daemon's config.json already persists the selection and will mirror back on the next reload.
    } finally {
      setTimeout(() => {
        syncingLanguageSetting = false;
      }, 250);
    }
  };

  const refreshCdpAndRender = async (status?: DaemonStatusSnapshot | null) => {
    try {
      const cdp = await bridge.checkCdpStatus();
      cachedCdpInfo = { port: cdp.port, reachable: cdp.reachable };
    } catch {
      cachedCdpInfo = undefined;
    }
    const targetStatus = status ?? client?.getLastStatus();
    if (targetStatus) {
      statusBar.renderStatus(targetStatus, cachedCdpInfo);
    }
  };

  client = new DaemonClient({
    extensionPath: context.extensionPath,
    extensionVersion,
    getDaemonPort: () => vscode.workspace.getConfiguration('agyTgRemote').get<number>('daemonPort', 48921),
    getIdeLanguage: () => vscode.env.language || '',
    getFallbackLanguageSetting,
    getInitialConfigPatch: () => readExtensionConfig(context),
    bridge
  });

  client.on('status', (status: DaemonStatusSnapshot) => {
    statusBar.renderStatus(status, cachedCdpInfo);
    if (!cachedCdpInfo) {
      void refreshCdpAndRender(status);
    }

    // Bidirectionally mirror language changes (e.g. from Telegram /lang or another IDE window) into VS Code settings
    if (isLocaleSetting(status.language)) {
      const cfg = vscode.workspace.getConfiguration('agyTgRemote');
      const inspected = cfg.inspect<string>('language');
      const hasExplicitLocal =
        inspected?.globalValue !== undefined || inspected?.workspaceValue !== undefined;
      const changedSinceLastSnapshot =
        lastSeenDaemonLanguage !== null && status.language !== lastSeenDaemonLanguage;
      const shouldAdoptPersistedDaemonLang =
        lastSeenDaemonLanguage === null && !hasExplicitLocal && status.language !== 'auto';

      lastSeenDaemonLanguage = status.language;
      if (changedSinceLastSnapshot || shouldAdoptPersistedDaemonLang) {
        void syncLocalLanguageSetting(status.language);
      }
    }
  });

  client.on('connectionChanged', (connected: boolean, reason?: string) => {
    if (!connected) {
      lastSeenDaemonLanguage = null;
      statusBar.renderDisconnected(reason);
    } else {
      void refreshCdpAndRender();
    }
  });

  context.subscriptions.push(
    statusBar,
    { dispose: () => client?.dispose() },
    vscode.commands.registerCommand('agyTgRemote.toggleNotifyOnce', () => {
      if (!client?.isConnected()) {
        vscode.window.showWarningMessage(t(getLocale(), 'ext.cmd.daemonNotConnected'));
        return;
      }
      client.toggleNotifyOnce();
    }),
    vscode.commands.registerCommand('agyTgRemote.toggleRemoteService', () => {
      if (!client?.isConnected()) {
        vscode.window.showWarningMessage(t(getLocale(), 'ext.cmd.daemonNotConnected'));
        return;
      }
      const nextPaused = !client.getLastStatus()?.servicePaused;
      client.toggleServicePaused(nextPaused);
      vscode.window.showInformationMessage(
        t(getLocale(), nextPaused ? 'ext.cmd.servicePaused' : 'ext.cmd.serviceResumed')
      );
    }),
    vscode.commands.registerCommand('agyTgRemote.openMenu', () => {
      if (client) {
        return openControlMenu(
          context,
          client,
          bridge,
          () => void refreshCdpAndRender(),
          syncLocalLanguageSetting
        );
      }
    }),
    vscode.commands.registerCommand('agyTgRemote.configureSettings', () => {
      if (client) {
        return runConfigureWizard(context, client, bridge);
      }
    }),
    vscode.commands.registerCommand('agyTgRemote.setupCdp', () => {
      if (client) {
        return runStep3CdpSetup(client, bridge, () => void refreshCdpAndRender());
      }
    }),
    vscode.commands.registerCommand('agyTgRemote.selectLanguage', () => {
      if (client) {
        return runLanguagePicker(client, syncLocalLanguageSetting);
      }
    }),
    vscode.commands.registerCommand('agyTgRemote.testConnection', () => {
      if (client) {
        return runConnectionTest(context, client);
      }
    }),
    vscode.commands.registerCommand('agyTgRemote.restartDaemon', async () => {
      if (!client) return;
      const locale = getLocale();
      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: t(locale, 'ext.cmd.restartingDaemon') },
        () => client!.restartDaemon()
      );
      vscode.window.showInformationMessage(t(getLocale(), 'ext.cmd.daemonRestarted'));
    }),
    vscode.commands.registerCommand('agyTgRemote.openDaemonLog', async () => {
      const logPath = client?.getLogPath();
      if (!logPath || !fs.existsSync(logPath)) {
        vscode.window.showInformationMessage(t(getLocale(), 'ext.cmd.noDaemonLog'));
        return;
      }
      const doc = await vscode.workspace.openTextDocument(logPath);
      await vscode.window.showTextDocument(doc);
    }),
    vscode.commands.registerCommand('agyTgRemote.resetLocalData', () => {
      if (client) {
        return runResetLocalData(context, client);
      }
    }),
    vscode.workspace.onDidChangeConfiguration(async (e) => {
      if (e.affectsConfiguration('agyTgRemote') && client) {
        const langChanged = e.affectsConfiguration('agyTgRemote.language');
        if (langChanged && syncingLanguageSetting) {
          return;
        }
        const patch = await readExtensionConfig(context, { includeUnsetLanguage: langChanged });
        client.pushConfig(patch);
        await refreshCdpAndRender();
      }
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      void client?.sendWindowRegistration();
    })
  );

  void client.connect();
}

export function deactivate(): void {
  client?.dispose();
  client = undefined;
}
