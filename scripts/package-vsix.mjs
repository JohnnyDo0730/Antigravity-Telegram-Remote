import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scriptPath = path.join(rootDir, 'scripts', 'build-vsix.py');

const candidates =
  process.platform === 'win32'
    ? [
        { cmd: 'python', args: [scriptPath] },
        { cmd: 'py', args: ['-3', scriptPath] },
        { cmd: 'python3', args: [scriptPath] }
      ]
    : [
        { cmd: 'python3', args: [scriptPath] },
        { cmd: 'python', args: [scriptPath] }
      ];

for (const candidate of candidates) {
  const probe = spawnSync(candidate.cmd, ['--version'], {
    stdio: 'pipe',
    windowsHide: true
  });
  if (probe.error || probe.status !== 0) {
    continue;
  }

  const run = spawnSync(candidate.cmd, candidate.args, {
    cwd: rootDir,
    stdio: 'inherit',
    windowsHide: true
  });
  process.exit(run.status ?? 1);
}

console.error(
  'Error: Python 3 is required to package VSIX, but none of python3 / python / py -3 was found in PATH.'
);
process.exit(1);
