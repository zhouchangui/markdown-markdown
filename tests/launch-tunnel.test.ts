import assert from 'node:assert/strict';
import test from 'node:test';
import { chmod, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { launchCloudflaredTunnel } from '../src/server/tunnel.ts';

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

test('launchCloudflaredTunnel resolves the public URL from cloudflared output', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'markdown-markdown-tunnel-'));
  const binDir = path.join(root, 'bin');
  const recordFile = path.join(root, 'args.txt');
  await mkdir(binDir, { recursive: true });

  const fakeTunnel = path.join(binDir, 'cloudflared');
  await writeFile(
    fakeTunnel,
    `#!/bin/sh\nif [ "$1" = "--version" ]; then\n  exit 0\nfi\nprintf '%s\\n' "$@" > "$RECORD_FILE"\nprintf '%s\\n' 'https://tiny.example.trycloudflare.com' >&2\ntrap 'exit 0' TERM INT\nwhile :; do\n  sleep 1\ndone\n`,
  );
  await chmod(fakeTunnel, 0o755);

  const originalRecordFile = process.env.RECORD_FILE;
  const originalFetch = globalThis.fetch;
  const fetchCalls: string[] = [];
  process.env.RECORD_FILE = recordFile;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetchCalls.push(String(input));
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const tunnel = await launchCloudflaredTunnel('http://127.0.0.1:4321', {
      executableCandidates: [fakeTunnel],
    });

    assert.ok(tunnel);
    assert.equal(tunnel?.publicUrl, 'https://tiny.example.trycloudflare.com');

    await waitForFile(recordFile);
    const recordedArgs = await readFile(recordFile, 'utf8');
    assert.match(recordedArgs, /tunnel/);
    assert.match(recordedArgs, /--url/);
    assert.match(recordedArgs, /http:\/\/127\.0\.0\.1:4321/);
    assert.ok(fetchCalls.some((url) => url.includes('/api/session')));

    const exitPromise = new Promise<number | null>((resolve) => {
      tunnel?.process?.once('exit', (code) => resolve(code));
    });
    await tunnel?.close();
    const exitCode = await Promise.race([
      exitPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
    ]);

    assert.equal(exitCode, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalRecordFile === undefined) {
      delete process.env.RECORD_FILE;
    } else {
      process.env.RECORD_FILE = originalRecordFile;
    }
  }
});

test('launchCloudflaredTunnel returns null when cloudflared is unavailable', async () => {
  const tunnel = await launchCloudflaredTunnel('http://127.0.0.1:4321', {
    executableCandidates: [],
  });

  assert.equal(tunnel, null);
});
