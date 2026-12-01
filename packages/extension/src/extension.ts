import fs from 'node:fs';
import * as vscode from 'vscode';
import type { DaemonStatusSnapshot } from '@agy-tg/shared';
import { DaemonClient } from './daemon-client.js';
import { IdeBridge } from './ide-bridge.js';
import {
  openControlMenu,
  readExtensionConfig,
  runConfigureWizard,
  runConnectionTest,
  runResetLocalData,
  runStep3CdpSetup
} from './settings-ui.js';
import { StatusBarController } from './status-bar.js';

let client: DaemonClient | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const pkg = context.extension.packageJSON as { version?: string };
  const extensionVersion = pkg.version || '0.5.4';

  const bridge = new IdeBridge({
    extensionPath: context.extensionPath,
    getCdpPort: () => vscode.workspace.getConfiguration('agyTgRemote').get<number>('cdpPort', 9222)
  });
  const statusBar = new StatusBarController();

  let cachedCdpInfo: { port: number; reachable: boolean } | undefined;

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
    getInitialConfigPatch: () => readExtensionConfig(context),
    bridge
  });

  client.on('status', (status: DaemonStatusSnapshot) => {
    statusBar.renderStatus(status, cachedCdpInfo);
    if (!cachedCdpInfo) {
      void refreshCdpAndRender(status);
    }
  });

  client.on('connectionChanged', (connected: boolean, reason?: string) => {
    if (!connected) {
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
        vscode.window.showWarningMessage('尚未連線本機 Daemon，請稍候或重試。');
        return;
      }
      client.toggleNotifyOnce();
    }),
    vscode.commands.registerCommand('agyTgRemote.toggleRemoteService', () => {
      if (!client?.isConnected()) {
        vscode.window.showWarningMessage('尚未連線本機 Daemon，請稍候或重試。');
        return;
      }
      const nextPaused = !client.getLastStatus()?.servicePaused;
      client.toggleServicePaused(nextPaused);
      vscode.window.showInformationMessage(
        nextPaused
          ? '⏸️ 已暫停 Agy-TGR 遠端同步服務（Telegram Bot 與背景監聽已停止）。'
          : '▶️ 已恢復 Agy-TGR 遠端同步服務。'
      );
    }),
    vscode.commands.registerCommand('agyTgRemote.openMenu', () => {
      if (client) {
        return openControlMenu(context, client, bridge, () => void refreshCdpAndRender());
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
    vscode.commands.registerCommand('agyTgRemote.testConnection', () => {
      if (client) {
        return runConnectionTest(context, client);
      }
    }),
    vscode.commands.registerCommand('agyTgRemote.restartDaemon', async () => {
      if (!client) return;
      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: '正在重啟 Agy-TGR Daemon...' },
        () => client!.restartDaemon()
      );
      vscode.window.showInformationMessage('Agy-TGR Daemon 已重啟完成。');
    }),
    vscode.commands.registerCommand('agyTgRemote.openDaemonLog', async () => {
      const logPath = client?.getLogPath();
      if (!logPath || !fs.existsSync(logPath)) {
        vscode.window.showInformationMessage('尚未產生 Daemon 日誌檔案。');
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
        const patch = await readExtensionConfig(context);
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
