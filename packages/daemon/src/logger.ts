import fs from 'node:fs';

const DEFAULT_MAX_LOG_BYTES = 5 * 1024 * 1024; // 5 MB active log (+ 1 rotated .1 backup <= 10 MB total)

export class DaemonLogger {
  private readonly maxBytes: number;
  private currentBytes = 0;

  constructor(
    private readonly logPath: string,
    private readonly alsoStdout = process.env.AGY_TG_STDOUT === '1',
    maxBytes = DEFAULT_MAX_LOG_BYTES
  ) {
    this.maxBytes = Math.max(1024, maxBytes);
    try {
      if (fs.existsSync(this.logPath)) {
        this.currentBytes = fs.statSync(this.logPath).size;
      }
    } catch {
      this.currentBytes = 0;
    }
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.write('INFO', message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write('WARN', message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.write('ERROR', message, meta);
  }

  private rotateIfNeeded(incomingBytes: number): void {
    if (this.currentBytes + incomingBytes <= this.maxBytes) return;
    try {
      if (fs.existsSync(this.logPath)) {
        const backupPath = `${this.logPath}.1`;
        fs.renameSync(this.logPath, backupPath);
      }
      this.currentBytes = 0;
    } catch {
      // If rename fails (e.g. locked file), continue appending without crashing daemon
    }
  }

  private write(level: 'INFO' | 'WARN' | 'ERROR', message: string, meta?: Record<string, unknown>): void {
    const safeMeta = meta ? ` ${JSON.stringify(redact(meta))}` : '';
    const line = `[${new Date().toISOString()}] [${level}] ${message}${safeMeta}\n`;
    const byteLen = Buffer.byteLength(line, 'utf8');
    try {
      this.rotateIfNeeded(byteLen);
      fs.appendFileSync(this.logPath, line, { encoding: 'utf8', mode: 0o600 });
      this.currentBytes += byteLen;
    } catch {
      // Ignore log write failures
    }
    if (this.alsoStdout) {
      process.stdout.write(line);
    }
  }
}

function redact(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (/token|secret|csrf|auth/i.test(k)) {
      out[k] = typeof v === 'string' && v.length > 0 ? '<redacted>' : '';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = redact(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}
