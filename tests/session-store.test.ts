import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import type { ReviewSessionData } from '../src/types.ts';
import {
  closeSession,
  createSession,
  getActiveSession,
  incrementSessionRound,
  setSessionPhase,
} from '../src/server/session-store.ts';

async function createStateRoot(): Promise<string> {
  return mkdtemp(path.join(tmpdir(), 'markdown-markdown-session-store-'));
}

function buildBaseInput(): ReviewSessionData {
  return {
    rootPath: '/workspace/specs.md',
    mode: 'file',
    files: [
      {
        id: 'specs.md',
        name: 'specs.md',
        relativePath: 'specs.md',
        absolutePath: '/workspace/specs.md',
        content: '# Specs\n\nBody copy',
        lineCount: 3,
      },
    ],
    annotations: [],
  };
}

test('createSession refuses a second active session', async () => {
  const stateRoot = await createStateRoot();
  await createSession(buildBaseInput(), { stateRoot });

  await assert.rejects(() => createSession(buildBaseInput(), { stateRoot }), /active review session/i);
});

test('getActiveSession returns the active session record', async () => {
  const stateRoot = await createStateRoot();
  const created = await createSession(buildBaseInput(), { stateRoot });
  const active = await getActiveSession({ stateRoot });

  assert.ok(active);
  assert.equal(active.sessionId, created.sessionId);
  assert.equal(active.phase, 'waiting_for_review');
  assert.equal(active.round, 1);
});

test('incrementSessionRound records a new round for the active session', async () => {
  const stateRoot = await createStateRoot();
  const created = await createSession(buildBaseInput(), { stateRoot });
  const updated = await incrementSessionRound(
    created.sessionId,
    {
      files: [
        {
          ...created.files[0],
          content: '# Specs\n\nUpdated body copy',
        },
      ],
    },
    { stateRoot },
  );

  assert.equal(updated.round, 2);
  assert.equal(updated.files[0].content, '# Specs\n\nUpdated body copy');
});

test('setSessionPhase marks the active session as abandoned', async () => {
  const stateRoot = await createStateRoot();
  const created = await createSession(buildBaseInput(), { stateRoot });
  const updated = await setSessionPhase(created.sessionId, 'abandoned', { stateRoot });

  assert.equal(updated.phase, 'abandoned');
});

test('closeSession clears the active session pointer', async () => {
  const stateRoot = await createStateRoot();
  const created = await createSession(buildBaseInput(), { stateRoot });

  await closeSession(created.sessionId, { stateRoot });

  const active = await getActiveSession({ stateRoot });
  assert.equal(active, null);
});
