import fs from 'node:fs';

export class DaemonLogger {
  constructor(
    private readonly logPath: string,
    private readonly alsoStdout = process.env.AGY_TG_STDOUT === '1'
  ) {}

  info(message: string, meta?: Record<string, unknown>): void {
    this.write('INFO', message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write('WARN', message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.write('ERROR', message, meta);
  }

  private write(level: 'INFO' | 'WARN' | 'ERROR', message: string, meta?: Record<string, unknown>): void {
    const safeMeta = meta ? ` ${JSON.stringify(redact(meta))}` : '';
    const line = `[${new Date().toISOString()}] [${level}] ${message}${safeMeta}\n`;
    try {
      fs.appendFileSync(this.logPath, line, { encoding: 'utf8', mode: 0o600 });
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
