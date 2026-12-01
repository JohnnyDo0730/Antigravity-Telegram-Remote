import * as vscode from 'vscode';
import type { DaemonStatusSnapshot } from '@agy-tg/shared';

export class StatusBarController implements vscode.Disposable {
  private readonly menuItem: vscode.StatusBarItem;

  constructor() {
    this.menuItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.menuItem.command = 'agyTgRemote.openMenu';
    this.renderDisconnected();
    this.menuItem.show();
  }

  renderStatus(status: DaemonStatusSnapshot, cdpInfo?: { port: number; reachable: boolean }): void {
    const activeLabel = status.activeTopics > 0 ? ` (${status.activeTopics} active)` : '';
    let menuText: string;

    if (status.servicePaused) {
      menuText = '$(debug-pause) Agy-TGR (已暫停)';
      this.menuItem.backgroundColor = undefined;
    } else if (status.pendingBindAvailable) {
      menuText = '$(key) Agy-TGR (待確認驗證碼)';
      this.menuItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    } else if (status.botRunning && !status.lobbyBound) {
      menuText = '$(key) Agy-TGR (待綁定大廳)';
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
      menuText = '$(gear) Agy-TGR (未設定)';
      this.menuItem.backgroundColor = undefined;
    }
    this.menuItem.text = menuText;

    const botStateLine = status.servicePaused
      ? '遠端同步服務: ⏸️ 已手動暫停（Bot Polling 與背景監聽已停止，點擊選單即可恢復）'
      : status.botRunning
        ? status.lobbyBound
          ? `Telegram Bot: 🟢 Polling (@${status.botUsername || 'connected'}) · 大廳 Topic: ${status.lobbyTopicId ?? 'General'}`
          : `Telegram Bot: 🟡 已上線 (@${status.botUsername || 'connected'})，僅開放 /whoami 與 /bind_lobby（待完成步驟 2）`
        : status.botTokenConfigured
          ? 'Telegram Bot: 🟡 已設定 Token（連線異常或啟動中，請查日誌）'
          : 'Telegram Bot: ⚪ 尚未設定（點擊進入步驟 1：設定 Bot Token）';

    const cdpLine = cdpInfo
      ? cdpInfo.port <= 0
        ? '遠端輸入模式: 📋 剪貼簿模式（已停用 CDP）'
        : cdpInfo.reachable
          ? `遠端輸入模式: ⚡ CDP 已就緒 (127.0.0.1:${cdpInfo.port})`
          : `遠端輸入模式: ⚪ CDP 未啟動 (127.0.0.1:${cdpInfo.port}) — 點擊選單可一鍵設定`
      : '';

    const lines = [
      `Antigravity-Telegram-Remote (Agy-TGR) v${status.version}`,
      `Daemon PID: ${status.pid} (127.0.0.1:${status.port}) · 已連線視窗: ${status.connectedWindows}`,
      `Notify-Once: ${status.globalNotifyOnce ? '🔔 開啟中（下次將 @tag 提醒）' : '🔕 關閉'}`,
      `Topics: ${status.activeTopics} active / ${status.totalTopics} total`,
      botStateLine,
      ...(cdpLine ? [cdpLine] : []),
      '點擊開啟控制選單（含切換 Notify-Once 與設定）'
    ];
    this.menuItem.tooltip = lines.join('\n');
  }

  renderDisconnected(reason?: string): void {
    this.menuItem.backgroundColor = undefined;
    if (reason === 'cleaned') {
      this.menuItem.text = '$(circle-slash) Agy-TGR (已清理)';
      this.menuItem.tooltip =
        '本機資料與捷徑已徹底清理，現在可直接解除安裝擴展；若需重新啟用，請點此重啟 Daemon 或重新載入視窗。';
      return;
    }
    this.menuItem.text = '$(sync~spin) Agy-TGR';
    this.menuItem.tooltip = reason
      ? `尚未連線本機 Daemon (${reason})，點擊開啟選單或重啟 Daemon`
      : '正在啟動或連線本機 Daemon...';
  }

  dispose(): void {
    this.menuItem.dispose();
  }
}
