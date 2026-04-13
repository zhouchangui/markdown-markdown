import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { ReviewResult, ReviewSessionData, ReviewSessionRecord, ReviewSessionRuntime } from '../types.js';

const DEFAULT_STATE_ROOT = path.join(tmpdir(), 'markdown-markdown');
const ACTIVE_SESSION_FILE = 'active-session.json';
const SESSION_FILE = 'session.json';
const RESULT_FILE = 'result.json';
const EVENTS_FILE = 'events.log';
const RUNTIME_FILE = 'runtime.json';

interface ActiveSessionPointer {
  sessionId: string;
}

export interface SessionStoreOptions {
  now?: () => string;
  stateRoot?: string;
}

type SessionPatch = Partial<Omit<ReviewSessionRecord, 'createdAt' | 'sessionId'>>;

function resolveStateRoot(options: SessionStoreOptions): string {
  return options.stateRoot ?? DEFAULT_STATE_ROOT;
}

function getNow(options: SessionStoreOptions): string {
  return options.now?.() ?? new Date().toISOString();
}

function activeSessionPath(stateRoot: string): string {
  return path.join(stateRoot, ACTIVE_SESSION_FILE);
}

function sessionDirectory(stateRoot: string, sessionId: string): string {
  return path.join(stateRoot, 'sessions', sessionId);
}

function sessionFilePath(stateRoot: string, sessionId: string): string {
  return path.join(sessionDirectory(stateRoot, sessionId), SESSION_FILE);
}

function resultFilePath(stateRoot: string, sessionId: string): string {
  return path.join(sessionDirectory(stateRoot, sessionId), RESULT_FILE);
}

function runtimeFilePath(stateRoot: string, sessionId: string): string {
  return path.join(sessionDirectory(stateRoot, sessionId), RUNTIME_FILE);
}

function eventsFilePath(stateRoot: string, sessionId: string): string {
  return path.join(sessionDirectory(stateRoot, sessionId), EVENTS_FILE);
}

async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    const content = await readFile(filePath, 'utf8');
    return JSON.parse(content) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }

    throw error;
  }
}

async function writeJsonFile(filePath: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function appendSessionEvent(
  stateRoot: string,
  sessionId: string,
  event: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  const record = {
    event,
    timestamp: new Date().toISOString(),
    ...payload,
  };

  await mkdir(path.dirname(eventsFilePath(stateRoot, sessionId)), { recursive: true });
  await appendFile(eventsFilePath(stateRoot, sessionId), `${JSON.stringify(record)}\n`, 'utf8');
}

async function readSessionRecord(sessionId: string, options: SessionStoreOptions): Promise<ReviewSessionRecord | null> {
  return readJsonFile<ReviewSessionRecord>(sessionFilePath(resolveStateRoot(options), sessionId));
}

async function writeSessionRecord(session: ReviewSessionRecord, options: SessionStoreOptions): Promise<void> {
  await writeJsonFile(sessionFilePath(resolveStateRoot(options), session.sessionId), session);
}

async function updateSessionRecord(
  sessionId: string,
  options: SessionStoreOptions,
  patch: SessionPatch | ((current: ReviewSessionRecord) => SessionPatch),
): Promise<ReviewSessionRecord> {
  const current = await readSessionRecord(sessionId, options);
  if (!current) {
    throw new Error(`Review session ${sessionId} does not exist.`);
  }

  const nextPatch = typeof patch === 'function' ? patch(current) : patch;
  const updated: ReviewSessionRecord = {
    ...current,
    ...nextPatch,
    updatedAt: getNow(options),
  };

  await writeSessionRecord(updated, options);
  return updated;
}

export async function createSession(
  input: ReviewSessionData,
  options: SessionStoreOptions = {},
): Promise<ReviewSessionRecord> {
  const activeSession = await getActiveSession(options);
  if (activeSession) {
    throw new Error(`An active review session already exists: ${activeSession.sessionId}`);
  }

  const stateRoot = resolveStateRoot(options);
  const sessionId = input.sessionId ?? randomUUID();
  const now = getNow(options);
  const session: ReviewSessionRecord = {
    ...input,
    annotations: input.annotations ?? [],
    createdAt: now,
    phase: input.phase ?? 'waiting_for_review',
    round: input.round ?? 1,
    sessionId,
    updatedAt: now,
  };

  await writeSessionRecord(session, options);
  await writeJsonFile(activeSessionPath(stateRoot), { sessionId } satisfies ActiveSessionPointer);
  await writeJsonFile(resultFilePath(stateRoot, sessionId), null);
  await appendSessionEvent(stateRoot, sessionId, 'session.created', { phase: session.phase, round: session.round });

  return session;
}

export async function getActiveSession(options: SessionStoreOptions = {}): Promise<ReviewSessionRecord | null> {
  const pointer = await readJsonFile<ActiveSessionPointer>(activeSessionPath(resolveStateRoot(options)));
  if (!pointer) {
    return null;
  }

  return readSessionRecord(pointer.sessionId, options);
}

export async function setSessionPhase(
  sessionId: string,
  phase: ReviewSessionRecord['phase'],
  options: SessionStoreOptions = {},
  patch: SessionPatch = {},
): Promise<ReviewSessionRecord> {
  const updated = await updateSessionRecord(sessionId, options, { ...patch, phase });
  await appendSessionEvent(resolveStateRoot(options), sessionId, 'session.phase', { phase: updated.phase });
  return updated;
}

export async function writeSessionResult(
  sessionId: string,
  result: ReviewResult | null,
  options: SessionStoreOptions = {},
): Promise<ReviewResult | null> {
  const stateRoot = resolveStateRoot(options);
  await writeJsonFile(resultFilePath(stateRoot, sessionId), result);
  await appendSessionEvent(stateRoot, sessionId, 'session.result', result
    ? {
        phase: result.phase,
        round: result.round,
      }
    : { cleared: true });

  return result;
}

export async function readSessionResult(
  sessionId: string,
  options: SessionStoreOptions = {},
): Promise<ReviewResult | null> {
  return readJsonFile<ReviewResult>(resultFilePath(resolveStateRoot(options), sessionId));
}

export async function writeSessionRuntime(
  sessionId: string,
  runtime: Omit<ReviewSessionRuntime, 'sessionId'>,
  options: SessionStoreOptions = {},
): Promise<ReviewSessionRuntime> {
  const stateRoot = resolveStateRoot(options);
  const payload: ReviewSessionRuntime = {
    ...runtime,
    sessionId,
  };

  await writeJsonFile(runtimeFilePath(stateRoot, sessionId), payload);
  await appendSessionEvent(stateRoot, sessionId, 'session.runtime', {
    controlUrl: payload.controlUrl,
    publicUrl: payload.publicUrl,
    reviewUrl: payload.reviewUrl,
  });

  return payload;
}

export async function readSessionRuntime(
  sessionId: string,
  options: SessionStoreOptions = {},
): Promise<ReviewSessionRuntime | null> {
  return readJsonFile<ReviewSessionRuntime>(runtimeFilePath(resolveStateRoot(options), sessionId));
}

export async function readActiveSessionRuntime(
  options: SessionStoreOptions = {},
): Promise<ReviewSessionRuntime | null> {
  const activeSession = await getActiveSession(options);
  if (!activeSession) {
    return null;
  }

  return readSessionRuntime(activeSession.sessionId, options);
}

export async function incrementSessionRound(
  sessionId: string,
  patch: Partial<Pick<ReviewSessionRecord, 'annotations' | 'files' | 'phase'>>,
  options: SessionStoreOptions = {},
): Promise<ReviewSessionRecord> {
  const updated = await updateSessionRecord(sessionId, options, (current) => ({
    annotations: patch.annotations ?? current.annotations,
    files: patch.files ?? current.files,
    phase: patch.phase ?? current.phase,
    round: current.round + 1,
  }));

  await appendSessionEvent(resolveStateRoot(options), sessionId, 'session.round', { round: updated.round });
  return updated;
}

export async function closeSession(sessionId: string, options: SessionStoreOptions = {}): Promise<void> {
  const stateRoot = resolveStateRoot(options);
  const pointer = await readJsonFile<ActiveSessionPointer>(activeSessionPath(stateRoot));
  if (pointer?.sessionId === sessionId) {
    await rm(activeSessionPath(stateRoot), { force: true });
  }

  const session = await readSessionRecord(sessionId, options);
  if (session) {
    await writeSessionRecord(
      {
        ...session,
        closedAt: getNow(options),
        updatedAt: getNow(options),
      },
      options,
    );
    await appendSessionEvent(stateRoot, sessionId, 'session.closed');
  }
}
