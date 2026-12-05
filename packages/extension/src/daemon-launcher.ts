import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DaemonMetadata } from '@agy-tg/shared';

const SPAWN_LOCK_STALE_MS = 15_000;
const READY_TIMEOUT_MS = 8_000;

export function getDaemonHomeDir(): string {
  return process.env.AGY_TG_HOME || path.join(os.homedir(), '.antigravity-tg-remote');
}

export function getDaemonPaths() {
  const homeDir = getDaemonHomeDir();
  return {
    homeDir,
    daemonJsonPath: path.join(homeDir, 'daemon.json'),
    daemonLockPath: path.join(homeDir, 'daemon.lock'),
    logPath: path.join(homeDir, 'daemon.log')
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function readDaemonMetadata(): DaemonMetadata | null {
  const { daemonJsonPath } = getDaemonPaths();
  try {
    if (!fs.existsSync(daemonJsonPath)) return null;
    const raw = JSON.parse(fs.readFileSync(daemonJsonPath, 'utf8')) as Partial<DaemonMetadata>;
    if (
      typeof raw.pid === 'number' &&
      typeof raw.port === 'number' &&
      typeof raw.authToken === 'string' &&
      raw.authToken.length > 0
    ) {
      return raw as DaemonMetadata;
    }
  } catch {
    return null;
  }
  return null;
}

export async function isDaemonAlive(meta: DaemonMetadata): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${meta.port}/health`, {
      signal: AbortSignal.timeout(1500)
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { ok?: boolean; pid?: number };
    return Boolean(body.ok && body.pid === meta.pid);
  } catch {
    return false;
  }
}

function tryAcquireSpawnLock(lockPath: string): boolean {
  try {
    const fd = fs.openSync(lockPath, 'wx', 0o600);
    fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }));
    fs.closeSync(fd);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'EEXIST') throw err;

    try {
      const stat = fs.statSync(lockPath);
      if (Date.now() - stat.mtimeMs > SPAWN_LOCK_STALE_MS) {
        fs.unlinkSync(lockPath);
        return tryAcquireSpawnLock(lockPath);
      }
    } catch {
      // Lock disappeared concurrently
    }
    return false;
  }
}

function releaseSpawnLock(lockPath: string): void {
  try {
    fs.unlinkSync(lockPath);
  } catch {
    // Already released
  }
}

export async function ensureDaemonRunning(options: {
  extensionPath: string;
  port: number;
  expectedVersion: string;
}): Promise<DaemonMetadata> {
  const paths = getDaemonPaths();
  if (!fs.existsSync(paths.homeDir)) {
    fs.mkdirSync(paths.homeDir, { recursive: true, mode: 0o700 });
  }

  const existing = readDaemonMetadata();
  if (existing && (await isDaemonAlive(existing))) {
    if (existing.version === options.expectedVersion && existing.port === options.port) {
      return existing;
    }
    // Version or port changed — shut down old daemon before spawning new one
    await shutdownDaemon(existing);
    await sleep(300);
  }

  const acquired = tryAcquireSpawnLock(paths.daemonLockPath);
  try {
    if (acquired) {
      // Double-check after acquiring lock
      const recheck = readDaemonMetadata();
      if (recheck && recheck.version === options.expectedVersion && (await isDaemonAlive(recheck))) {
        return recheck;
      }

      const daemonScript = path.join(options.extensionPath, 'dist', 'daemon.js');
      if (!fs.existsSync(daemonScript)) {
        throw new Error(`Daemon bundle not found at ${daemonScript}`);
      }

      const child = spawn(process.execPath, [daemonScript], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: {
          ...process.env,
          ELECTRON_RUN_AS_NODE: '1',
          AGY_TG_PORT: String(options.port),
          AGY_TG_HOME: paths.homeDir
        }
      });
      child.unref();
    }

    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const meta = readDaemonMetadata();
      if (meta && (await isDaemonAlive(meta))) {
        return meta;
      }
      await sleep(150);
    }

    throw new Error(`Timed out waiting for Agy-TGR daemon on port ${options.port}`);
  } finally {
    if (acquired) {
      releaseSpawnLock(paths.daemonLockPath);
    }
  }
}

export async function shutdownDaemon(meta?: DaemonMetadata | null): Promise<void> {
  const target = meta ?? readDaemonMetadata();
  if (!target) return;
  try {
    await fetch(`http://127.0.0.1:${target.port}/shutdown`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${target.authToken}`,
        'Content-Type': 'application/json'
      },
      body: '{}',
      signal: AbortSignal.timeout(2000)
    });
  } catch {
    // Already dead or unreachable
    return;
  }

  // Wait until old daemon actually releases its TCP port (up to 4s)
  const deadline = Date.now() + 4_000;
  while (Date.now() < deadline) {
    if (!(await isDaemonAlive(target))) {
      return;
    }
    await sleep(120);
  }
}
