import express from 'express';
import { createServer, type Server } from 'node:http';
import { stat } from 'node:fs/promises';
import path from 'node:path';

import { buildReviewPrompt } from '../lib/review.js';
import { resolveAssetPath } from './asset-path.js';
import type {
  MarkdownFile,
  ReviewAbandonedResult,
  ReviewResult,
  ReviewSessionRecord,
  ReviewSubmissionPayload,
  ReviewSubmissionResult,
} from '../types.js';
import {
  closeSession,
  createSession,
  getActiveSession,
  incrementSessionRound,
  readSessionResult,
  setSessionPhase,
  writeSessionResult,
  type SessionStoreOptions,
} from './session-store.js';
import { discoverMarkdownFiles } from './session.js';

export interface ReviewHostOptions extends SessionStoreOptions {
  rootPath: string;
  mode: 'file' | 'directory';
  files: MarkdownFile[];
  sessionId?: string;
  staticDir: string;
}

export interface ReviewHostHandle {
  close: () => Promise<void>;
  notifyBrowserClosed: (reason?: string) => Promise<ReviewAbandonedResult | null>;
  port: number;
  result: Promise<ReviewResult>;
  sessionId: string;
  stateRoot: string;
  url: string;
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

async function loadHostedSession(options: SessionStoreOptions, sessionId: string): Promise<ReviewSessionRecord> {
  const activeSession = await getActiveSession(options);
  if (!activeSession || activeSession.sessionId !== sessionId) {
    throw new Error(`Active review session ${sessionId} was not found.`);
  }

  return activeSession;
}

export async function startReviewHost({
  rootPath,
  mode,
  files,
  sessionId,
  staticDir,
  ...storeOptions
}: ReviewHostOptions): Promise<ReviewHostHandle> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const session = await createSession(
    {
      annotations: [],
      files,
      mode,
      phase: 'waiting_for_review',
      rootPath,
      round: 1,
      sessionId,
    },
    storeOptions,
  );

  let latestResult = await readSessionResult(session.sessionId, storeOptions);
  let resolvedResult = false;
  let resolveResult: (value: ReviewResult) => void = () => {};

  const result = new Promise<ReviewResult>((resolve) => {
    resolveResult = resolve;
  });

  const resolveOnce = (value: ReviewResult): void => {
    if (resolvedResult) {
      return;
    }

    resolvedResult = true;
    resolveResult(value);
  };

  const buildAbandonedResult = async (reason: string): Promise<ReviewAbandonedResult | null> => {
    const current = await loadHostedSession(storeOptions, session.sessionId);
    if (latestResult || current.phase === 'abandoned' || current.phase === 'completed') {
      if (latestResult && 'reason' in latestResult) {
        return latestResult;
      }

      return null;
    }

    const updated = await setSessionPhase(session.sessionId, 'abandoned', storeOptions, {
      abandonedReason: reason,
    });
    const abandonedAt = new Date().toISOString();
    const abandonedResult: ReviewAbandonedResult = {
      ...updated,
      abandonedAt,
      phase: 'abandoned',
      reason,
      round: updated.round,
    };

    latestResult = await writeSessionResult(session.sessionId, abandonedResult, storeOptions);
    resolveOnce(abandonedResult);
    return abandonedResult;
  };

  app.get('/api/session', async (_request, response) => {
    try {
      const current = await loadHostedSession(storeOptions, session.sessionId);
      response.json(current);
    } catch (error) {
      response.status(404).json({ error: error instanceof Error ? error.message : 'Review session not found.' });
    }
  });

  app.post('/api/submit', async (request, response) => {
    try {
      if (latestResult?.phase === 'completed') {
        response.json(latestResult);
        return;
      }

      const current = await loadHostedSession(storeOptions, session.sessionId);
      const body = request.body as ReviewSubmissionPayload | undefined;
      const action = body?.action ?? 'finish_review';
      const annotations = Array.isArray(body?.annotations) ? body.annotations : [];
      const extraInstructions = typeof body?.extraInstructions === 'string' ? body.extraInstructions : '';
      const submittedAt = new Date().toISOString();
      const prompt = buildReviewPrompt({ rootPath, files: current.files, annotations, extraInstructions });

      const submittedPhase = action === 'finish_review' ? 'submitted_finish' : 'submitted_continue';
      const finalPhase = action === 'finish_review' ? 'completed' : 'awaiting_refresh';

      await setSessionPhase(session.sessionId, submittedPhase, storeOptions, {
        action,
        annotations,
        submittedAt,
      });

      const persisted = await setSessionPhase(session.sessionId, finalPhase, storeOptions, {
        action,
        annotations,
        submittedAt,
      });

      const reviewResult: ReviewSubmissionResult = {
        ...persisted,
        action,
        annotations,
        prompt,
        round: persisted.round,
        submittedAt,
      };

      latestResult = await writeSessionResult(session.sessionId, reviewResult, storeOptions);
      resolveOnce(reviewResult);
      response.json(reviewResult);
    } catch (error) {
      response.status(500).json({ error: error instanceof Error ? error.message : 'Failed to submit review session.' });
    }
  });

  app.post('/api/abandon', async (request, response) => {
    const reason =
      typeof request.body?.reason === 'string' && request.body.reason.trim().length > 0
        ? request.body.reason
        : 'browser_closed_by_user';

    try {
      const abandoned = await buildAbandonedResult(reason);
      response.json(abandoned);
    } catch (error) {
      response.status(500).json({ error: error instanceof Error ? error.message : 'Failed to abandon review session.' });
    }
  });

  app.get('/api/control/status', async (_request, response) => {
    try {
      const current = await loadHostedSession(storeOptions, session.sessionId);
      response.json(current);
    } catch (error) {
      response.status(404).json({ error: error instanceof Error ? error.message : 'Review session not found.' });
    }
  });

  app.get('/api/control/result', async (_request, response) => {
    latestResult = await readSessionResult(session.sessionId, storeOptions);
    response.json(latestResult);
  });

  app.post('/api/control/refresh', async (_request, response) => {
    try {
      const current = await loadHostedSession(storeOptions, session.sessionId);
      if (current.phase !== 'awaiting_refresh' && current.phase !== 'submitted_continue') {
        response.status(409).json({
          error: `Review session ${session.sessionId} is not waiting for refresh.`,
        });
        return;
      }

      const refreshedFiles = await discoverMarkdownFiles(rootPath);
      latestResult = await writeSessionResult(session.sessionId, null, storeOptions);
      const nextRound = await incrementSessionRound(
        session.sessionId,
        {
          annotations: [],
          files: refreshedFiles,
          phase: 'waiting_for_review',
        },
        storeOptions,
      );

      response.json(nextRound);
    } catch (error) {
      response.status(500).json({ error: error instanceof Error ? error.message : 'Failed to refresh review session.' });
    }
  });

  app.get('/api/assets', async (request, response) => {
    try {
      const source = typeof request.query.source === 'string' ? request.query.source : '';
      const src = typeof request.query.src === 'string' ? request.query.src : '';

      if (!source || !src) {
        response.status(400).json({ error: 'Missing source or src query parameter.' });
        return;
      }

      const resolvedPath = resolveAssetPath({
        mode,
        rootPath,
        sourceFilePath: source,
        src,
      });

      if (!resolvedPath) {
        response.status(403).json({ error: 'Requested asset is outside the review root.' });
        return;
      }

      const assetStat = await stat(resolvedPath);
      if (!assetStat.isFile()) {
        response.status(404).json({ error: 'Requested asset was not found.' });
        return;
      }

      response.sendFile(resolvedPath);
    } catch (error) {
      response.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load asset.' });
    }
  });

  app.post('/api/control/close', async (_request, response) => {
    await closeSession(session.sessionId, storeOptions);
    response.json({ closed: true, sessionId: session.sessionId });
  });

  app.use(express.static(staticDir));
  app.get('*', (_request, response) => {
    response.sendFile(path.join(staticDir, 'index.html'));
  });

  const server = createServer(app);
  const port = await listen(server);
  const url = `http://127.0.0.1:${port}`;

  return {
    close: async () => {
      await closeSession(session.sessionId, storeOptions);
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
    notifyBrowserClosed: async (reason = 'browser_closed_by_user') => buildAbandonedResult(reason),
    port,
    result,
    sessionId: session.sessionId,
    stateRoot: storeOptions.stateRoot ?? '',
    url,
  };
}
