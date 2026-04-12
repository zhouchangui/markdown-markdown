import assert from 'node:assert/strict';
import { mkdtempSync, symlinkSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { isDirectExecutionEntry, parseCliArgs } from '../src/cli.ts';

test('parseCliArgs accepts system browser mode', () => {
  const parsed = parseCliArgs(['--browser', 'system', './fixtures/e2e-large.md']);

  assert.equal(parsed.targetArg, './fixtures/e2e-large.md');
  assert.equal(parsed.browserMode, 'system');
});

test('parseCliArgs defaults to app browser mode', () => {
  const parsed = parseCliArgs(['./fixtures/e2e-large.md']);

  assert.equal(parsed.targetArg, './fixtures/e2e-large.md');
  assert.equal(parsed.browserMode, 'app');
  assert.equal(parsed.cloudflareMode, 'auto');
  assert.equal(parsed.outputPath, null);
  assert.equal(parsed.statusPath, null);
});

test('parseCliArgs accepts cloudflare, output, and status options', () => {
  const parsed = parseCliArgs([
    '--browser=system',
    '--cloudflare',
    '--output',
    './out/result.json',
    '--status-file=./out/status.json',
    './fixtures/e2e-large.md',
  ]);

  assert.equal(parsed.targetArg, './fixtures/e2e-large.md');
  assert.equal(parsed.browserMode, 'system');
  assert.equal(parsed.cloudflareMode, 'required');
  assert.equal(parsed.outputPath, './out/result.json');
  assert.equal(parsed.statusPath, './out/status.json');
});

test('parseCliArgs accepts explicit no-cloudflare mode', () => {
  const parsed = parseCliArgs(['--no-cloudflare', './fixtures/e2e-large.md']);

  assert.equal(parsed.cloudflareMode, 'off');
});

test('isDirectExecutionEntry treats symlinked bin paths as direct execution', () => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'markdown-markdown-cli-'));
  const symlinkPath = path.join(tempDir, 'markdown-markdown.ts');
  const moduleUrl = new URL('../src/cli.ts', import.meta.url).href;
  const modulePath = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

  try {
    symlinkSync(modulePath, symlinkPath);

    assert.equal(isDirectExecutionEntry(symlinkPath, moduleUrl), true);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
