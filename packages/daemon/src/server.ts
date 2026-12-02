import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import http from 'node:http';
import { URL } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  isLocaleSetting,
  type ClientToDaemonMessage,
  type ConfirmBindResult,
  type DaemonConfig,
  type DaemonStatusSnapshot,
  type IdeRpcMethod,
  type LocaleSetting,
  type SupportedLocale
} from '@agy-tg/shared';
import type { DaemonLogger } from './logger.js';
import type { StateManager } from './state.js';
import { testTelegramConfig } from './telegram-probe.js';
import type { WindowRegistry } from './window-registry.js';

export interface DaemonServerOptions {
  port: number;
  version: string;
  authToken: string;
  state: StateManager;
  registry: WindowRegistry;
  logger: DaemonLogger;
  getBotStatus?: () => { running: boolean; username?: string; pendingBindAvailable: boolean };
  onConfirmLobbyBind?: (code: string) => Promise<ConfirmBindResult>;
  onConfigUpdated?: () => void;
  onNotifyOnceChanged?: (enabled: boolean) => void;
  onServicePausedChanged?: (paused: boolean) => void;
  onLanguageChanged?: (locale: SupportedLocale) => void;
  onShutdownRequested: () => void;
}

export class DaemonServer {
  private readonly server: http.Server;
  private readonly wss: WebSocketServer;
  private readonly startedAt = new Date().toISOString();
  private readonly startedAtMs = Date.now();
  private boundPort: number;
  private cachedBotUsername?: string;

  constructor(private readonly opts: DaemonServerOptions) {
    this.boundPort = opts.port;
    this.server = http.createServer((req, res) => {
      this.handleHttp(req, res).catch((err) => {
        this.opts.logger.error('HTTP request error', {
          error: err instanceof Error ? err.message : String(err)
        });
        if (!res.headersSent) {
          this.sendJson(res, 500, { ok: false, error: 'Internal server error' });
        }
      });
    });

    this.wss = new WebSocketServer({ noServer: true });

    this.server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const token = url.searchParams.get('token') || '';
      if (url.pathname !== '/ws' || !this.isValidToken(token)) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      this.wss.handleUpgrade(req, socket, head, (ws) => {
        this.handleWebSocket(ws);
      });
    });

    this.opts.registry.on('changed', () => {
      this.broadcastStatus();
    });
  }

  async listen(): Promise<number> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.opts.port, '127.0.0.1', () => {
        this.server.off('error', reject);
        const addr = this.server.address();
        if (addr && typeof addr === 'object') {
          this.boundPort = addr.port;
        }
        resolve();
      });
    });
    return this.boundPort;
  }

  async close(): Promise<void> {
    for (const client of this.wss.clients) {
      client.close(1001, 'Daemon shutting down');
    }
    await new Promise<void>((resolve) => this.wss.close(() => resolve()));
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  getPort(): number {
    return this.boundPort;
  }

  getStartedAt(): string {
    return this.startedAt;
  }

  getStatusSnapshot(): DaemonStatusSnapshot {
    const syncMap = this.opts.state.getSyncMap();
    const cfg = this.opts.state.getConfig();
    const botStatus = this.opts.getBotStatus?.();
    const botTokenConfigured = Boolean(cfg.telegramBotToken.trim());
    const lobbyBound = Boolean(cfg.telegramChatId.trim());
    return {
      pid: process.pid,
      port: this.boundPort,
      version: this.opts.version,
      startedAt: this.startedAt,
      uptimeSec: Math.floor((Date.now() - this.startedAtMs) / 1000),
      connectedWindows: this.opts.registry.getCount(),
      globalNotifyOnce: syncMap.globalNotifyOnce,
      servicePaused: Boolean(syncMap.servicePaused),
      language: cfg.language,
      effectiveLocale: this.opts.state.getEffectiveLocale(),
      activeTopics: this.opts.state.getActiveTopicCount(),
      totalTopics: this.opts.state.getTotalTopicCount(),
      telegramConfigured: this.opts.state.isTelegramConfigured(),
      botTokenConfigured,
      lobbyBound,
      lobbyTopicId: syncMap.lobbyTopicId,
      pendingBindAvailable: Boolean(botStatus?.pendingBindAvailable),
      botRunning: Boolean(botStatus?.running),
      botUsername: botStatus?.username ?? this.cachedBotUsername,
      windows: this.opts.registry.listInfo()
    };
  }

  broadcastStatus(): void {
    this.opts.registry.broadcast({
      type: 'state:snapshot',
      status: this.getStatusSnapshot()
    });
  }

  private handleWebSocket(ws: WebSocket): void {
    ws.send(JSON.stringify({ type: 'state:snapshot', status: this.getStatusSnapshot() }));

    ws.on('message', (raw) => {
      let msg: ClientToDaemonMessage;
      try {
        msg = JSON.parse(raw.toString('utf8')) as ClientToDaemonMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'window:register':
          this.opts.registry.register(ws, msg);
          this.opts.logger.info('IDE window registered', {
            windowId: msg.windowId,
            workspaces: msg.workspacePaths,
            hasLsCreds: Boolean(msg.lsPort && msg.lsCsrfToken)
          });
          break;
        case 'window:heartbeat':
          this.opts.registry.heartbeat(msg.windowId);
          break;
        case 'state:toggleNotifyOnce': {
          const next = this.opts.state.toggleGlobalNotifyOnce(msg.value);
          this.opts.logger.info('Notify-Once toggled via WS', { globalNotifyOnce: next });
          this.opts.onNotifyOnceChanged?.(next);
          this.broadcastStatus();
          break;
        }
        case 'state:toggleServicePaused': {
          const next = this.opts.state.toggleServicePaused(msg.value);
          this.opts.logger.info('Remote service pause toggled via WS', { servicePaused: next });
          this.opts.onServicePausedChanged?.(next);
          this.broadcastStatus();
          break;
        }
        case 'state:setLanguage': {
          const prevLocale = this.opts.state.getEffectiveLocale();
          const res = this.opts.state.setLanguage(msg.language, msg.ideLanguage);
          this.opts.logger.info('Display language updated via WS', res);
          if (res.effectiveLocale !== prevLocale) {
            this.opts.onLanguageChanged?.(res.effectiveLocale);
          }
          this.broadcastStatus();
          break;
        }
        case 'config:update': {
          const prevLocale = this.opts.state.getEffectiveLocale();
          this.opts.state.updateConfig(msg.patch);
          this.opts.logger.info('Daemon config updated via WS', msg.patch as Record<string, unknown>);
          this.opts.onConfigUpdated?.();
          const nextLocale = this.opts.state.getEffectiveLocale();
          if (nextLocale !== prevLocale) {
            this.opts.onLanguageChanged?.(nextLocale);
          }
          this.broadcastStatus();
          break;
        }
        case 'rpc:response':
          this.opts.registry.handleRpcResponse(msg);
          break;
      }
    });

    ws.on('close', () => {
      const removed = this.opts.registry.removeBySocket(ws);
      if (removed) {
        this.opts.logger.info('IDE window disconnected', {
          windowId: removed,
          remainingWindows: this.opts.registry.getCount()
        });
      }
    });
  }

  private async handleHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(req.url || '/', 'http://127.0.0.1');

    if (req.method === 'GET' && url.pathname === '/health') {
      this.sendJson(res, 200, {
        ok: true,
        pid: process.pid,
        version: this.opts.version,
        startedAt: this.startedAt,
        connectedWindows: this.opts.registry.getCount()
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!this.isValidToken(bearer)) {
      this.sendJson(res, 401, { ok: false, error: 'Unauthorized' });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/status') {
      this.sendJson(res, 200, { ok: true, status: this.getStatusSnapshot() });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/notify-once') {
      const body = (await this.readJsonBody(req)) as { value?: boolean };
      const next = this.opts.state.toggleGlobalNotifyOnce(body.value);
      this.opts.onNotifyOnceChanged?.(next);
      this.broadcastStatus();
      this.sendJson(res, 200, { ok: true, globalNotifyOnce: next });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/service-paused') {
      const body = (await this.readJsonBody(req)) as { value?: boolean };
      const next = this.opts.state.toggleServicePaused(body.value);
      this.opts.onServicePausedChanged?.(next);
      this.broadcastStatus();
      this.sendJson(res, 200, { ok: true, servicePaused: next });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/language') {
      const body = (await this.readJsonBody(req)) as { language?: LocaleSetting; ideLanguage?: string };
      if (!isLocaleSetting(body.language)) {
        this.sendJson(res, 400, { ok: false, error: 'Invalid language setting' });
        return;
      }
      const prevLocale = this.opts.state.getEffectiveLocale();
      const updated = this.opts.state.setLanguage(body.language, body.ideLanguage);
      if (updated.effectiveLocale !== prevLocale) {
        this.opts.onLanguageChanged?.(updated.effectiveLocale);
      }
      this.broadcastStatus();
      this.sendJson(res, 200, { ok: true, ...updated });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/config') {
      const prevLocale = this.opts.state.getEffectiveLocale();
      const body = (await this.readJsonBody(req)) as Partial<DaemonConfig>;
      const updated = this.opts.state.updateConfig(body);
      this.opts.onConfigUpdated?.();
      const nextLocale = this.opts.state.getEffectiveLocale();
      if (nextLocale !== prevLocale) {
        this.opts.onLanguageChanged?.(nextLocale);
      }
      this.broadcastStatus();
      this.sendJson(res, 200, {
        ok: true,
        telegramConfigured: this.opts.state.isTelegramConfigured(),
        activeTimeoutMinutes: updated.activeTimeoutMinutes,
        daemonPort: updated.daemonPort,
        language: updated.language,
        effectiveLocale: nextLocale
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/telegram/test') {
      const body = (await this.readJsonBody(req)) as { botToken?: string; chatId?: string };
      const cfg = this.opts.state.getConfig();
      const result = await testTelegramConfig(
        body.botToken ?? cfg.telegramBotToken,
        body.chatId ?? cfg.telegramChatId,
        this.opts.state.getEffectiveLocale()
      );
      if (result.botUsername) {
        this.cachedBotUsername = result.botUsername;
        this.broadcastStatus();
      }
      this.sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/telegram/confirm-bind') {
      const body = (await this.readJsonBody(req)) as { code?: string };
      if (!this.opts.onConfirmLobbyBind) {
        this.sendJson(res, 503, { ok: false, error: 'Bot engine not initialized' });
        return;
      }
      const result = await this.opts.onConfirmLobbyBind(String(body.code || '').trim());
      this.broadcastStatus();
      this.sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/rpc/window') {
      const body = (await this.readJsonBody(req)) as {
        method?: IdeRpcMethod;
        params?: Record<string, unknown>;
        workspacePath?: string;
      };
      if (!body.method) {
        this.sendJson(res, 400, { ok: false, error: 'Missing method' });
        return;
      }
      const data = await this.opts.registry.callWindowRpc(body.method, body.params, {
        workspacePath: body.workspacePath
      });
      this.sendJson(res, 200, { ok: true, data });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/shutdown') {
      this.sendJson(res, 200, { ok: true, shuttingDown: true });
      setTimeout(() => this.opts.onShutdownRequested(), 50);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/ide/relaunch-cdp') {
      const body = (await this.readJsonBody(req)) as {
        execPath?: string;
        cdpPort?: number;
        workspacePaths?: string[];
      };
      const execPath = String(body.execPath || '').trim();
      const cdpPort = Number(body.cdpPort || 9222);
      if (!execPath || !Number.isFinite(cdpPort) || cdpPort <= 0) {
        this.sendJson(res, 400, { ok: false, error: 'Missing valid execPath or cdpPort' });
        return;
      }

      // Collect all open workspace paths across connected windows
      const allWorkspaces = new Set<string>(Array.isArray(body.workspacePaths) ? body.workspacePaths : []);
      for (const win of this.opts.registry.listInfo()) {
        for (const wp of win.workspacePaths) {
          if (wp) allWorkspaces.add(wp);
        }
      }

      this.scheduleIdeCdpRelaunch(execPath, cdpPort, Array.from(allWorkspaces));
      this.sendJson(res, 200, { ok: true, scheduled: true, cdpPort });
      return;
    }

    this.sendJson(res, 404, { ok: false, error: 'Not found' });
  }

  private scheduleIdeCdpRelaunch(execPath: string, cdpPort: number, workspacePaths: string[]): void {
    this.opts.logger.info('Armed IDE relaunch with CDP', {
      execPath,
      cdpPort,
      workspaces: workspacePaths
    });

    const maxWaitMs = 20_000;
    const deadline = Date.now() + maxWaitMs;
    let launched = false;

    const tryLaunch = () => {
      if (launched) return;
      if (this.opts.registry.getCount() > 0) {
        if (Date.now() < deadline) {
          setTimeout(tryLaunch, 300);
        } else {
          this.opts.logger.info('Cancelled IDE CDP relaunch because IDE window stayed open');
        }
        return;
      }

      // Wait an extra 1.8s after last WS disconnect so Electron main process releases its single-instance lock
      launched = true;
      setTimeout(() => {
        // Re-check in case user manually opened a new window in the meantime
        if (this.opts.registry.getCount() > 0) {
          this.opts.logger.info('Skipping IDE CDP relaunch because a window already reconnected');
          return;
        }

        const cleanEnv: NodeJS.ProcessEnv = { ...process.env };
        delete cleanEnv.ELECTRON_RUN_AS_NODE;
        delete cleanEnv.VSCODE_ESM_ENTRYPOINT;
        delete cleanEnv.VSCODE_IPC_HOOK;
        delete cleanEnv.VSCODE_PID;
        delete cleanEnv.VSCODE_CLI;
        delete cleanEnv.VSCODE_CODE_CACHE_PATH;
        delete cleanEnv.VSCODE_CRASH_REPORTER_PROCESS_TYPE;
        delete cleanEnv.CHROME_DESKTOP;
        delete cleanEnv.BAMF_DESKTOP_FILE_HINT;

        // If launching via a Snap wrapper (/snap/bin/...), clear inherited SNAP* vars so snapd initializes cleanly
        if (execPath.startsWith('/snap/bin/')) {
          for (const key of Object.keys(cleanEnv)) {
            if (key === 'SNAP' || key.startsWith('SNAP_')) {
              delete cleanEnv[key];
            }
          }
        }

        const args = [`--remote-debugging-port=${cdpPort}`, ...workspacePaths];
        this.opts.logger.info('Spawning Antigravity IDE with CDP', { execPath, args });
        try {
          const child = spawn(execPath, args, {
            detached: true,
            stdio: 'ignore',
            env: cleanEnv
          });
          child.unref();
        } catch (err) {
          this.opts.logger.error('Failed to spawn Antigravity IDE with CDP', {
            error: err instanceof Error ? err.message : String(err)
          });
        }
      }, 1800);
    };

    setTimeout(tryLaunch, 400);
  }

  private isValidToken(candidate: string): boolean {
    const expected = Buffer.from(this.opts.authToken, 'utf8');
    const actual = Buffer.from(candidate, 'utf8');
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  }

  private readJsonBody(req: http.IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let total = 0;
      req.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > 1024 * 1024) {
          reject(new Error('Request body too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (chunks.length === 0) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
    });
  }

  private sendJson(res: http.ServerResponse, status: number, body: unknown): void {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  }
}
