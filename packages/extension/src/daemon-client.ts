import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import {
  resolveLocale,
  t,
  type ClientToDaemonMessage,
  type ConfirmBindResult,
  type DaemonConfig,
  type DaemonMetadata,
  type DaemonStatusSnapshot,
  type DaemonToClientMessage,
  type LocaleSetting,
  type SupportedLocale,
  type TelegramTestResult
} from '@agy-tg/shared';
import { ensureDaemonRunning, getDaemonPaths, shutdownDaemon } from './daemon-launcher.js';
import type { IdeBridge } from './ide-bridge.js';

export class DaemonClient extends EventEmitter {
  private readonly windowId = crypto.randomUUID();
  private ws: WebSocket | null = null;
  private metadata: DaemonMetadata | null = null;
  private lastStatus: DaemonStatusSnapshot | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private disposed = false;
  private reconnectSuppressed = false;

  constructor(
    private readonly options: {
      extensionPath: string;
      extensionVersion: string;
      getDaemonPort: () => number;
      getIdeLanguage: () => string;
      getFallbackLanguageSetting: () => LocaleSetting;
      getInitialConfigPatch: () => Promise<Partial<DaemonConfig>>;
      bridge: IdeBridge;
    }
  ) {
    super();
  }

  getLastStatus(): DaemonStatusSnapshot | null {
    return this.lastStatus;
  }

  getEffectiveLocale(): SupportedLocale {
    if (this.lastStatus?.effectiveLocale) {
      return this.lastStatus.effectiveLocale;
    }
    return resolveLocale(this.options.getFallbackLanguageSetting(), this.options.getIdeLanguage());
  }

  getLanguageSetting(): LocaleSetting {
    return this.lastStatus?.language ?? this.options.getFallbackLanguageSetting();
  }

  isConnected(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  getLogPath(): string {
    return getDaemonPaths().logPath;
  }

  getHomeDir(): string {
    return getDaemonPaths().homeDir;
  }

  async connect(): Promise<void> {
    if (this.disposed) return;
    this.reconnectSuppressed = false;
    this.clearTimers();

    try {
      const port = this.options.getDaemonPort();
      this.metadata = await ensureDaemonRunning({
        extensionPath: this.options.extensionPath,
        port,
        expectedVersion: this.options.extensionVersion
      });
      await this.openWebSocket(this.metadata);
    } catch (err) {
      this.emit('connectionChanged', false, err instanceof Error ? err.message : String(err));
      this.scheduleReconnect();
    }
  }

  async restartDaemon(): Promise<void> {
    this.closeSocketOnly();
    await shutdownDaemon(this.metadata);
    this.metadata = null;
    await new Promise((r) => setTimeout(r, 350));
    await this.connect();
  }

  async sendWindowRegistration(): Promise<void> {
    if (!this.isConnected()) return;
    const creds = await this.options.bridge.getLsCredentials();
    this.sendMessage({
      type: 'window:register',
      windowId: this.windowId,
      workspacePaths: this.options.bridge.getWorkspacePaths(),
      lsPort: creds?.port,
      lsCsrfToken: creds?.csrfToken
    });
  }

  toggleNotifyOnce(value?: boolean): void {
    if (!this.isConnected()) return;
    this.sendMessage({ type: 'state:toggleNotifyOnce', value });
  }

  toggleServicePaused(value?: boolean): void {
    if (!this.isConnected()) return;
    this.sendMessage({ type: 'state:toggleServicePaused', value });
  }

  setLanguage(language: LocaleSetting, ideLanguage?: string): void {
    if (!this.isConnected()) return;
    this.sendMessage({ type: 'state:setLanguage', language, ideLanguage });
  }

  async stopAndDetachForCleanup(): Promise<void> {
    this.reconnectSuppressed = true;
    this.clearTimers();
    this.closeSocketOnly();
    await shutdownDaemon(this.metadata);
    this.metadata = null;
    this.lastStatus = null;
    this.emit('connectionChanged', false, 'cleaned');
  }

  pushConfig(patch: Partial<DaemonConfig>): void {
    if (!this.isConnected()) return;
    this.sendMessage({ type: 'config:update', patch });
  }

  async testTelegram(botToken?: string, chatId?: string): Promise<TelegramTestResult> {
    if (!this.metadata) {
      await this.connect();
    }
    if (!this.metadata) {
      return { ok: false, error: t(this.getEffectiveLocale(), 'ext.client.daemonNotStartedTest') };
    }
    const res = await fetch(`http://127.0.0.1:${this.metadata.port}/telegram/test`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.metadata.authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ botToken, chatId }),
      signal: AbortSignal.timeout(15_000)
    });
    return (await res.json()) as TelegramTestResult;
  }

  async confirmLobbyBind(code: string): Promise<ConfirmBindResult> {
    if (!this.metadata) {
      await this.connect();
    }
    if (!this.metadata) {
      return { ok: false, error: t(this.getEffectiveLocale(), 'ext.client.daemonNotStartedBind') };
    }
    const res = await fetch(`http://127.0.0.1:${this.metadata.port}/telegram/confirm-bind`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.metadata.authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ code }),
      signal: AbortSignal.timeout(15_000)
    });
    return (await res.json()) as ConfirmBindResult;
  }

  async requestIdeCdpRelaunch(
    execPath: string,
    cdpPort: number,
    workspacePaths: string[]
  ): Promise<{ ok: boolean; error?: string }> {
    if (!this.metadata) {
      await this.connect();
    }
    if (!this.metadata) {
      return { ok: false, error: t(this.getEffectiveLocale(), 'ext.client.daemonNotStartedRelaunch') };
    }
    const res = await fetch(`http://127.0.0.1:${this.metadata.port}/ide/relaunch-cdp`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.metadata.authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ execPath, cdpPort, workspacePaths }),
      signal: AbortSignal.timeout(5_000)
    });
    return (await res.json()) as { ok: boolean; error?: string };
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimers();
    this.closeSocketOnly();
  }

  private async openWebSocket(meta: DaemonMetadata): Promise<void> {
    this.closeSocketOnly();
    const url = `ws://127.0.0.1:${meta.port}/ws?token=${encodeURIComponent(meta.authToken)}`;

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;

      const onInitialError = (err: Error) => {
        ws.off('open', onOpen);
        reject(err);
      };

      const onOpen = async () => {
        ws.off('error', onInitialError);
        this.emit('connectionChanged', true);
        await this.sendWindowRegistration();

        try {
          const patch = await this.options.getInitialConfigPatch();
          if (Object.keys(patch).length > 0) {
            this.pushConfig(patch);
          }
        } catch {
          // Ignore config sync error on connect
        }

        this.heartbeatTimer = setInterval(() => {
          if (this.isConnected()) {
            this.sendMessage({ type: 'window:heartbeat', windowId: this.windowId });
          }
        }, 15_000);

        resolve();
      };

      ws.once('open', () => void onOpen());
      ws.once('error', onInitialError);

      ws.on('message', (raw) => {
        void this.handleIncoming(raw.toString('utf8'));
      });

      ws.on('close', () => {
        this.clearTimers();
        if (this.ws === ws) {
          this.ws = null;
        }
        this.emit('connectionChanged', false);
        if (!this.disposed && !this.reconnectSuppressed) {
          this.scheduleReconnect();
        }
      });

      ws.on('error', () => {
        // Handled by close event after initial open
      });
    });
  }

  private async handleIncoming(raw: string): Promise<void> {
    let msg: DaemonToClientMessage;
    try {
      msg = JSON.parse(raw) as DaemonToClientMessage;
    } catch {
      return;
    }

    if (msg.type === 'state:snapshot') {
      this.lastStatus = msg.status;
      this.emit('status', msg.status);
      return;
    }

    if (msg.type === 'rpc:request') {
      try {
        const data = await this.options.bridge.handleRpc(msg.method, msg.params);
        this.sendMessage({
          type: 'rpc:response',
          requestId: msg.requestId,
          ok: true,
          data
        });
      } catch (err) {
        this.sendMessage({
          type: 'rpc:response',
          requestId: msg.requestId,
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        });
      }
    }
  }

  private sendMessage(msg: ClientToDaemonMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectSuppressed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, 3_000);
  }

  private closeSocketOnly(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }

  private clearTimers(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
