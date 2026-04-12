import assert from 'node:assert/strict';
import test from 'node:test';
import { chmod, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { launchBrowser } from '../src/server/browser.ts';

async function waitForFile(filePath: string): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      await readFile(filePath, 'utf8');
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  throw new Error(`Timed out waiting for ${filePath}`);
}

test('launchBrowser starts and stops a browser candidate process', async () => {
  if (process.platform === 'win32') {
    return;
  }

  const root = await mkdtemp(path.join(tmpdir(), 'markdown-markdown-browser-'));
  const binDir = path.join(root, 'bin');
  const recordFile = path.join(root, 'args.txt');
  await mkdir(binDir, { recursive: true });

  const fakeBrowser = path.join(binDir, 'google-chrome');
  await writeFile(
    fakeBrowser,
    `#!/bin/sh\nif [ "$1" = "--version" ]; then\n  exit 0\nfi\nprintf '%s\\n' "$@" > "$RECORD_FILE"\ntrap 'exit 0' TERM INT\nwhile :; do\n  sleep 1\ndone\n`,
  );
  await chmod(fakeBrowser, 0o755);

  const originalRecordFile = process.env.RECORD_FILE;
  process.env.RECORD_FILE = recordFile;

  try {
    const browser = await launchBrowser('http://127.0.0.1:4321', {
      executableCandidates: [fakeBrowser],
      allowSystemFallback: false,
    });

    assert.equal(browser.browserName, 'google-chrome');

    await waitForFile(recordFile);
    const recordedArgs = await readFile(recordFile, 'utf8');
    assert.match(recordedArgs, /--app=http:\/\/127\.0\.0\.1:4321/);
    assert.match(recordedArgs, /--user-data-dir=/);

    const exitPromise = new Promise<number | null>((resolve) => {
      browser.process?.once('exit', (code) => resolve(code));
    });
    await browser.close();
    const exitCode = await Promise.race([
      exitPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
    ]);

    assert.equal(exitCode, 0);
  } finally {
    if (originalRecordFile === undefined) {
      delete process.env.RECORD_FILE;
    } else {
      process.env.RECORD_FILE = originalRecordFile;
    }
  }
});
