import assert from 'node:assert/strict';
import test from 'node:test';

import { parseCliInvocation } from '../src/cli.ts';

test('parseCliInvocation supports review create with browser and cloudflare options', () => {
  const parsed = parseCliInvocation([
    'review',
    'create',
    '--browser',
    'system',
    '--cloudflare',
    './fixtures/e2e-large.md',
  ]);

  assert.equal(parsed.kind, 'review');
  assert.equal(parsed.reviewCommand, 'create');
  assert.equal(parsed.targetArg, './fixtures/e2e-large.md');
  assert.equal(parsed.browserMode, 'system');
  assert.equal(parsed.cloudflareMode, 'required');
});

test('parseCliInvocation supports review wait without a target path', () => {
  const parsed = parseCliInvocation(['review', 'wait']);

  assert.equal(parsed.kind, 'review');
  assert.equal(parsed.reviewCommand, 'wait');
  assert.equal(parsed.targetArg, null);
});

test('parseCliInvocation keeps the legacy direct review mode intact', () => {
  const parsed = parseCliInvocation(['./fixtures/e2e-large.md']);

  assert.equal(parsed.kind, 'legacy');
  assert.equal(parsed.targetArg, './fixtures/e2e-large.md');
});
