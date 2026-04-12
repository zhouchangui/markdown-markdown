import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { discoverMarkdownFiles } from '../src/server/session.ts';

test('discoverMarkdownFiles returns a single markdown file target', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'markdown-markdown-file-'));
  const filePath = path.join(root, 'guide.md');

  await writeFile(filePath, '# Guide\n\nOne file only');

  const files = await discoverMarkdownFiles(filePath);

  assert.equal(files.length, 1);
  assert.equal(files[0].relativePath, 'guide.md');
  assert.equal(files[0].name, 'guide.md');
  assert.equal(files[0].content, '# Guide\n\nOne file only');
});
