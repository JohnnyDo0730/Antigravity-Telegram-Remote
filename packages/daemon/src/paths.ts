import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface DaemonPaths {
  homeDir: string;
  daemonJsonPath: string;
  daemonLockPath: string;
  configPath: string;
  syncMapPath: string;
  logPath: string;
}

export function resolveDaemonPaths(overrideHomeDir?: string): DaemonPaths {
  const homeDir = overrideHomeDir || process.env.AGY_TG_HOME || path.join(os.homedir(), '.antigravity-tg-remote');
  return {
    homeDir,
    daemonJsonPath: path.join(homeDir, 'daemon.json'),
    daemonLockPath: path.join(homeDir, 'daemon.lock'),
    configPath: path.join(homeDir, 'config.json'),
    syncMapPath: path.join(homeDir, 'sync_map.json'),
    logPath: path.join(homeDir, 'daemon.log')
  };
}

export function ensureHomeDir(paths: DaemonPaths): void {
  if (!fs.existsSync(paths.homeDir)) {
    fs.mkdirSync(paths.homeDir, { recursive: true, mode: 0o700 });
  }
}

export function isWindowsAbsolutePath(p: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(p) || /^\\\\[^\\]+\\[^\\]+/.test(p);
}

export function isAnyAbsolutePath(p: string): boolean {
  return p.startsWith('/') || isWindowsAbsolutePath(p);
}

export function normalizePathForCompare(p: string): string {
  const unified = p.trim().replace(/\\/g, '/');
  if (!unified) return '';
  let trimmed = unified;
  if (trimmed.length > 1) {
    // Keep "/" or "C:/" root slash intact, trim trailing slashes otherwise
    trimmed = trimmed.replace(/\/+$/, '');
    if (/^[A-Za-z]:$/.test(trimmed)) {
      trimmed += '/';
    }
  }
  if (process.platform === 'win32' || isWindowsAbsolutePath(p)) {
    return trimmed.toLowerCase();
  }
  return trimmed;
}

export function isPathEqualOrInside(childPath: string, parentPath: string): boolean {
  const child = normalizePathForCompare(childPath);
  const parent = normalizePathForCompare(parentPath);
  if (!child || !parent) return false;
  if (child === parent) return true;
  const prefix = parent.endsWith('/') ? parent : `${parent}/`;
  return child.startsWith(prefix);
}

export function toPosixRelativePath(parentPath: string, childPath: string): string | null {
  if (!isPathEqualOrInside(childPath, parentPath)) return null;
  const childUnified = childPath.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  const parentUnified = parentPath.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  if (childUnified.length <= parentUnified.length) return '';
  const sliced = childUnified.slice(parentUnified.length).replace(/^\/+/, '');
  return sliced;
}

function sleepSyncMs(ms: number): void {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      // Fallback spin wait
    }
  }
}

export function writeJsonAtomic(filePath: string, data: unknown, mode = 0o600): void {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', mode });
  if (process.platform !== 'win32') {
    fs.chmodSync(tmpPath, mode);
  }

  const maxAttempts = process.platform === 'win32' ? 5 : 1;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      fs.renameSync(tmpPath, filePath);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      const retryable = code === 'EPERM' || code === 'EACCES' || code === 'EBUSY';
      if (retryable && attempt < maxAttempts) {
        sleepSyncMs(30 * attempt);
        continue;
      }
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      throw err;
    }
  }
}
