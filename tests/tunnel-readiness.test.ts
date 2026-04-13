import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';

import { waitForReviewUrlReady } from '../src/server/tunnel.ts';

test('waitForReviewUrlReady retries until the review endpoint becomes available', async () => {
  let requestCount = 0;
  const server = createServer((_request, response) => {
    requestCount += 1;

    if (requestCount < 3) {
      response.statusCode = 503;
      response.end('not ready');
      return;
    }

    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ ok: true }));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Unable to determine test server port.');
  }

  try {
    await waitForReviewUrlReady(`http://127.0.0.1:${address.port}`, {
      intervalMs: 10,
      timeoutMs: 1000,
    });

    assert.ok(requestCount >= 3);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  }
});
