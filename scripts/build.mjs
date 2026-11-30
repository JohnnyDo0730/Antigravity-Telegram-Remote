import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extDistDir = path.join(rootDir, 'packages', 'extension', 'dist');
const optionalAdapters = [
  {
    name: 'cdp-injector.js',
    entry: path.join(rootDir, 'packages', 'extension', 'src', 'adapters', 'cdp-injector.ts'),
    out: path.join(extDistDir, 'cdp-injector.js')
  },
  {
    name: 'cdp-interaction.js',
    entry: path.join(rootDir, 'packages', 'extension', 'src', 'adapters', 'cdp-interaction.ts'),
    out: path.join(extDistDir, 'cdp-interaction.js')
  }
];

async function main() {
  const builds = [
    esbuild.build({
      entryPoints: [path.join(rootDir, 'packages', 'extension', 'src', 'extension.ts')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      sourcemap: true,
      external: ['vscode'],
      outfile: path.join(extDistDir, 'extension.js')
    }),
    esbuild.build({
      entryPoints: [path.join(rootDir, 'packages', 'daemon', 'src', 'index.ts')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      sourcemap: true,
      outfile: path.join(extDistDir, 'daemon.js')
    })
  ];

  // Optional CDP adapters: if any file is removed, build succeeds cleanly without it
  const builtOptional = [];
  for (const adapter of optionalAdapters) {
    if (fs.existsSync(adapter.entry)) {
      builtOptional.push(adapter.name);
      builds.push(
        esbuild.build({
          entryPoints: [adapter.entry],
          bundle: true,
          platform: 'node',
          format: 'cjs',
          target: 'node22',
          sourcemap: true,
          outfile: adapter.out
        })
      );
    } else {
      fs.rmSync(adapter.out, { force: true });
      fs.rmSync(`${adapter.out}.map`, { force: true });
    }
  }

  await Promise.all(builds);
  console.log(
    builtOptional.length > 0
      ? `Built extension.js, daemon.js, and optional ${builtOptional.join(', ')} into packages/extension/dist/`
      : 'Built extension.js and daemon.js into packages/extension/dist/ (optional CDP adapters absent)'
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
