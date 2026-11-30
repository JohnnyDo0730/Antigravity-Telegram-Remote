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

export function writeJsonAtomic(filePath: string, data: unknown, mode = 0o600): void {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', mode });
  fs.chmodSync(tmpPath, mode);
  fs.renameSync(tmpPath, filePath);
}
