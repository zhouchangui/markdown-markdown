import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ACTIVE_FILE_PANE_CLASS_NAME,
  MARKDOWN_FIGURE_LABEL_CLASS_NAME,
  MARKDOWN_IMAGE_WRAPPER_CLASS_NAME,
  MARKDOWN_IMAGE_CLASS_NAME,
  MARKDOWN_VIEWER_CONTAINER_CLASS_NAME,
  MARKDOWN_VIEWER_CONTENT_CLASS_NAME,
} from '../src/lib/markdown-layout.ts';

test('markdown image layout keeps figures centered and capped to a readable size', () => {
  assert.match(MARKDOWN_IMAGE_WRAPPER_CLASS_NAME, /\bmx-auto\b/);
  assert.match(MARKDOWN_IMAGE_WRAPPER_CLASS_NAME, /\bw-fit\b/);
  assert.match(MARKDOWN_IMAGE_CLASS_NAME, /max-h-\[24rem\]/);
  assert.match(MARKDOWN_IMAGE_CLASS_NAME, /max-w-\[min\(100%,36rem\)\]/);
});

test('markdown viewer layout keeps the reading pane centered', () => {
  assert.match(ACTIVE_FILE_PANE_CLASS_NAME, /\bw-full\b/);
  assert.match(ACTIVE_FILE_PANE_CLASS_NAME, /\bflex-1\b/);
  assert.match(ACTIVE_FILE_PANE_CLASS_NAME, /\bjustify-center\b/);
  assert.match(MARKDOWN_VIEWER_CONTAINER_CLASS_NAME, /\bw-full\b/);
  assert.match(MARKDOWN_VIEWER_CONTENT_CLASS_NAME, /\bmx-auto\b/);
  assert.match(MARKDOWN_VIEWER_CONTENT_CLASS_NAME, /\bmax-w-3xl\b/);
});

test('placeholder figure labels stay small and centered', () => {
  assert.match(MARKDOWN_FIGURE_LABEL_CLASS_NAME, /\bmx-auto\b/);
  assert.match(MARKDOWN_FIGURE_LABEL_CLASS_NAME, /\bw-fit\b/);
  assert.match(MARKDOWN_FIGURE_LABEL_CLASS_NAME, /\btext-center\b/);
});
