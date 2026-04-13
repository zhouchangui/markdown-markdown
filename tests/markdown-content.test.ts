import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { normalizeRenderableMarkdown } from '../src/lib/markdown-content.ts';

test('normalizeRenderableMarkdown converts simple figure html blocks into renderable markdown', () => {
  const input = [
    '<figure>',
    '  <img src="assets/figure-preview.svg" alt="System overview" />',
    '  <figcaption>System overview</figcaption>',
    '</figure>',
  ].join('\n');

  const output = normalizeRenderableMarkdown(input);

  assert.match(output, /^!\[System overview\]\(assets\/figure-preview\.svg\)\n\n\*System overview\*/);
  assert.equal(output.split('\n').length, input.split('\n').length);
});

test('e2e fixtures do not rely on example.com image placeholders', () => {
  const fixturePaths = [
    fileURLToPath(new URL('../fixtures/e2e-2000.md', import.meta.url)),
    fileURLToPath(new URL('../fixtures/e2e-multi/e2e-2000.md', import.meta.url)),
  ];

  for (const fixturePath of fixturePaths) {
    const content = readFileSync(fixturePath, 'utf8');
    assert.doesNotMatch(content, /https:\/\/example\.com\/assets\/figure-\d+\.png/);
  }
});
