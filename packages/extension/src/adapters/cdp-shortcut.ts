import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { t, type SupportedLocale } from '@agy-tg/shared';

const execFileAsync = promisify(execFile);

export const SHORTCUT_DISPLAY_NAME = 'Antigravity IDE (Agy-TGR)';
const LEGACY_SHORTCUT_NAMES = ['Antigravity IDE (TG Remote)', 'Antigravity (TG Remote)'];
const LINUX_DESKTOP_FILENAME = 'antigravity-tg-remote.desktop';

export type ShortcutPlacement = 'menu' | 'desktop' | 'both';

export interface ShortcutResult {
  ok: boolean;
  createdPaths: string[];
  error?: string;
}

interface LinuxDesktopHints {
  execBin?: string;
  execBaseArgs?: string[];
  icon?: string;
  wmClass?: string;
}

function tokenizeDesktopExec(execValue: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escape = false;

  for (const ch of execValue.trim()) {
    if (escape) {
      current += ch;
      escape = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escape = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

function formatDesktopExecToken(token: string): string {
  if (/[\s"'\\$`]/.test(token)) {
    return `"${token.replace(/(["\\$`])/g, '\\$1')}"`;
  }
  return token;
}

function readExistingLinuxDesktopHints(): LinuxDesktopHints {
  // Prefer canonical system desktop entries (deb / snap) over user overrides
  const dirs = [
    '/usr/share/applications',
    '/var/lib/snapd/desktop/applications',
    path.join(os.homedir(), '.local', 'share', 'applications')
  ];

  for (const dir of dirs) {
    try {
      if (!fs.existsSync(dir)) continue;
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.desktop') && /antigravity/i.test(f) && f !== LINUX_DESKTOP_FILENAME)
        .sort();
      for (const file of files) {
        const content = fs.readFileSync(path.join(dir, file), 'utf8');
        // Extract only the primary [Desktop Entry] section so [Desktop Action ...] Exec= lines don't collide
        const entryStart = content.indexOf('[Desktop Entry]');
        const sectionBody = entryStart >= 0 ? content.slice(entryStart + '[Desktop Entry]'.length) : content;
        const nextSectionIdx = sectionBody.search(/\r?\n\[/);
        const entrySection = nextSectionIdx >= 0 ? sectionBody.slice(0, nextSectionIdx) : sectionBody;

        const execMatch = entrySection.match(/^Exec=(.+)$/m);
        const iconMatch = entrySection.match(/^Icon=(.+)$/m);
        const wmMatch = entrySection.match(/^StartupWMClass=(.+)$/m);

        let execBin: string | undefined;
        let execBaseArgs: string[] | undefined;
        if (execMatch?.[1]) {
          const tokens = tokenizeDesktopExec(execMatch[1]);
          if (tokens.length > 0) {
            execBin = tokens[0];
            execBaseArgs = tokens
              .slice(1)
              .filter((arg) => !/^%[fFuUdDnNickvm]$/.test(arg) && !arg.startsWith('--remote-debugging-port'));
          }
        }

        if (execBin || iconMatch || wmMatch) {
          return {
            execBin,
            execBaseArgs,
            icon: iconMatch?.[1]?.trim(),
            wmClass: wmMatch?.[1]?.trim()
          };
        }
      }
    } catch {
      // Ignore unreadable system dirs
    }
  }
  return {};
}

export function resolveIdeExecPath(): string {
  const execPath = process.execPath;
  if (process.platform === 'linux') {
    const hints = readExistingLinuxDesktopHints();
    // Prefer the official system/snap launcher (e.g. /snap/bin/antigravity-ide-snap.antigravity-ide)
    // so GNOME Dock icon, StartupWMClass, and Snap environment are preserved on relaunch.
    if (hints.execBin && fs.existsSync(hints.execBin)) {
      return hints.execBin;
    }
  }
  if (process.platform === 'darwin') {
    // Unwrap ".../Antigravity.app/Contents/Frameworks/Antigravity Helper.app/..." -> main binary
    const appIdx = execPath.indexOf('.app/Contents/');
    if (appIdx > 0) {
      const appBundle = execPath.slice(0, appIdx + 4);
      const macOsDir = path.join(appBundle, 'Contents', 'MacOS');
      try {
        const bins = fs.readdirSync(macOsDir);
        if (bins.length > 0) {
          return path.join(macOsDir, bins[0]);
        }
      } catch {
        // Fallback to process.execPath
      }
    }
  }
  return execPath;
}

function resolveLinuxDesktopDirSync(): string | null {
  const home = os.homedir();
  const userDirsPath = path.join(home, '.config', 'user-dirs.dirs');
  try {
    if (fs.existsSync(userDirsPath)) {
      const content = fs.readFileSync(userDirsPath, 'utf8');
      const match = content.match(/^XDG_DESKTOP_DIR=(?:"([^"]+)"|'([^']+)'|(\S+))/m);
      const raw = match?.[1] || match?.[2] || match?.[3];
      if (raw) {
        const resolved = raw.replace(/^\$HOME(?=\/|$)/, home);
        if (resolved && resolved !== home && fs.existsSync(resolved)) {
          return resolved;
        }
      }
    }
  } catch {
    // Ignore unreadable user-dirs.dirs
  }

  for (const candidate of ['Desktop', '桌面']) {
    const dir = path.join(home, candidate);
    if (fs.existsSync(dir)) {
      return dir;
    }
  }
  return null;
}

async function resolveLinuxDesktopDir(): Promise<string | null> {
  const syncDir = resolveLinuxDesktopDirSync();
  if (syncDir) return syncDir;

  try {
    const { stdout } = await execFileAsync('xdg-user-dir', ['DESKTOP'], { timeout: 3000 });
    const dir = stdout.trim();
    if (dir && dir !== os.homedir() && fs.existsSync(dir)) {
      return dir;
    }
  } catch {
    // xdg-user-dir unavailable
  }
  return null;
}

let cachedWindowsDesktopDir: string | null = null;

async function resolveWindowsDesktopDir(): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetFolderPath('Desktop')"],
      { timeout: 5000, windowsHide: true }
    );
    const dir = stdout.trim();
    if (dir && fs.existsSync(dir)) {
      cachedWindowsDesktopDir = dir;
      return dir;
    }
  } catch {
    // Fallback below
  }

  const home = os.homedir();
  const candidates = [
    process.env.OneDrive ? path.join(process.env.OneDrive, 'Desktop') : '',
    process.env.OneDrive ? path.join(process.env.OneDrive, '桌面') : '',
    path.join(home, 'OneDrive', 'Desktop'),
    path.join(home, 'OneDrive', '桌面'),
    path.join(home, 'Desktop'),
    path.join(home, '桌面')
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      cachedWindowsDesktopDir = dir;
      return dir;
    }
  }
  return path.join(home, 'Desktop');
}

function getAllShortcutNames(): string[] {
  return [SHORTCUT_DISPLAY_NAME, ...LEGACY_SHORTCUT_NAMES];
}

function getManagedShortcutPaths(): string[] {
  const home = os.homedir();
  const names = getAllShortcutNames();
  if (process.platform === 'linux') {
    const paths = new Set<string>([
      path.join(home, '.local', 'share', 'applications', LINUX_DESKTOP_FILENAME)
    ]);
    const desktopDirs = [path.join(home, 'Desktop'), path.join(home, '桌面')];
    const resolvedDesktop = resolveLinuxDesktopDirSync();
    if (resolvedDesktop) {
      desktopDirs.push(resolvedDesktop);
    }
    for (const dir of desktopDirs) {
      for (const name of names) {
        paths.add(path.join(dir, `${name}.desktop`));
      }
    }
    return Array.from(paths);
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const paths = new Set<string>();
    const dirs = [
      path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
      path.join(home, 'Desktop'),
      path.join(home, '桌面'),
      path.join(home, 'OneDrive', 'Desktop'),
      path.join(home, 'OneDrive', '桌面'),
      ...(process.env.OneDrive
        ? [path.join(process.env.OneDrive, 'Desktop'), path.join(process.env.OneDrive, '桌面')]
        : []),
      ...(cachedWindowsDesktopDir ? [cachedWindowsDesktopDir] : [])
    ];
    for (const dir of dirs) {
      for (const name of names) {
        paths.add(path.join(dir, `${name}.lnk`));
      }
    }
    return Array.from(paths);
  }
  if (process.platform === 'darwin') {
    return names.map((name) => path.join(home, 'Desktop', `${name}.command`));
  }
  return [];
}

function cleanupLegacyShortcutsInDir(dir: string, ext: string): void {
  for (const legacy of LEGACY_SHORTCUT_NAMES) {
    const legacyPath = path.join(dir, `${legacy}${ext}`);
    try {
      if (fs.existsSync(legacyPath)) {
        fs.unlinkSync(legacyPath);
      }
    } catch {
      // Ignore cleanup failures
    }
  }
}

export function listExistingCdpShortcuts(): string[] {
  return getManagedShortcutPaths().filter((p) => fs.existsSync(p));
}

function quotePsSingle(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

async function createWindowsLnk(lnkPath: string, targetPath: string, args: string): Promise<void> {
  fs.mkdirSync(path.dirname(lnkPath), { recursive: true });
  const psScript = [
    '$ws = New-Object -ComObject WScript.Shell',
    `$sc = $ws.CreateShortcut(${quotePsSingle(lnkPath)})`,
    `$sc.TargetPath = ${quotePsSingle(targetPath)}`,
    `$sc.Arguments = ${quotePsSingle(args)}`,
    `$sc.IconLocation = ${quotePsSingle(`${targetPath},0`)}`,
    `$sc.Description = ${quotePsSingle(`${SHORTCUT_DISPLAY_NAME} (CDP)`)}`,
    '$sc.Save()'
  ].join('; ');

  await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    timeout: 10_000,
    windowsHide: true
  });
}

export async function createCdpShortcuts(
  cdpPort: number,
  placement: ShortcutPlacement,
  locale: SupportedLocale = 'en'
): Promise<ShortcutResult> {
  const execPath = resolveIdeExecPath();
  const createdPaths: string[] = [];

  try {
    if (process.platform === 'linux') {
      const hints = readExistingLinuxDesktopHints();
      const home = os.homedir();
      const desktopExecBin = hints.execBin || execPath;
      const baseExecTokens = [desktopExecBin, ...(hints.execBaseArgs || [])].map(formatDesktopExecToken);
      const primaryExecLine = `${baseExecTokens.join(' ')} --remote-debugging-port=${cdpPort} %F`;
      const newWindowExecLine = `${baseExecTokens.join(' ')} --new-window --remote-debugging-port=${cdpPort} %F`;

      const desktopContent = [
        '[Desktop Entry]',
        `Name=${SHORTCUT_DISPLAY_NAME}`,
        `Comment=Launch Antigravity IDE with Agy-TGR CDP (127.0.0.1:${cdpPort})`,
        'GenericName=Text Editor',
        `Exec=${primaryExecLine}`,
        ...(hints.icon ? [`Icon=${hints.icon}`] : []),
        'Type=Application',
        'Terminal=false',
        'StartupNotify=false',
        ...(hints.wmClass ? [`StartupWMClass=${hints.wmClass}`] : []),
        'Categories=TextEditor;Development;IDE;',
        'Actions=new-empty-window;',
        'Keywords=antigravity;ide;agent;editor;telegram;remote;cdp;',
        '',
        '[Desktop Action new-empty-window]',
        'Name=New Empty Window',
        `Exec=${newWindowExecLine}`,
        ...(hints.icon ? [`Icon=${hints.icon}`] : [])
      ].join('\n') + '\n';

      if (placement === 'menu' || placement === 'both') {
        const appDir = path.join(home, '.local', 'share', 'applications');
        fs.mkdirSync(appDir, { recursive: true });
        const menuPath = path.join(appDir, LINUX_DESKTOP_FILENAME);
        fs.writeFileSync(menuPath, desktopContent, { encoding: 'utf8', mode: 0o755 });
        fs.chmodSync(menuPath, 0o755);
        createdPaths.push(menuPath);
        await execFileAsync('update-desktop-database', [appDir]).catch(() => undefined);
      }

      if (placement === 'desktop' || placement === 'both') {
        const desktopDir = await resolveLinuxDesktopDir();
        if (!desktopDir) {
          if (createdPaths.length === 0) {
            return {
              ok: false,
              createdPaths,
              error: t(locale, 'cdp.shortcut.noDesktop')
            };
          }
          return {
            ok: false,
            createdPaths,
            error: t(locale, 'cdp.shortcut.menuOnlyNoDesktop', { paths: createdPaths.join(', ') })
          };
        }

        cleanupLegacyShortcutsInDir(desktopDir, '.desktop');
        const deskPath = path.join(desktopDir, `${SHORTCUT_DISPLAY_NAME}.desktop`);
        fs.writeFileSync(deskPath, desktopContent, { encoding: 'utf8', mode: 0o755 });
        fs.chmodSync(deskPath, 0o755);
        // Mark trusted on GNOME/Ubuntu so double-clicking launches directly
        await execFileAsync('gio', ['set', deskPath, 'metadata::trusted', 'true']).catch(() => undefined);
        createdPaths.push(deskPath);
      }

      return createdPaths.length > 0
        ? { ok: true, createdPaths }
        : { ok: false, createdPaths, error: t(locale, 'cdp.shortcut.noneCreated') };
    }

    if (process.platform === 'win32') {
      const home = os.homedir();
      const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
      const args = `--remote-debugging-port=${cdpPort}`;

      if (placement === 'menu' || placement === 'both') {
        const startMenuDir = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs');
        cleanupLegacyShortcutsInDir(startMenuDir, '.lnk');
        const startMenuPath = path.join(startMenuDir, `${SHORTCUT_DISPLAY_NAME}.lnk`);
        await createWindowsLnk(startMenuPath, execPath, args);
        createdPaths.push(startMenuPath);
      }

      if (placement === 'desktop' || placement === 'both') {
        const desktopDir = await resolveWindowsDesktopDir();
        cleanupLegacyShortcutsInDir(desktopDir, '.lnk');
        const deskPath = path.join(desktopDir, `${SHORTCUT_DISPLAY_NAME}.lnk`);
        await createWindowsLnk(deskPath, execPath, args);
        createdPaths.push(deskPath);
      }

      return createdPaths.length > 0
        ? { ok: true, createdPaths }
        : { ok: false, createdPaths, error: t(locale, 'cdp.shortcut.noneCreated') };
    }

    if (process.platform === 'darwin') {
      const deskDir = path.join(os.homedir(), 'Desktop');
      cleanupLegacyShortcutsInDir(deskDir, '.command');
      const cmdPath = path.join(deskDir, `${SHORTCUT_DISPLAY_NAME}.command`);
      const appIdx = execPath.indexOf('.app/Contents/');
      const launchLine =
        appIdx > 0
          ? `open -a "${execPath.slice(0, appIdx + 4)}" --args --remote-debugging-port=${cdpPort}`
          : `"${execPath}" --remote-debugging-port=${cdpPort} &`;
      const script = `#!/bin/bash\n${launchLine}\n`;
      fs.writeFileSync(cmdPath, script, { encoding: 'utf8', mode: 0o755 });
      fs.chmodSync(cmdPath, 0o755);
      createdPaths.push(cmdPath);
      return { ok: true, createdPaths };
    }

    return { ok: false, createdPaths: [], error: `Unsupported platform: ${process.platform}` };
  } catch (err) {
    return {
      ok: false,
      createdPaths,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

export async function removeCdpShortcuts(): Promise<string[]> {
  const removed: string[] = [];
  for (const p of listExistingCdpShortcuts()) {
    try {
      fs.unlinkSync(p);
      removed.push(p);
    } catch {
      // Ignore individual unlink failures
    }
  }
  if (process.platform === 'linux' && removed.length > 0) {
    const appDir = path.join(os.homedir(), '.local', 'share', 'applications');
    await execFileAsync('update-desktop-database', [appDir]).catch(() => undefined);
  }
  return removed;
}
