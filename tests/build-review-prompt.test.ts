import assert from 'node:assert/strict';
import test from 'node:test';

import { buildReviewPrompt } from '../src/server/session.ts';

test('buildReviewPrompt groups notes by file and keeps line ranges', () => {
  const prompt = buildReviewPrompt({
    rootPath: '/workspace',
    files: [
      {
        id: 'docs/alpha.md',
        name: 'alpha.md',
        absolutePath: '/workspace/docs/alpha.md',
        relativePath: 'docs/alpha.md',
        content: '# Alpha',
        lineCount: 1,
      },
    ],
    annotations: [
      {
        annotationId: 'anno_1',
        filePath: 'docs/alpha.md',
        selection: { startLine: 1, endLine: 1 },
        selectedText: '# Alpha',
        note: 'Rewrite the heading to be more specific.',
        createdAt: '2026-04-12T00:00:00.000Z',
        updatedAt: '2026-04-12T00:00:00.000Z',
      },
    ],
  });

  assert.match(prompt, /\/workspace/);
  assert.match(prompt, /## docs\/alpha\.md/);
  assert.match(prompt, /L1-L1/);
  assert.match(prompt, /Rewrite the heading to be more specific\./);
  assert.match(prompt, /# Alpha/);
});
