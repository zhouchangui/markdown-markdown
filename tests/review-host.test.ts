import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { startReviewHost } from '../src/server/host.ts';
import { discoverMarkdownFiles } from '../src/server/session.ts';

async function createFixture() {
  const root = await mkdtemp(path.join(tmpdir(), 'markdown-markdown-review-host-'));
  const staticDir = path.join(root, 'static');
  const assetsDir = path.join(root, 'assets');
  const markdownPath = path.join(root, 'spec.md');
  const stateRoot = path.join(root, 'state');

  await mkdir(staticDir, { recursive: true });
  await mkdir(assetsDir, { recursive: true });
  await writeFile(path.join(staticDir, 'index.html'), '<!doctype html><title>review</title>');
  await writeFile(
    path.join(assetsDir, 'figure.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160" viewBox="0 0 320 160">
  <rect width="320" height="160" rx="20" fill="#dbeafe" />
  <text x="160" y="92" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="700" fill="#1d4ed8">Figure</text>
</svg>`,
  );
  await writeFile(markdownPath, '# Spec\n\n![Figure](assets/figure.svg)\n\nFirst draft');

  return {
    markdownPath,
    root,
    stateRoot,
    staticDir,
  };
}

test('browser session endpoint returns the current round', async () => {
  const fixture = await createFixture();
  const files = await discoverMarkdownFiles(fixture.markdownPath);
  const host = await startReviewHost({
    files,
    mode: 'file',
    rootPath: fixture.markdownPath,
    stateRoot: fixture.stateRoot,
    staticDir: fixture.staticDir,
  });

  try {
    const response = await fetch(`${host.url}/api/session`);
    const session = (await response.json()) as { round: number };

    assert.equal(response.status, 200);
    assert.equal(session.round, 1);
  } finally {
    await host.close();
  }
});

test('submitting finish_review stores a result and marks the session finished', async () => {
  const fixture = await createFixture();
  const files = await discoverMarkdownFiles(fixture.markdownPath);
  const host = await startReviewHost({
    files,
    mode: 'file',
    rootPath: fixture.markdownPath,
    stateRoot: fixture.stateRoot,
    staticDir: fixture.staticDir,
  });

  try {
    const submitResponse = await fetch(`${host.url}/api/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'finish_review', annotations: [] }),
    });
    const submitResult = (await submitResponse.json()) as { action: string };
    const statusResponse = await fetch(`${host.url}/api/control/status`);
    const status = (await statusResponse.json()) as { phase: string };

    assert.equal(submitResponse.status, 200);
    assert.equal(submitResult.action, 'finish_review');
    assert.equal(status.phase, 'completed');
  } finally {
    await host.close();
  }
});

test('submitting continue_review moves the session to awaiting_refresh and refresh increments the round', async () => {
  const fixture = await createFixture();
  const files = await discoverMarkdownFiles(fixture.markdownPath);
  const host = await startReviewHost({
    files,
    mode: 'file',
    rootPath: fixture.markdownPath,
    stateRoot: fixture.stateRoot,
    staticDir: fixture.staticDir,
  });

  try {
    const submitResponse = await fetch(`${host.url}/api/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'continue_review', annotations: [] }),
    });
    const submitResult = (await submitResponse.json()) as { action: string };
    const statusResponse = await fetch(`${host.url}/api/control/status`);
    const status = (await statusResponse.json()) as { phase: string };

    await writeFile(fixture.markdownPath, '# Spec\n\nSecond draft');

    const refreshResponse = await fetch(`${host.url}/api/control/refresh`, {
      method: 'POST',
    });
    const refreshed = (await refreshResponse.json()) as { files: Array<{ content: string }>; round: number };

    assert.equal(submitResult.action, 'continue_review');
    assert.equal(status.phase, 'awaiting_refresh');
    assert.equal(refreshed.round, 2);
    assert.equal(refreshed.files[0].content, '# Spec\n\nSecond draft');
  } finally {
    await host.close();
  }
});

test('closing the managed browser without submission marks the session abandoned', async () => {
  const fixture = await createFixture();
  const files = await discoverMarkdownFiles(fixture.markdownPath);
  const host = await startReviewHost({
    files,
    mode: 'file',
    rootPath: fixture.markdownPath,
    stateRoot: fixture.stateRoot,
    staticDir: fixture.staticDir,
  });

  try {
    const abandoned = await host.notifyBrowserClosed();
    const statusResponse = await fetch(`${host.url}/api/control/status`);
    const status = (await statusResponse.json()) as { phase: string };

    assert.ok(abandoned);
    assert.equal(abandoned?.phase, 'abandoned');
    assert.equal(status.phase, 'abandoned');
  } finally {
    await host.close();
  }
});

test('static asset requests can serve local files next to the markdown source', async () => {
  const fixture = await createFixture();
  const files = await discoverMarkdownFiles(fixture.markdownPath);
  const host = await startReviewHost({
    files,
    mode: 'file',
    rootPath: fixture.markdownPath,
    stateRoot: fixture.stateRoot,
    staticDir: fixture.staticDir,
  });

  try {
    const response = await fetch(
      `${host.url}/api/assets?source=${encodeURIComponent(fixture.markdownPath)}&src=${encodeURIComponent('assets/figure.svg')}`,
    );
    const svg = await response.text();

    assert.equal(response.status, 200);
    assert.match(svg, /<svg[^>]*>/);
    assert.match(response.headers.get('content-type') ?? '', /image\/svg\+xml/);
  } finally {
    await host.close();
  }
});
