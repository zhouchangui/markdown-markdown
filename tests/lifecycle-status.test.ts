import assert from 'node:assert/strict';
import test from 'node:test';

import { buildCompletedStatus, buildFailedStatus, buildRunningStatus } from '../src/lib/lifecycle.ts';
import type { ReviewLifecycleStatus } from '../src/types.ts';

const baseContext = {
  sessionId: 'session-123',
  rootPath: '/workspace/docs',
  mode: 'directory' as const,
  browserMode: 'system' as const,
  cloudflareMode: 'required' as const,
  reviewUrl: 'https://eco-effectiveness-course-sound.trycloudflare.com',
  publicUrl: 'https://eco-effectiveness-course-sound.trycloudflare.com',
  outputPath: '/tmp/result.json',
  statusPath: '/tmp/status.json',
  startedAt: '2026-04-13T10:00:00.000Z',
};

test('buildRunningStatus marks the session as running', () => {
  const status = buildRunningStatus(baseContext);

  assert.equal(status.phase, 'running');
  assert.equal(status.sessionId, baseContext.sessionId);
  assert.equal(status.reviewUrl, baseContext.reviewUrl);
});

test('buildCompletedStatus records completion metadata', () => {
  const status = buildCompletedStatus(baseContext, '2026-04-13T10:42:00.000Z', 3);

  assert.equal(status.phase, 'completed');
  assert.equal(status.annotationCount, 3);
  assert.equal(status.submittedAt, '2026-04-13T10:42:00.000Z');
});

test('buildFailedStatus records the failure message', () => {
  const status = buildFailedStatus(baseContext, 'cloudflared is missing');

  assert.equal(status.phase, 'failed');
  assert.equal(status.error, 'cloudflared is missing');
});

test('ReviewLifecycleStatus supports async waiting states', () => {
  const status: ReviewLifecycleStatus = {
    ...baseContext,
    action: 'continue_review',
    phase: 'waiting_for_review',
    publicUrl: null,
    reviewUrl: 'http://127.0.0.1:43125',
    round: 2,
    updatedAt: '2026-04-13T10:05:00.000Z',
  };

  assert.equal(status.phase, 'waiting_for_review');
  assert.equal(status.action, 'continue_review');
  assert.equal(status.round, 2);
});
