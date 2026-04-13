import assert from 'node:assert/strict';
import test from 'node:test';

import { buildReviewDocumentTitle } from '../src/lib/document-title.ts';

test('buildReviewDocumentTitle uses the active file name and waiting status', () => {
  const title = buildReviewDocumentTitle('AGENT.md', 'waiting_for_review');

  assert.equal(title, 'AGENT.md · Waiting for review');
});

test('buildReviewDocumentTitle uses a waiting-for-refresh status label', () => {
  const title = buildReviewDocumentTitle('README.md', 'awaiting_refresh');

  assert.equal(title, 'README.md · Waiting for changes');
});
