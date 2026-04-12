import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { discoverMarkdownFiles } from '../src/server/session.ts';

test('discoverMarkdownFiles returns markdown files in path order', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'markdown-markdown-'));

  await mkdir(path.join(root, 'docs'), { recursive: true });
  await mkdir(path.join(root, 'nested', 'more'), { recursive: true });

  await writeFile(path.join(root, 'notes.txt'), 'ignore me');
  await writeFile(path.join(root, 'docs', 'alpha.md'), '# Alpha\n\nFirst file');
  await writeFile(path.join(root, 'nested', 'more', 'beta.markdown'), '# Beta\n\nSecond file');

  const files = await discoverMarkdownFiles(root);

  assert.deepEqual(
    files.map((file) => file.relativePath),
    ['docs/alpha.md', 'nested/more/beta.markdown'],
  );
  assert.equal(files[0].name, 'alpha.md');
  assert.equal(files[0].content, '# Alpha\n\nFirst file');
  assert.equal(files[1].content, '# Beta\n\nSecond file');
});
