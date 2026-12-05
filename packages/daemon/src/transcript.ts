import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isAnyAbsolutePath,
  isPathEqualOrInside,
  isWindowsAbsolutePath,
  normalizePathForCompare,
  toPosixRelativePath
} from './paths.js';

export interface TranscriptUserEvent {
  kind: 'user';
  line: number;
  stepIndex: number;
  createdAt: string;
  text: string;
}

export interface TranscriptReplyEvent {
  kind: 'assistant_reply';
  line: number;
  stepIndex: number;
  createdAt: string;
  text: string;
  hasToolCalls: boolean;
}

export interface TranscriptToolEvent {
  kind: 'tool_activity';
  line: number;
  stepIndex: number;
  createdAt: string;
  tools: Array<{ name: string; detail: string }>;
}

export type TranscriptEvent = TranscriptUserEvent | TranscriptReplyEvent | TranscriptToolEvent;

export interface TranscriptReadResult {
  filePath: string | null;
  totalLines: number;
  events: TranscriptEvent[];
}

export interface TranscriptTurn {
  userText?: string;
  userLine?: number;
  assistantText?: string;
  assistantLine?: number;
  endLine: number;
}

export interface TranscriptTurnsResult {
  filePath: string | null;
  totalLines: number;
  turns: TranscriptTurn[];
}

interface RawTranscriptLine {
  step_index?: number;
  source?: string;
  type?: string;
  status?: string;
  created_at?: string;
  content?: string;
  tool_calls?: Array<{ name?: string; args?: Record<string, unknown> }>;
}

export function getBrainDir(conversationId: string): string {
  const candidates = [
    path.join(os.homedir(), '.gemini', 'antigravity', 'brain', conversationId),
    path.join(os.homedir(), '.gemini', 'antigravity-ide', 'brain', conversationId)
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates[0];
}

export function resolveTranscriptPath(conversationId: string, overridePath?: string): string | null {
  const candidates: string[] = [];
  if (overridePath) candidates.push(overridePath);

  const brainDir = getBrainDir(conversationId);
  candidates.push(
    path.join(brainDir, '.system_generated', 'logs', 'transcript_full.jsonl'),
    path.join(brainDir, '.system_generated', 'logs', 'transcript.jsonl')
  );

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export function extractUserRequestText(raw: string): string {
  const match = raw.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
  if (match) {
    return match[1].trim();
  }
  return raw
    .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/g, '')
    .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/g, '')
    .trim();
}

function summarizeToolArgs(name: string, args?: Record<string, unknown>): string {
  if (!args) return '';
  const pick = (key: string): string => {
    const v = args[key];
    if (typeof v !== 'string') return '';
    return v.replace(/^"|"$/g, '').trim();
  };

  if (name === 'run_command') {
    return pick('toolSummary') || pick('CommandLine').slice(0, 60);
  }
  if (name === 'read_file' || name === 'write_file' || name === 'edit_file') {
    const p = pick('Path');
    return p ? path.basename(p) : '';
  }
  if (name === 'search_web') {
    return pick('query').slice(0, 50);
  }
  if (name === 'update_focus') {
    return pick('focus').slice(0, 60);
  }
  return '';
}

export function readTranscriptEvents(conversationId: string, fromLine = 0, overridePath?: string): TranscriptReadResult {
  const filePath = resolveTranscriptPath(conversationId, overridePath);
  if (!filePath) {
    return { filePath: null, totalLines: 0, events: [] };
  }

  let raw: string;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    return { filePath, totalLines: 0, events: [] };
  }

  const lines = raw.split('\n').filter((l) => l.trim().length > 0);
  const events: TranscriptEvent[] = [];

  for (let i = Math.max(0, fromLine); i < lines.length; i++) {
    let parsed: RawTranscriptLine;
    try {
      parsed = JSON.parse(lines[i]) as RawTranscriptLine;
    } catch {
      continue;
    }

    const lineNum = i + 1;
    const stepIndex = typeof parsed.step_index === 'number' ? parsed.step_index : i;
    const createdAt = parsed.created_at || '';

    if (parsed.type === 'USER_INPUT' && parsed.source === 'USER_EXPLICIT' && typeof parsed.content === 'string') {
      const clean = extractUserRequestText(parsed.content);
      if (clean) {
        events.push({ kind: 'user', line: lineNum, stepIndex, createdAt, text: clean });
      }
      continue;
    }

    if (parsed.type === 'PLANNER_RESPONSE') {
      const toolCalls = Array.isArray(parsed.tool_calls) ? parsed.tool_calls : [];
      if (toolCalls.length > 0) {
        const tools = toolCalls
          .map((tc) => ({
            name: tc.name || 'tool',
            detail: summarizeToolArgs(tc.name || '', tc.args)
          }))
          .filter((t) => t.name !== 'update_focus');
        if (tools.length > 0) {
          events.push({ kind: 'tool_activity', line: lineNum, stepIndex, createdAt, tools });
        }
      }

      if (typeof parsed.content === 'string' && parsed.content.trim().length > 0) {
        events.push({
          kind: 'assistant_reply',
          line: lineNum,
          stepIndex,
          createdAt,
          text: parsed.content.trim(),
          hasToolCalls: toolCalls.length > 0
        });
      }
    }
  }

  return { filePath, totalLines: lines.length, events };
}

/**
 * Groups parsed transcript events into User + Agent conversational turns.
 * Each turn represents one user request and the final (or latest) assistant response before the next user input.
 */
export function groupEventsIntoTurns(events: TranscriptEvent[]): TranscriptTurn[] {
  const turns: TranscriptTurn[] = [];
  let current: TranscriptTurn | null = null;

  const flush = (): void => {
    if (current && (current.userText || current.assistantText)) {
      turns.push(current);
    }
    current = null;
  };

  for (const ev of events) {
    if (ev.kind === 'user') {
      flush();
      current = {
        userText: ev.text,
        userLine: ev.line,
        endLine: ev.line
      };
      continue;
    }

    if (ev.kind === 'assistant_reply') {
      if (!current) {
        current = { endLine: ev.line };
      }
      current.assistantText = ev.text;
      current.assistantLine = ev.line;
      current.endLine = ev.line;
      continue;
    }

    if (current) {
      current.endLine = Math.max(current.endLine, ev.line);
    }
  }

  flush();
  return turns;
}

export function readTranscriptTurns(
  conversationId: string,
  fromLine = 0,
  overridePath?: string
): TranscriptTurnsResult {
  const read = readTranscriptEvents(conversationId, fromLine, overridePath);
  return {
    filePath: read.filePath,
    totalLines: read.totalLines,
    turns: groupEventsIntoTurns(read.events)
  };
}

export interface TurnFileChange {
  filePath: string;
  displayPath: string;
  kind: 'edit' | 'write' | 'append';
  addedLines: number;
  removedLines: number;
  hunks: string[];
}

export interface TurnChangesSummary {
  turnLine: number;
  files: TurnFileChange[];
  totalAdded: number;
  totalRemoved: number;
  cleanDiff: string;
  unifiedDiff: string;
}

function unwrapArgString(value: unknown): string {
  if (typeof value !== 'string') return '';
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    try {
      const parsed = JSON.parse(value);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // Keep original string
    }
  }
  return value;
}

function buildEditHunk(target: string, replacement: string): { added: number; removed: number; hunk: string } {
  const oldLines = target.replace(/\r\n/g, '\n').split('\n');
  const newLines = replacement.replace(/\r\n/g, '\n').split('\n');

  // Trim common leading and trailing context lines to compute true added/removed delta
  let prefix = 0;
  while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix++;
  }

  const removedSlice = oldLines.slice(prefix, oldLines.length - suffix);
  const addedSlice = newLines.slice(prefix, newLines.length - suffix);

  const lines: string[] = [];
  if (prefix > 0) {
    lines.push(` ${oldLines[prefix - 1]}`);
  }
  for (const l of removedSlice) lines.push(`-${l}`);
  for (const l of addedSlice) lines.push(`+${l}`);
  if (suffix > 0) {
    lines.push(` ${oldLines[oldLines.length - suffix]}`);
  }

  return {
    added: addedSlice.length,
    removed: removedSlice.length,
    hunk: lines.join('\n')
  };
}

/**
 * Extracts file edits made strictly during the latest turn (since the last USER_INPUT)
 * directly from transcript_full.jsonl — independent of git history or untracked repo files.
 */
export function extractLatestTurnChanges(
  conversationId: string,
  workspacePath?: string,
  overridePath?: string
): TurnChangesSummary {
  const filePath = resolveTranscriptPath(conversationId, overridePath);
  if (!filePath) {
    return { turnLine: -1, files: [], totalAdded: 0, totalRemoved: 0, cleanDiff: '', unifiedDiff: '' };
  }

  let raw: string;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    return { turnLine: -1, files: [], totalAdded: 0, totalRemoved: 0, cleanDiff: '', unifiedDiff: '' };
  }

  const lines = raw.split('\n').filter((l) => l.trim().length > 0);
  const parsedLines: RawTranscriptLine[] = [];
  for (const line of lines) {
    try {
      parsedLines.push(JSON.parse(line) as RawTranscriptLine);
    } catch {
      // Skip malformed line
    }
  }

  // Locate the last explicit user input so we ONLY inspect changes from the latest turn
  let lastUserIdx = -1;
  for (let i = parsedLines.length - 1; i >= 0; i--) {
    if (parsedLines[i].type === 'USER_INPUT' && parsedLines[i].source === 'USER_EXPLICIT') {
      lastUserIdx = i;
      break;
    }
  }

  const homeGeminiDir = path.join(os.homedir(), '.gemini');
  const byFile = new Map<string, TurnFileChange>();

  const toDisplayPath = (absPath: string): string => {
    if (workspacePath) {
      const rel = toPosixRelativePath(workspacePath, absPath);
      if (rel) return rel;
    }
    return path.basename(absPath.replace(/\\/g, '/'));
  };

  for (let i = Math.max(0, lastUserIdx + 1); i < parsedLines.length; i++) {
    const step = parsedLines[i];
    if (step.type !== 'PLANNER_RESPONSE' || !Array.isArray(step.tool_calls)) continue;

    for (const tc of step.tool_calls) {
      const name = tc.name || '';
      const args = tc.args || {};

      if (name === 'edit_file' || name === 'replace_file_content') {
        const targetPath = unwrapArgString(args.Path || args.TargetFile);
        if (!targetPath || isPathEqualOrInside(targetPath, homeGeminiDir)) continue;
        const target = unwrapArgString(args.Target || args.TargetContent);
        const replacement = unwrapArgString(args.Replacement || args.ReplacementContent);
        const { added, removed, hunk } = buildEditHunk(target, replacement);

        const fileKey = normalizePathForCompare(targetPath);
        const existing = byFile.get(fileKey);
        if (existing) {
          existing.addedLines += added;
          existing.removedLines += removed;
          existing.hunks.push(hunk);
        } else {
          byFile.set(fileKey, {
            filePath: targetPath,
            displayPath: toDisplayPath(targetPath),
            kind: 'edit',
            addedLines: added,
            removedLines: removed,
            hunks: [hunk]
          });
        }
      } else if (name === 'write_file' || name === 'write_to_file') {
        const targetPath = unwrapArgString(args.Path || args.TargetFile);
        if (!targetPath || isPathEqualOrInside(targetPath, homeGeminiDir)) continue;
        const content = unwrapArgString(args.Content || args.CodeContent);
        const isAppend = args.Append === true || args.Append === 'true';
        const normalized = content.replace(/\r\n/g, '\n').replace(/\n$/, '');
        const contentLines = normalized ? normalized.split('\n') : [];
        const added = contentLines.length;
        const hunk = contentLines.map((l) => `+${l}`).join('\n');

        const fileKey = normalizePathForCompare(targetPath);
        const existing = byFile.get(fileKey);
        if (existing) {
          existing.addedLines += added;
          existing.hunks.push(hunk);
        } else {
          byFile.set(fileKey, {
            filePath: targetPath,
            displayPath: toDisplayPath(targetPath),
            kind: isAppend ? 'append' : 'write',
            addedLines: added,
            removedLines: 0,
            hunks: [hunk]
          });
        }
      }
    }
  }

  const files = Array.from(byFile.values());
  let totalAdded = 0;
  let totalRemoved = 0;
  const cleanSections: string[] = [];
  const diffSections: string[] = [];

  for (const f of files) {
    totalAdded += f.addedLines;
    totalRemoved += f.removedLines;
    const cleanBody = f.hunks.join('\n...\n');
    cleanSections.push(`[${f.displayPath}]\n${cleanBody}`);
    const header =
      f.kind === 'write'
        ? `--- /dev/null\n+++ b/${f.displayPath}`
        : `--- a/${f.displayPath}\n+++ b/${f.displayPath}`;
    diffSections.push(`${header}\n${f.hunks.join('\n@@ ... @@\n')}`);
  }

  return {
    turnLine: lastUserIdx,
    files,
    totalAdded,
    totalRemoved,
    cleanDiff: cleanSections.join('\n\n'),
    unifiedDiff: diffSections.join('\n\n')
  };
}

export function findRecentArtifactImages(conversationId: string, sinceMs: number): string[] {
  const brainDir = getBrainDir(conversationId);
  if (!fs.existsSync(brainDir)) return [];

  const exts = new Set(['.png', '.jpg', '.jpeg', '.webp']);
  const results: Array<{ path: string; mtimeMs: number }> = [];

  try {
    const entries = fs.readdirSync(brainDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!exts.has(path.extname(entry.name).toLowerCase())) continue;
      const fullPath = path.join(brainDir, entry.name);
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs >= sinceMs && stat.size > 0 && stat.size <= 10 * 1024 * 1024) {
        results.push({ path: fullPath, mtimeMs: stat.mtimeMs });
      }
    }
  } catch {
    return [];
  }

  return results
    .sort((a, b) => a.mtimeMs - b.mtimeMs)
    .slice(0, 4)
    .map((r) => r.path);
}

/**
 * Reads standard VS Code / Antigravity IDE user `globalStorage/storage.json` files
 * (cross-platform: Linux ~/.config, Windows %APPDATA%, macOS ~/Library/Application Support)
 * to discover exact workspace folders ever opened by the user — eliminating guesswork
 * when workspaces contain nested git repos (submodules) or live inside larger parent repos.
 */
export function discoverEditorWorkspaces(configBaseDirs?: string[]): string[] {
  const bases: string[] = [];
  if (configBaseDirs && configBaseDirs.length > 0) {
    bases.push(...configBaseDirs);
  } else if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    bases.push(appData);
  } else if (process.platform === 'darwin') {
    bases.push(path.join(os.homedir(), 'Library', 'Application Support'));
  } else {
    bases.push(path.join(os.homedir(), '.config'));
  }

  const appNames = ['Antigravity IDE', 'Antigravity', 'Code', 'Code - Insiders'];
  const workspaces = new Set<string>();

  const addFileUri = (uri: string): void => {
    if (typeof uri !== 'string' || !uri.startsWith('file://')) return;
    try {
      let fsPath = fileURLToPath(uri);
      if (fsPath.endsWith('.code-workspace')) {
        fsPath = path.dirname(fsPath);
      }
      if (fsPath && fs.existsSync(fsPath) && fs.statSync(fsPath).isDirectory()) {
        workspaces.add(fsPath);
      }
    } catch {
      // Ignore invalid or remote URIs
    }
  };

  for (const base of bases) {
    for (const appName of appNames) {
      const storagePath = path.join(base, appName, 'User', 'globalStorage', 'storage.json');
      try {
        if (!fs.existsSync(storagePath)) continue;
        const parsed = JSON.parse(fs.readFileSync(storagePath, 'utf8')) as {
          profileAssociations?: { workspaces?: Record<string, unknown> };
          windowsState?: {
            lastActiveWindow?: { folder?: string; workspaceIdentifier?: { configURIPath?: string } };
            openedWindows?: Array<{ folder?: string; workspaceIdentifier?: { configURIPath?: string } }>;
          };
        };

        for (const uri of Object.keys(parsed.profileAssociations?.workspaces ?? {})) {
          addFileUri(uri);
        }
        const lastWin = parsed.windowsState?.lastActiveWindow;
        if (lastWin?.folder) addFileUri(lastWin.folder);
        if (lastWin?.workspaceIdentifier?.configURIPath) addFileUri(lastWin.workspaceIdentifier.configURIPath);
        for (const win of parsed.windowsState?.openedWindows ?? []) {
          if (win?.folder) addFileUri(win.folder);
          if (win?.workspaceIdentifier?.configURIPath) addFileUri(win.workspaceIdentifier.configURIPath);
        }
      } catch {
        // Ignore unreadable or malformed storage.json
      }
    }
  }

  return Array.from(workspaces);
}

/**
 * Extracts weighted workspace root votes from high-signal structured fields in a conversation transcript:
 * - USER_INPUT <ADDITIONAL_METADATA> "Active Document:" (+8) and "Other open documents:" (+4)
 * - PLANNER_RESPONSE file tool_calls Path/TargetFile (+3)
 * - PLANNER_RESPONSE run_command Cwd/CommandLine paths under $HOME (+1)
 *
 * Avoids greedy substring hijacking from prose or cross-project mentions.
 */
export function extractWorkspaceVotesFromTranscript(
  conversationId: string,
  knownWorkspaces: string[] = [],
  overridePath?: string,
  homeDirOverride?: string
): Map<string, number> {
  const counts = new Map<string, number>();
  const filePath = resolveTranscriptPath(conversationId, overridePath);
  if (!filePath) return counts;

  let headRaw = '';
  let tailRaw = '';
  try {
    const stat = fs.statSync(filePath);
    const fd = fs.openSync(filePath, 'r');
    try {
      const headLen = Math.min(stat.size, 128 * 1024);
      if (headLen > 0) {
        const buf = Buffer.alloc(headLen);
        const bytesRead = fs.readSync(fd, buf, 0, headLen, 0);
        headRaw = buf.subarray(0, bytesRead).toString('utf8');
      }
      if (stat.size > 128 * 1024) {
        const tailLen = Math.min(stat.size - 128 * 1024, 256 * 1024);
        const offset = Math.max(128 * 1024, stat.size - tailLen);
        const buf = Buffer.alloc(tailLen);
        const bytesRead = fs.readSync(fd, buf, 0, tailLen, offset);
        tailRaw = buf.subarray(0, bytesRead).toString('utf8');
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return counts;
  }

  const homeDir = homeDirOverride || os.homedir();
  const homePattern = homeDir
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\\\|\//g, '[\\\\/]');
  const homePathRegex = new RegExp(`${homePattern}[\\\\/][^\\s"'<>)}\`]+`, 'gi');
  const winDrivePathRegex = /\b[A-Za-z]:[\\/][^\s"'<>)}\`]+/g;

  // Sort known workspaces longest-first so nested workspaces match specifically
  const sortedKnown = knownWorkspaces
    .filter((w) => typeof w === 'string' && w.length > 0)
    .sort((a, b) => b.length - a.length);

  const WINDOWS_SYSTEM_ROOTS = new Set([
    'windows',
    'program files',
    'program files (x86)',
    'programdata',
    '$recycle.bin',
    'system volume information',
    'users'
  ]);

  const isIgnoredPath = (candidate: string): boolean => {
    const relFromHome = toPosixRelativePath(homeDir, candidate);
    if (relFromHome !== null) {
      if (!relFromHome) return true;
      const topSeg = relFromHome.split('/')[0];
      if (!topSeg || topSeg.startsWith('.')) return true;
      if (!homeDirOverride && process.platform === 'win32' && topSeg.toLowerCase() === 'appdata') {
        return true;
      }
      return false;
    }

    // Allow Windows projects on non-home drives (e.g. D:\projects\...) while skipping OS system dirs
    if (isWindowsAbsolutePath(candidate)) {
      const normalized = candidate.replace(/\\/g, '/');
      const segs = normalized.replace(/^[A-Za-z]:\/+/, '').split('/').filter(Boolean);
      if (segs.length === 0) return true;
      if (segs[0].startsWith('.') || WINDOWS_SYSTEM_ROOTS.has(segs[0].toLowerCase())) {
        return true;
      }
      return false;
    }

    // On POSIX, ignore system paths outside $HOME (e.g. /usr, /etc, /tmp)
    return true;
  };

  const addVote = (candidatePath: string, weight: number): void => {
    const cleaned = candidatePath.trim().replace(/[.,;:!?]+$/, '');
    if (!cleaned || !isAnyAbsolutePath(cleaned)) return;

    // 1. Real opened IDE/editor workspaces get 3x confidence multiplier over heuristic folder guessing
    for (const wp of sortedKnown) {
      if (isPathEqualOrInside(cleaned, wp)) {
        counts.set(wp, (counts.get(wp) ?? 0) + weight * 3);
        return;
      }
    }

    if (isIgnoredPath(cleaned)) {
      return;
    }

    // 2. Otherwise infer project root from directory markers
    const root = findProjectRoot(cleaned, homeDir);
    if (root) {
      counts.set(root, (counts.get(root) ?? 0) + weight);
    }
  };

  const scanChunk = (chunk: string, recencyMultiplier: number, maxLines: number): void => {
    const lines = chunk.split('\n');
    let parsedCount = 0;

    for (const line of lines) {
      if (!line.trim()) continue;
      let parsed: RawTranscriptLine;
      try {
        parsed = JSON.parse(line) as RawTranscriptLine;
      } catch {
        continue;
      }
      parsedCount++;

      if (parsed.type === 'USER_INPUT' && typeof parsed.content === 'string') {
        const metaMatch = parsed.content.match(/<ADDITIONAL_METADATA>([\s\S]*?)<\/ADDITIONAL_METADATA>/);
        if (metaMatch) {
          const meta = metaMatch[1];
          const activeMatch = meta.match(/^Active Document:\s*((?:\/|[A-Za-z]:[\\/]|\\\\)[^\r\n(]+?)(?:\s*\(|$)/m);
          if (activeMatch?.[1]) {
            addVote(activeMatch[1].trim(), 8 * recencyMultiplier);
          }
          const otherMatches = meta.matchAll(/^-\s*((?:\/|[A-Za-z]:[\\/]|\\\\)[^\r\n(]+?)(?:\s*\(|$)/gm);
          for (const m of otherMatches) {
            if (m[1]) addVote(m[1].trim(), 4 * recencyMultiplier);
          }
        }
        continue;
      }

      if (parsed.type === 'PLANNER_RESPONSE' && Array.isArray(parsed.tool_calls)) {
        for (const tc of parsed.tool_calls) {
          const name = tc.name || '';
          const args = tc.args || {};
          if (
            name === 'read_file' ||
            name === 'write_file' ||
            name === 'edit_file' ||
            name === 'replace_file_content' ||
            name === 'write_to_file' ||
            name === 'view_file'
          ) {
            const p = unwrapArgString(args.Path || args.TargetFile || args.AbsolutePath);
            if (p) addVote(p, 3 * recencyMultiplier);
          } else if (name === 'run_command') {
            const cwd = unwrapArgString(args.Cwd);
            if (cwd) addVote(cwd, 4 * recencyMultiplier);
            const cmd = unwrapArgString(args.CommandLine);
            if (cmd) {
              const seenInCmd = new Set<string>();
              const collectMatches = (re: RegExp): void => {
                re.lastIndex = 0;
                let m: RegExpExecArray | null;
                while ((m = re.exec(cmd)) !== null) {
                  const key = normalizePathForCompare(m[0]);
                  if (!seenInCmd.has(key)) {
                    seenInCmd.add(key);
                    addVote(m[0], 1 * recencyMultiplier);
                  }
                }
              };
              collectMatches(homePathRegex);
              if (process.platform === 'win32' || isWindowsAbsolutePath(homeDir)) {
                collectMatches(winDrivePathRegex);
              }
            }
          }
        }
      }

      if (parsedCount >= maxLines) break;
    }
  };

  if (headRaw) scanChunk(headRaw, 1, 80);
  if (tailRaw) scanChunk(tailRaw, 2, 120);

  return counts;
}

/**
 * Infers the real workspace/project root for a conversation by aggregating weighted
 * structured path votes from its transcript.
 */
export function inferWorkspaceFromTranscript(
  conversationId: string,
  knownWorkspaces: string[] = [],
  overridePath?: string,
  homeDirOverride?: string
): { workspacePath: string; projectName: string } | null {
  const counts = extractWorkspaceVotesFromTranscript(conversationId, knownWorkspaces, overridePath, homeDirOverride);
  let bestRoot: string | null = null;
  let bestCount = 0;
  for (const [root, count] of counts.entries()) {
    if (count > bestCount) {
      bestRoot = root;
      bestCount = count;
    }
  }

  if (bestRoot) {
    return { workspacePath: bestRoot, projectName: path.basename(bestRoot) };
  }
  return null;
}

/**
 * Resolves the exact full `workspacePath` for an authoritative project name (e.g. read from
 * Antigravity's own conversation sidebar) against known editor workspaces.
 * Never returns an unrelated parent/child directory whose basename does not match `exactProjectName`.
 */
export function resolveWorkspaceForProjectName(
  exactProjectName: string,
  knownWorkspaces: string[] = [],
  transcriptVotes?: Map<string, number>
): string | undefined {
  const cleanName = exactProjectName.trim();
  if (!cleanName) return undefined;

  const uniqueWorkspaces = Array.from(new Set(knownWorkspaces.filter((w) => typeof w === 'string' && w.length > 0)));
  let matches = uniqueWorkspaces.filter((wp) => path.basename(wp) === cleanName);
  if (matches.length === 0) {
    const lower = cleanName.toLowerCase();
    matches = uniqueWorkspaces.filter((wp) => path.basename(wp).toLowerCase() === lower);
  }

  if (matches.length === 1) {
    return matches[0];
  }

  if (matches.length > 1) {
    if (transcriptVotes && transcriptVotes.size > 0) {
      let best = matches[0];
      let bestScore = -1;
      for (const candidate of matches) {
        const score = transcriptVotes.get(candidate) ?? 0;
        if (score > bestScore) {
          bestScore = score;
          best = candidate;
        }
      }
      return best;
    }
    return matches[0];
  }

  // Fallback: only accept a transcript-voted path if its basename matches the authoritative project name
  if (transcriptVotes && transcriptVotes.size > 0) {
    const lower = cleanName.toLowerCase();
    let best: string | undefined;
    let bestScore = 0;
    for (const [wp, score] of transcriptVotes.entries()) {
      if (path.basename(wp).toLowerCase() === lower && score > bestScore) {
        best = wp;
        bestScore = score;
      }
    }
    if (best) return best;
  }

  return undefined;
}

const PROJECT_ROOT_MARKERS = [
  '.git',
  '.vscode',
  '.agents',
  '.agent',
  'package.json',
  'pyproject.toml',
  'Cargo.toml',
  'go.mod',
  'CMakeLists.txt',
  'Makefile',
  'pom.xml',
  'build.gradle',
  'requirements.txt',
  'setup.py'
];

function findProjectRoot(absPath: string, homeDir: string): string | null {
  let cur = absPath;
  try {
    if (fs.existsSync(cur) && fs.statSync(cur).isFile()) {
      cur = path.dirname(cur);
    } else if (!fs.existsSync(cur)) {
      cur = path.dirname(cur);
    }
  } catch {
    return null;
  }

  // Walk up looking for standard project root markers (nearest marker wins)
  const normHome = normalizePathForCompare(homeDir);
  let probe = cur;
  for (let depth = 0; depth < 10; depth++) {
    if (!probe || normalizePathForCompare(probe) === normHome || probe === path.dirname(probe)) break;
    try {
      if (PROJECT_ROOT_MARKERS.some((marker) => fs.existsSync(path.join(probe, marker)))) {
        return probe;
      }
    } catch {
      break;
    }
    probe = path.dirname(probe);
  }

  // Fallback when no marker exists: preserve up to 3 levels under $HOME (or drive root on Windows)
  const baseDir = isPathEqualOrInside(cur, homeDir)
    ? homeDir
    : isWindowsAbsolutePath(cur)
      ? path.parse(cur).root
      : null;
  if (!baseDir) return null;

  const rel = path.relative(baseDir, cur);
  const segs = rel.split(path.sep).filter(Boolean);
  for (const depth of [3, 2, 1]) {
    if (segs.length >= depth) {
      const candidate = path.join(baseDir, ...segs.slice(0, depth));
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}
