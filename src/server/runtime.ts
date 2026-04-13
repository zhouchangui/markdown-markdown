import express from 'express';
import { createServer, type Server } from 'node:http';
import path from 'node:path';

import { buildReviewPrompt } from '../lib/review.js';
import type {
  MarkdownFile,
  ReviewSessionData,
  ReviewSubmissionPayload,
  ReviewSubmissionResult,
} from '../types.js';

export interface ReviewRuntimeOptions {
  rootPath: string;
  mode: 'file' | 'directory';
  files: MarkdownFile[];
  staticDir: string;
}

export interface ReviewRuntimeHandle {
  port: number;
  url: string;
  result: Promise<ReviewSubmissionResult>;
  close: () => Promise<void>;
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (typeof address === 'object' && address) {
        resolve(address.port);
        return;
      }

      reject(new Error('Unable to determine review server port.'));
    });
  });
}

export async function startReviewRuntime({
  rootPath,
  mode,
  files,
  staticDir,
}: ReviewRuntimeOptions): Promise<ReviewRuntimeHandle> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const sessionData: ReviewSessionData = {
    sessionId: 'runtime-session',
    rootPath,
    mode,
    files,
    annotations: [],
    phase: 'running',
    round: 1,
  };

  let resolvedResult: ReviewSubmissionResult | null = null;
  let resolveResult: (value: ReviewSubmissionResult) => void = () => {};

  const result = new Promise<ReviewSubmissionResult>((resolve) => {
    resolveResult = resolve;
  });

  app.get('/api/session', (_request, response) => {
    response.json(sessionData);
  });

  app.post('/api/submit', (request, response) => {
    if (resolvedResult) {
      response.json(resolvedResult);
      return;
    }

    const body = request.body as ReviewSubmissionPayload | undefined;
    const action = body?.action ?? 'finish_review';
    const annotations = Array.isArray(body?.annotations) ? body.annotations : [];
    const submittedAt = new Date().toISOString();
    const prompt = buildReviewPrompt({ rootPath, files, annotations });

    resolvedResult = {
      action,
      ...sessionData,
      annotations,
      prompt,
      round: sessionData.round ?? 1,
      submittedAt,
    };

    response.json(resolvedResult);
    resolveResult(resolvedResult);
  });

  app.use(express.static(staticDir));
  app.get('*', (_request, response) => {
    response.sendFile(path.join(staticDir, 'index.html'));
  });

  const server = createServer(app);
  const port = await listen(server);
  const url = `http://127.0.0.1:${port}`;

  return {
    port,
    url,
    result,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
