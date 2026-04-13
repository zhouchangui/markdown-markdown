import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';

import { buildAssetRequestUrl, isRemoteAssetSrc } from '../src/lib/asset-url.ts';
import { resolveAssetPath } from '../src/server/asset-path.ts';

test('buildAssetRequestUrl keeps local image sources routed through the asset endpoint', () => {
  const url = buildAssetRequestUrl('/Users/zcg/workroot/ markdown-markdown/fixtures/spec.md', 'assets/figure-1.svg');

  assert.equal(
    url,
    '/api/assets?source=%2FUsers%2Fzcg%2Fworkroot%2F+markdown-markdown%2Ffixtures%2Fspec.md&src=assets%2Ffigure-1.svg',
  );
});

test('isRemoteAssetSrc leaves embedded and network sources untouched', () => {
  assert.equal(isRemoteAssetSrc('https://example.com/image.svg'), true);
  assert.equal(isRemoteAssetSrc('data:image/svg+xml,%3Csvg%3E'), true);
  assert.equal(isRemoteAssetSrc('assets/figure-1.svg'), false);
});

test('resolveAssetPath resolves local assets next to the markdown file and blocks traversal', () => {
  const rootPath = '/Users/zcg/workroot/ markdown-markdown/fixtures/e2e-2000.md';
  const sourceFilePath = '/Users/zcg/workroot/ markdown-markdown/fixtures/e2e-2000.md';
  const assetPath = resolveAssetPath({
    mode: 'file',
    rootPath,
    sourceFilePath,
    src: 'assets/figure-1.svg',
  });
  const escapedPath = resolveAssetPath({
    mode: 'file',
    rootPath,
    sourceFilePath,
    src: '../outside.svg',
  });

  assert.equal(assetPath, path.resolve('/Users/zcg/workroot/ markdown-markdown/fixtures', 'assets/figure-1.svg'));
  assert.equal(escapedPath, null);
});
