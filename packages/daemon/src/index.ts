import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';
import type { DaemonMetadata } from '@agy-tg/shared';
import { DaemonLogger } from './logger.js';
import { ensureHomeDir, resolveDaemonPaths, writeJsonAtomic } from './paths.js';
import { DaemonServer } from './server.js';
import { StateManager } from './state.js';
import { SyncWatcher } from './sync-watcher.js';
import { TelegramBotEngine } from './telegram-bot.js';
import { WindowRegistry } from './window-registry.js';

// Avoid Node 22 Happy Eyeballs (250ms) timeouts on Linux hosts without IPv6 routes to Telegram
dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamily(false);

const DAEMON_VERSION = '0.6.1';

async function main(): Promise<void> {
  const paths = resolveDaemonPaths();
  ensureHomeDir(paths);

  const logger = new DaemonLogger(paths.logPath);
  const state = new StateManager(paths);
  const registry = new WindowRegistry();

  const envPort = process.env.AGY_TG_PORT ? Number(process.env.AGY_TG_PORT) : undefined;
  const envIdleMs = process.env.AGY_TG_IDLE_MS ? Number(process.env.AGY_TG_IDLE_MS) : undefined;
  const cfg = state.getConfig();
  const port = Number.isFinite(envPort) ? (envPort as number) : cfg.daemonPort;
  const idleShutdownMs = Number.isFinite(envIdleMs) ? (envIdleMs as number) : cfg.idleShutdownMs;
  const authToken = crypto.randomBytes(32).toString('hex');

  let shuttingDown = false;
  let idleTimer: NodeJS.Timeout | null = null;
  let botEngine: TelegramBotEngine | null = null;
  let syncWatcher: SyncWatcher | null = null;

  const scheduleIdleShutdown = (delayMs: number, reason: string) => {
    if (idleTimer) clearTimeout(idleTimer);
    if (delayMs <= 0) return;
    idleTimer = setTimeout(() => {
      if (registry.getCount() === 0) {
        logger.info('Idle shutdown triggered', { reason, delayMs });
        void shutdown('idle');
      }
    }, delayMs);
  };

  const server = new DaemonServer({
    port,
    version: DAEMON_VERSION,
    authToken,
    state,
    registry,
    logger,
    getBotStatus: () => ({
      running: Boolean(botEngine?.isRunning()),
      username: botEngine?.getBotUsername(),
      pendingBindAvailable: Boolean(botEngine?.hasPendingLobbyBind())
    }),
    onConfirmLobbyBind: async (code: string) => {
      if (!botEngine) {
        return { ok: false, error: 'Bot engine not ready' };
      }
      return botEngine.confirmLobbyBind(code);
    },
    onConfigUpdated: () => {
      if (!state.isServicePaused()) {
        void botEngine?.reconfigure();
      }
      syncWatcher?.syncSchedule();
    },
    onNotifyOnceChanged: () => {
      syncWatcher?.syncSchedule();
    },
    onServicePausedChanged: (paused: boolean) => {
      if (paused) {
        syncWatcher?.stop();
        void botEngine?.stop();
      } else {
        syncWatcher?.start();
        void botEngine?.startIfConfigured().finally(() => syncWatcher?.syncSchedule());
      }
    },
    onLanguageChanged: () => {
      void botEngine?.syncBotCommandMenu();
    },
    onShutdownRequested: () => {
      void shutdown('http_request');
    }
  });

  botEngine = new TelegramBotEngine({
    state,
    registry,
    logger,
    getStatusSnapshot: () => server.getStatusSnapshot(),
    onStateChanged: () => {
      syncWatcher?.syncSchedule();
      server.broadcastStatus();
    }
  });

  syncWatcher = new SyncWatcher({
    state,
    bot: botEngine,
    logger,
    onStateChanged: () => {
      syncWatcher?.syncSchedule();
      server.broadcastStatus();
    }
  });

  const cleanupMetadata = () => {
    try {
      if (fs.existsSync(paths.daemonJsonPath)) {
        const meta = JSON.parse(fs.readFileSync(paths.daemonJsonPath, 'utf8')) as Partial<DaemonMetadata>;
        if (meta.pid === process.pid) {
          fs.unlinkSync(paths.daemonJsonPath);
        }
      }
    } catch {
      // Ignore cleanup error
    }
  };

  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (idleTimer) clearTimeout(idleTimer);
    logger.info('Daemon shutting down', { signal, pid: process.pid });
    syncWatcher?.stop();
    // Release daemon.json & TCP port first so a newly spawned replacement daemon never hits EADDRINUSE
    cleanupMetadata();
    try {
      await server.close();
    } catch (err) {
      logger.error('Error closing server', { error: err instanceof Error ? err.message : String(err) });
    }
    try {
      await Promise.race([
        botEngine?.stop() ?? Promise.resolve(),
        new Promise((r) => setTimeout(r, 2000))
      ]);
    } catch {
      // Ignore stop timeout during exit
    }
    process.exit(0);
  };

  registry.on('changed', (count: number) => {
    if (count > 0) {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
    } else {
      scheduleIdleShutdown(idleShutdownMs, 'all_windows_closed');
    }
  });

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  const boundPort = await server.listen();
  const metadata: DaemonMetadata = {
    pid: process.pid,
    port: boundPort,
    authToken,
    startedAt: server.getStartedAt(),
    version: DAEMON_VERSION
  };
  writeJsonAtomic(paths.daemonJsonPath, metadata, 0o600);

  logger.info('Daemon started', {
    pid: process.pid,
    port: boundPort,
    version: DAEMON_VERSION,
    idleShutdownMs
  });

  if (state.isServicePaused()) {
    logger.info('Daemon started in paused state (Bot & SyncWatcher suspended until resumed)');
  } else {
    syncWatcher.start();
    await botEngine.startIfConfigured();
    syncWatcher.syncSchedule();
  }

  // Boot grace timer: if spawning window crashes before connecting WS, exit cleanly
  scheduleIdleShutdown(Math.max(idleShutdownMs, 30_000), 'boot_without_clients');
}

main().catch((err) => {
  const paths = resolveDaemonPaths();
  ensureHomeDir(paths);
  const logger = new DaemonLogger(paths.logPath);
  logger.error('Fatal daemon startup error', {
    error: err instanceof Error ? err.stack || err.message : String(err)
  });
  process.exit(1);
});
