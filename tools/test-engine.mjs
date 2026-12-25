#!/usr/bin/env node
/**
 * Runs the engine's unit tests (tests/engine/*.test.ts) with Node's own test runner.
 *
 *   node tools/test-engine.mjs            every test file
 *   node tools/test-engine.mjs loop i18n  only tests/engine/loop.test.ts and i18n.test.ts
 *
 * The tests and the engine are TypeScript with imports that have no file extension, which Node
 * can't load by itself, so each test file is first bundled with esbuild (already here for the
 * games) into one plain module in a temporary folder, and `node --test` runs those. Each file
 * runs in its own process, so a test can set up its own fake `document` or `localStorage` before
 * it loads the engine.
 */
import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TESTS = join(ROOT, 'tests/engine');

const only = process.argv.slice(2);
const files = (await readdir(TESTS))
  .filter((name) => name.endsWith('.test.ts'))
  .filter((name) => only.length === 0 || only.includes(name.replace('.test.ts', '')))
  .sort();
if (files.length === 0) {
  console.error('no test files found in tests/engine');
  process.exit(1);
}

const isBun = typeof globalThis.Bun !== 'undefined';

/** Runs each test file in its own process so fake globals stay isolated. */
async function run() {
  if (isBun) {
    let status = 0;
    for (const name of files) {
      const ran = spawnSync(process.execPath, ['test', join(TESTS, name)], { stdio: 'inherit' });
      if ((ran.status ?? 1) !== 0) status = ran.status ?? 1;
    }
    return status;
  }
  const out = await mkdtemp(join(tmpdir(), 'arcade-engine-tests-'));
  try {
    await build({
      entryPoints: files.map((name) => join(TESTS, name)),
      outdir: out,
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node22',
      outExtension: { '.js': '.mjs' },
      sourcemap: 'inline',
      logLevel: 'warning',
    });
    const built = files.map((name) => join(out, name.replace(/\.ts$/u, '.mjs')));
    const ran = spawnSync(
      process.execPath,
      ['--enable-source-maps', '--test', '--test-reporter=spec', ...built],
      { stdio: 'inherit' },
    );
    return ran.status ?? 1;
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}
process.exitCode = await run();
