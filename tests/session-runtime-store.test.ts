import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { createSession, readActiveSessionRuntime, writeSessionRuntime } from '../src/server/session-store.ts';

async function createStateRoot() {
  return mkdtemp(path.join(tmpdir(), 'markdown-markdown-runtime-store-'));
}

test('writeSessionRuntime persists runtime metadata for the active session', async () => {
  const stateRoot = await createStateRoot();
  const session = await createSession(
    {
      sessionId: 'session-1',
      rootPath: '/tmp/spec.md',
      mode: 'file',
      files: [],
      annotations: [],
    },
    { stateRoot },
  );

  await writeSessionRuntime(
    session.sessionId,
    {
      browserMode: 'system',
      cloudflareMode: 'required',
      controlUrl: 'http://127.0.0.1:4010',
      hostPid: 4010,
      publicUrl: 'https://example.trycloudflare.com',
      reviewUrl: 'https://example.trycloudflare.com',
      startedAt: '2026-04-13T00:00:00.000Z',
    },
    { stateRoot },
  );

  const runtime = await readActiveSessionRuntime({ stateRoot });

  assert.ok(runtime);
  assert.equal(runtime?.sessionId, session.sessionId);
  assert.equal(runtime?.controlUrl, 'http://127.0.0.1:4010');
  assert.equal(runtime?.publicUrl, 'https://example.trycloudflare.com');
});
