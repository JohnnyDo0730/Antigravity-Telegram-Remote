import * as vscode from 'vscode';
import { t, type DaemonStatusSnapshot, type SupportedLocale } from '@agy-tg/shared';

export class StatusBarController implements vscode.Disposable {
  private readonly menuItem: vscode.StatusBarItem;

  constructor(private readonly getLocale: () => SupportedLocale) {
    this.menuItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.menuItem.command = 'agyTgRemote.openMenu';
    this.renderDisconnected();
    this.menuItem.show();
  }

  renderStatus(status: DaemonStatusSnapshot, cdpInfo?: { port: number; reachable: boolean }): void {
    const locale = status.effectiveLocale ?? this.getLocale();
    const activeLabel = status.activeTopics > 0 ? ` (${status.activeTopics} active)` : '';
    let menuText: string;

    if (status.servicePaused) {
      menuText = t(locale, 'ext.sb.paused');
      this.menuItem.backgroundColor = undefined;
    } else if (status.pendingBindAvailable) {
      menuText = t(locale, 'ext.sb.pendingBind');
      this.menuItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    } else if (status.botRunning && !status.lobbyBound) {
      menuText = t(locale, 'ext.sb.awaitLobby');
      this.menuItem.backgroundColor = undefined;
    } else if (status.globalNotifyOnce) {
      menuText = `$(bell-dot) Agy-TGR${activeLabel}`;
      this.menuItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    } else if (status.botRunning) {
      menuText = `$(radio-tower) Agy-TGR${activeLabel}`;
      this.menuItem.backgroundColor = undefined;
    } else if (status.botTokenConfigured) {
      menuText = '$(warning) Agy-TGR';
      this.menuItem.backgroundColor = undefined;
    } else {
      menuText = t(locale, 'ext.sb.notConfigured');
      this.menuItem.backgroundColor = undefined;
    }
    this.menuItem.text = menuText;

    const botStateLine = status.servicePaused
      ? t(locale, 'ext.sb.tooltip.botPaused')
      : status.botRunning
        ? status.lobbyBound
          ? t(locale, 'ext.sb.tooltip.botPolling', {
              username: status.botUsername || 'connected',
              lobby: status.lobbyTopicId ?? t(locale, 'common.general')
            })
          : t(locale, 'ext.sb.tooltip.botStep2', { username: status.botUsername || 'connected' })
        : status.botTokenConfigured
          ? t(locale, 'ext.sb.tooltip.botTokenErr')
          : t(locale, 'ext.sb.tooltip.botUnset');

    const cdpLine = cdpInfo
      ? cdpInfo.port <= 0
        ? t(locale, 'ext.sb.tooltip.cdpDisabled')
        : cdpInfo.reachable
          ? t(locale, 'ext.sb.tooltip.cdpReady', { port: cdpInfo.port })
          : t(locale, 'ext.sb.tooltip.cdpNotStarted', { port: cdpInfo.port })
      : '';

    const lines = [
      t(locale, 'ext.sb.tooltip.header', { version: status.version }),
      t(locale, 'ext.sb.tooltip.daemonLine', {
        pid: status.pid,
        port: status.port,
        windows: status.connectedWindows
      }),
      t(locale, 'ext.sb.tooltip.notifyLine', {
        state: status.globalNotifyOnce
          ? t(locale, 'ext.sb.tooltip.notifyOn')
          : t(locale, 'ext.sb.tooltip.notifyOff')
      }),
      t(locale, 'ext.sb.tooltip.topicsLine', {
        active: status.activeTopics,
        total: status.totalTopics
      }),
      botStateLine,
      ...(cdpLine ? [cdpLine] : []),
      t(locale, 'ext.sb.tooltip.footer')
    ];
    this.menuItem.tooltip = lines.join('\n');
  }

  renderDisconnected(reason?: string): void {
    const locale = this.getLocale();
    this.menuItem.backgroundColor = undefined;
    if (reason === 'cleaned') {
      this.menuItem.text = t(locale, 'ext.sb.cleaned');
      this.menuItem.tooltip = t(locale, 'ext.sb.tooltip.cleaned');
      return;
    }
    this.menuItem.text = '$(sync~spin) Agy-TGR';
    this.menuItem.tooltip = reason
      ? t(locale, 'ext.sb.tooltip.disconnectedReason', { reason })
      : t(locale, 'ext.sb.tooltip.connecting');
  }

  dispose(): void {
    this.menuItem.dispose();
  }
}
